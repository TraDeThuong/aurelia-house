import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app.js";
import prisma from "../src/lib/prisma.js";
import { closeCacheRedis, waitForRedisReady } from "../src/lib/redis.js";
import { signToken } from "../src/middleware/auth.js";
import { stopAiChatFallbackResources } from "../src/queues/aiChatFallbackQueue.js";
import { stopBookingExpiryResources } from "../src/queues/bookingExpiryQueue.js";
import { invalidateBookingCaches } from "../src/services/cacheService.js";
import { pruneExpiredSecurityRecords } from "../src/services/cleanupService.js";
import { signWebhookPayload } from "../src/services/paymentService.js";

describe("Bài toán 07: Audit Remediation, Upload Filter, Healthcheck, Deposit Check-in & DB Cleanup", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdBookingIds = [];
  const createdGuestIds = [];
  const createdCabinIds = [];
  const createdUserIds = [];

  let adminUser;
  let adminToken;
  let testCabin;

  beforeAll(async () => {
    await waitForRedisReady(1500);
    const passwordHash = await bcrypt.hash("AuditPass123!", 4);
    adminUser = await prisma.user.create({
      data: {
        email: `audit-admin-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Audit Admin",
        role: "ADMIN",
        jobTitle: "Administrator",
        department: "Management",
        isActive: true,
      },
    });
    createdUserIds.push(adminUser.id);
    adminToken = signToken(adminUser);

    testCabin = await prisma.cabin.create({
      data: {
        name: `Audit Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 2000000,
        discount: 0,
        image: "/uploads/cabins/cabin-001.jpg",
        description: "Cabin for audit remediation tests",
      },
    });
    createdCabinIds.push(testCabin.id);
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdGuestIds.length > 0) {
      await prisma.guest.deleteMany({ where: { id: { in: createdGuestIds } } });
    }
    if (createdCabinIds.length > 0) {
      await prisma.cabin.deleteMany({ where: { id: { in: createdCabinIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await invalidateBookingCaches();
    await stopBookingExpiryResources();
    await stopAiChatFallbackResources();
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("returns X-Request-Id tracing headers and verifies live MySQL + Redis in /api/health", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("X-Request-Id", `req-${runSuffix}`);

    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBe(`req-${runSuffix}`);
    expect(res.body.ok).toBe(true);
    expect(res.body.database).toBe("connected");
    expect(typeof res.body.uptimeSeconds).toBe("number");
  });

  it("rejects dangerous non-image uploads like SVG/HTML with 400 INVALID_FILE_TYPE", async () => {
    const svgBuffer = Buffer.from('<svg onload="alert(1)"></svg>', "utf8");

    const badUpload = await request(app)
      .post("/api/cabins")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", `Bad Upload ${runSuffix}`)
      .field("maxCapacity", "2")
      .field("regularPrice", "1000000")
      .field("discount", "0")
      .attach("image", svgBuffer, {
        filename: "xss.svg",
        contentType: "image/svg+xml",
      });

    expect(badUpload.status).toBe(400);
    expect(badUpload.body.code).toBe("INVALID_FILE_TYPE");
    expect(badUpload.body.requestId).toBeTruthy();
  });

  it("settles remaining balance in paidAmount when checking in a 30%-deposit Guest Portal booking", async () => {
    const createRes = await request(app)
      .post("/api/public/bookings")
      .send({
        cabinID: testCabin.id,
        startDate: "2037-05-01T00:00:00.000Z",
        endDate: "2037-05-03T00:00:00.000Z",
        numGuests: 2,
        paymentType: "DEPOSIT",
        fullName: `Deposit Guest ${runSuffix}`,
        email: `deposit-${runSuffix}@example.com`,
        nationalID: `DEP-${runSuffix}`,
        nationality: "VN",
      });

    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.booking.id;
    createdBookingIds.push(bookingId);
    const dbInitial = await prisma.booking.findUnique({ where: { id: bookingId } });
    createdGuestIds.push(dbInitial.guestID);

    // Pay 30% deposit via signed webhook
    const webhookBody = JSON.stringify({
      eventId: `evt_dep_${runSuffix}`,
      orderCode: createRes.body.payment.orderCode,
      amount: createRes.body.payment.amount,
      status: "PAID",
    });
    const payRes = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature", signWebhookPayload(webhookBody))
      .send(webhookBody);
    expect(payRes.status).toBe(200);

    const afterDeposit = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(afterDeposit.paidAmount).toBe(createRes.body.payment.amount);
    expect(afterDeposit.paidAmount).toBeLessThan(afterDeposit.totalPrice);

    // Reception checks guest in & settles remaining balance
    const checkinRes = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "checked-in", isPaid: true });

    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.status).toBe("checked-in");
    expect(checkinRes.body.paidAmount).toBe(checkinRes.body.totalPrice);
  });

  it("prunes expired IdempotencyRecord and expired/revoked RefreshToken rows without removing valid records", async () => {
    const expiredKey = `expired-idem-${runSuffix}`;
    const activeKey = `active-idem-${runSuffix}`;
    const expiredTokHash = crypto
      .createHash("sha256")
      .update(`expired-tok-${runSuffix}`)
      .digest("hex");
    const activeTokHash = crypto
      .createHash("sha256")
      .update(`active-tok-${runSuffix}`)
      .digest("hex");

    await prisma.idempotencyRecord.createMany({
      data: [
        {
          key: expiredKey,
          method: "POST",
          path: "/api/test",
          requestHash: "a".repeat(64),
          statusCode: 200,
          responseBody: {},
          expiresAt: new Date(Date.now() - 60000),
        },
        {
          key: activeKey,
          method: "POST",
          path: "/api/test",
          requestHash: "b".repeat(64),
          statusCode: 200,
          responseBody: {},
          expiresAt: new Date(Date.now() + 600000),
        },
      ],
    });

    await prisma.refreshToken.createMany({
      data: [
        {
          userID: adminUser.id,
          tokenHash: expiredTokHash,
          familyId: `fam-exp-${runSuffix}`,
          expiresAt: new Date(Date.now() - 60000),
        },
        {
          userID: adminUser.id,
          tokenHash: activeTokHash,
          familyId: `fam-act-${runSuffix}`,
          expiresAt: new Date(Date.now() + 600000),
        },
      ],
    });

    const summary = await pruneExpiredSecurityRecords();
    expect(summary.deletedIdempotencyCount).toBeGreaterThanOrEqual(1);
    expect(summary.deletedRefreshTokensCount).toBeGreaterThanOrEqual(1);

    const stillActiveIdem = await prisma.idempotencyRecord.findFirst({
      where: { key: activeKey },
    });
    const stillActiveTok = await prisma.refreshToken.findUnique({
      where: { tokenHash: activeTokHash },
    });
    expect(stillActiveIdem).not.toBeNull();
    expect(stillActiveTok).not.toBeNull();

    await prisma.idempotencyRecord.deleteMany({ where: { key: activeKey } });
  });
});
