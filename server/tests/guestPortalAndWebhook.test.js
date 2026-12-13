import crypto from "node:crypto";
import http from "node:http";
import bcrypt from "bcryptjs";
import { io as createSocketClient } from "socket.io-client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app.js";
import prisma from "../src/lib/prisma.js";
import { closeCacheRedis, waitForRedisReady } from "../src/lib/redis.js";
import { signToken } from "../src/middleware/auth.js";
import {
  startBookingExpiryWorker,
  stopBookingExpiryResources,
} from "../src/queues/bookingExpiryQueue.js";
import realtimeBus from "../src/realtime/realtimeBus.js";
import { initSocketServer } from "../src/realtime/socketServer.js";
import { invalidateBookingCaches } from "../src/services/cacheService.js";
import { signWebhookPayload } from "../src/services/paymentService.js";

function waitForSocketEvent(socket, eventName, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);

    const handler = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(eventName, handler);
      resolve(payload);
    };

    socket.on(eventName, handler);
  });
}

describe("Bài toán 04: Public Guest Portal & Idempotent HMAC Payment Webhook", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdBookingIds = [];
  const createdGuestIds = [];
  const createdIdempotencyKeys = [];
  const originalHoldTtl = process.env.BOOKING_HOLD_TTL_MS;
  const originalQueueName = process.env.BOOKING_EXPIRY_QUEUE_NAME;
  const originalRealtimeChannel = process.env.REALTIME_CHANNEL;

  let httpServer;
  let closeSocketServer;
  let serverUrl;
  let staffUser;
  let staffToken;
  let testCabin;
  let settings;

  beforeAll(async () => {
    process.env.BOOKING_HOLD_TTL_MS = "450";
    process.env.BOOKING_EXPIRY_QUEUE_NAME = `booking-expiry-portal-${runSuffix}`;
    process.env.REALTIME_CHANNEL = `wild-oasis:realtime:portal-${runSuffix}`;

    const redisReady = await waitForRedisReady(3000);
    if (!redisReady) {
      throw new Error("Redis must be running for Guest Portal & Webhook tests");
    }

    await realtimeBus.initRedisPubSub();
    await startBookingExpiryWorker();

    const passwordHash = await bcrypt.hash("StaffPass123!", 4);
    staffUser = await prisma.user.create({
      data: {
        email: `portal-staff-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Portal Staff Observer",
        role: "RECEPTIONIST",
        jobTitle: "Receptionist",
        department: "Reception",
        isActive: true,
      },
    });
    staffToken = signToken(staffUser);

    testCabin = await prisma.cabin.create({
      data: {
        name: `Portal Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 2000000,
        discount: 200000,
        image: "/uploads/cabins/cabin-003.jpg",
        description: "Cabin for guest portal & payment webhook tests",
      },
    });

    settings = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (!settings) {
      settings = await prisma.setting.create({
        data: {
          minBookingLength: 1,
          maxBookingLeng: 30,
          maxGuestPerBooking: 10,
          breakfastPrice: 150000,
          taxRate: 8,
          depositRate: 30,
        },
      });
    }

    httpServer = http.createServer(app);
    const socketRuntime = initSocketServer(httpServer);
    closeSocketServer = socketRuntime.closeSocketServer;
    await new Promise((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });
    serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
  });

  afterAll(async () => {
    if (originalHoldTtl === undefined) delete process.env.BOOKING_HOLD_TTL_MS;
    else process.env.BOOKING_HOLD_TTL_MS = originalHoldTtl;

    if (originalQueueName === undefined) delete process.env.BOOKING_EXPIRY_QUEUE_NAME;
    else process.env.BOOKING_EXPIRY_QUEUE_NAME = originalQueueName;

    if (originalRealtimeChannel === undefined) delete process.env.REALTIME_CHANNEL;
    else process.env.REALTIME_CHANNEL = originalRealtimeChannel;

    if (closeSocketServer) await closeSocketServer();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));

    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdGuestIds.length > 0) {
      await prisma.guest.deleteMany({ where: { id: { in: createdGuestIds } } });
    }
    if (createdIdempotencyKeys.length > 0) {
      await prisma.idempotencyRecord.deleteMany({
        where: { key: { in: createdIdempotencyKeys } },
      });
    }
    if (testCabin?.id) {
      await prisma.cabin.delete({ where: { id: testCabin.id } }).catch(() => {});
    }
    if (staffUser?.id) {
      await prisma.user.delete({ where: { id: staffUser.id } }).catch(() => {});
    }

    await invalidateBookingCaches();
    await realtimeBus.closeRedisPubSub();
    await stopBookingExpiryResources();
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("computes transparent tax/deposit quotes and filters availability publicly", async () => {
    const infoRes = await request(app).get("/api/public/portal-info");
    expect(infoRes.status).toBe(200);
    expect(infoRes.body.settings.taxRate).toBe(settings.taxRate);
    expect(infoRes.body.settings.depositRate).toBe(settings.depositRate);
    const cabinItem = infoRes.body.cabins.find((c) => c.id === testCabin.id);
    expect(cabinItem).toBeDefined();
    expect(cabinItem.totalRevenue).toBeUndefined();

    const quoteRes = await request(app).get("/api/public/quote").query({
      cabinID: testCabin.id,
      startDate: "2033-01-10T00:00:00.000Z",
      endDate: "2033-01-12T00:00:00.000Z",
      numGuests: 2,
      hasBreakFast: "true",
    });

    expect(quoteRes.status).toBe(200);
    // 2 nights * (2,000,000 - 200,000) = 3,600,000
    // Breakfast: 2 * 2 * breakfastPrice
    const expectedCabin = 3600000;
    const expectedExtras = 2 * 2 * Number(settings.breakfastPrice);
    const expectedSubtotal = expectedCabin + expectedExtras;
    const expectedTax = Math.round(expectedSubtotal * (Number(settings.taxRate) / 100));
    const expectedTotal = expectedSubtotal + expectedTax;
    const expectedDeposit = Math.round(expectedTotal * (Number(settings.depositRate) / 100));

    expect(quoteRes.body.cabinPrice).toBe(expectedCabin);
    expect(quoteRes.body.extrasPrice).toBe(expectedExtras);
    expect(quoteRes.body.taxAmount).toBe(expectedTax);
    expect(quoteRes.body.totalPrice).toBe(expectedTotal);
    expect(quoteRes.body.depositAmount).toBe(expectedDeposit);
  });

  it("creates idempotent guest portal booking, prevents concurrent double-booking, and verifies lookup credentials", async () => {
    const idempotencyKey = `public-idem-${runSuffix}`;
    createdIdempotencyKeys.push(idempotencyKey);

    const payload = {
      cabinID: testCabin.id,
      startDate: "2033-02-10T00:00:00.000Z",
      endDate: "2033-02-12T00:00:00.000Z",
      numGuests: 2,
      hasBreakFast: false,
      paymentType: "DEPOSIT",
      fullName: `Portal Guest ${runSuffix}`,
      email: `portal-guest-${runSuffix}@example.com`,
      nationalID: `NID-${runSuffix}`,
      nationality: "VN",
      observations: "Quiet room please",
    };

    const firstRes = await request(app)
      .post("/api/public/bookings")
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    expect(firstRes.status).toBe(201);
    expect(firstRes.body.booking.bookingCode).toMatch(/^TWO-\d{6}-[A-F0-9]{4}$/);
    expect(firstRes.body.booking.source).toBe("GUEST_PORTAL");
    expect(firstRes.body.payment.status).toBe("PENDING");
    expect(firstRes.body.payment.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(firstRes.body.passQrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(firstRes.body.lookupToken).toBeTruthy();

    createdBookingIds.push(firstRes.body.booking.id);
    const dbBooking = await prisma.booking.findUnique({
      where: { id: firstRes.body.booking.id },
    });
    createdGuestIds.push(dbBooking.guestID);

    // Replay same Idempotency-Key
    const replayRes = await request(app)
      .post("/api/public/bookings")
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
    expect(replayRes.status).toBe(201);
    expect(replayRes.headers["x-idempotent-replay"]).toBe("true");
    expect(replayRes.body.booking.id).toBe(firstRes.body.booking.id);

    // Lookup by bookingCode + email
    const lookupEmailRes = await request(app)
      .get("/api/public/bookings/lookup")
      .query({
        bookingCode: firstRes.body.booking.bookingCode,
        email: payload.email,
      });
    expect(lookupEmailRes.status).toBe(200);
    expect(lookupEmailRes.body.booking.id).toBe(firstRes.body.booking.id);

    // Lookup by wrong email -> 404
    const wrongLookup = await request(app)
      .get("/api/public/bookings/lookup")
      .query({
        bookingCode: firstRes.body.booking.bookingCode,
        email: "wrong-person@example.com",
      });
    expect(wrongLookup.status).toBe(404);

    // Availability excludes booked cabin for overlapping dates
    const availRes = await request(app)
      .get("/api/public/availability")
      .query({
        startDate: "2033-02-11T00:00:00.000Z",
        endDate: "2033-02-13T00:00:00.000Z",
      });
    expect(availRes.status).toBe(200);
    expect(availRes.body.cabins.some((c) => c.id === testCabin.id)).toBe(false);

    // Concurrency test: 5 parallel public bookings for another date window -> only 1 succeeds
    const concurrentResults = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        request(app)
          .post("/api/public/bookings")
          .send({
            ...payload,
            startDate: "2033-03-01T00:00:00.000Z",
            endDate: "2033-03-03T00:00:00.000Z",
            email: `race-${idx}-${runSuffix}@example.com`,
          }),
      ),
    );
    const created = concurrentResults.filter((r) => r.status === 201);
    const conflicts = concurrentResults.filter((r) => r.status === 409);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(4);
    createdBookingIds.push(created[0].body.booking.id);
    const raceBooking = await prisma.booking.findUnique({
      where: { id: created[0].body.booking.id },
    });
    createdGuestIds.push(raceBooking.guestID);
  });

  it("verifies HMAC webhook signature, enforces idempotency, cancels BullMQ expiry, and broadcasts live Socket.IO event", async () => {
    const socket = createSocketClient(serverUrl, {
      auth: { token: staffToken },
      transports: ["websocket"],
    });

    try {
      await waitForSocketEvent(socket, "realtime:ready");

      const createRes = await request(app)
        .post("/api/public/bookings")
        .send({
          cabinID: testCabin.id,
          startDate: "2033-04-05T00:00:00.000Z",
          endDate: "2033-04-07T00:00:00.000Z",
          numGuests: 2,
          hasBreakFast: false,
          paymentType: "DEPOSIT",
          fullName: `Webhook Guest ${runSuffix}`,
          email: `webhook-guest-${runSuffix}@example.com`,
          nationalID: `WH-${runSuffix}`,
          nationality: "VN",
        });

      expect(createRes.status).toBe(201);
      const bookingId = createRes.body.booking.id;
      const orderCode = createRes.body.payment.orderCode;
      const orderAmount = createRes.body.payment.amount;
      createdBookingIds.push(bookingId);

      const dbBefore = await prisma.booking.findUnique({ where: { id: bookingId } });
      createdGuestIds.push(dbBefore.guestID);

      const webhookEventId = `evt_hmac_${runSuffix}`;
      createdIdempotencyKeys.push(webhookEventId);

      // 1. Reject invalid HMAC signature
      const badSigRes = await request(app)
        .post("/api/payments/webhook")
        .set("X-Webhook-Signature", "sha256=0000000000000000000000000000000000000000000000000000000000000000")
        .send({
          eventId: webhookEventId,
          orderCode,
          amount: orderAmount,
          status: "PAID",
        });
      expect(badSigRes.status).toBe(401);
      expect(badSigRes.body.code).toBe("INVALID_WEBHOOK_SIGNATURE");

      // 2. Reject underpayment even with valid signature
      const underpayBody = JSON.stringify({
        eventId: `evt_underpay_${runSuffix}`,
        orderCode,
        amount: 1000,
        status: "PAID",
      });
      const underpayRes = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("X-Webhook-Signature", signWebhookPayload(underpayBody))
        .send(underpayBody);
      expect(underpayRes.status).toBe(400);
      expect(underpayRes.body.code).toBe("PAYMENT_AMOUNT_MISMATCH");

      // 3. Valid HMAC-signed webhook confirms payment & emits live Socket.IO event
      const updatedEventPromise = waitForSocketEvent(
        socket,
        "booking:updated",
        (ev) => ev.bookingId === bookingId && ev.isPaid === true,
      );

      const validBody = JSON.stringify({
        eventId: webhookEventId,
        orderCode,
        amount: orderAmount,
        status: "PAID",
        provider: "VIETQR_SANDBOX",
      });
      const validRes = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Idempotency-Key", webhookEventId)
        .set("X-Webhook-Signature", signWebhookPayload(validBody))
        .send(validBody);

      expect(validRes.status).toBe(200);
      expect(validRes.body.paidConfirmed).toBe(true);
      expect(validRes.body.paidAmount).toBe(orderAmount);

      const socketEvent = await updatedEventPromise;
      expect(socketEvent.source).toBe("PAYMENT_WEBHOOK");

      // 4. Duplicate webhook replay does NOT double-charge
      const duplicateRes = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Idempotency-Key", webhookEventId)
        .set("X-Webhook-Signature", signWebhookPayload(validBody))
        .send(validBody);
      expect(duplicateRes.status).toBe(200);
      expect(duplicateRes.headers["x-idempotent-replay"]).toBe("true");

      // 5. Wait past 450ms hold TTL -> prove BullMQ expiry job was cancelled!
      await new Promise((resolve) => setTimeout(resolve, 650));

      const dbAfterTtl = await prisma.booking.findUnique({
        where: { id: bookingId },
      });
      expect(dbAfterTtl.status).toBe("unconfirmed");
      expect(dbAfterTtl.isPaid).toBe(true);
      expect(dbAfterTtl.paidAmount).toBe(orderAmount);

      const auditLogs = await prisma.bookingAuditLog.findMany({
        where: { bookingID: bookingId },
      });
      const paymentLogs = auditLogs.filter(
        (l) => l.action === "PAYMENT_CONFIRMED_WEBHOOK",
      );
      expect(paymentLogs).toHaveLength(1);
    } finally {
      socket.disconnect();
    }
  });

  it("supports sandbox payment simulation and rejects late webhook on auto-expired cancelled bookings", async () => {
    // Sandbox pay flow
    const sandboxBookingRes = await request(app)
      .post("/api/public/bookings")
      .send({
        cabinID: testCabin.id,
        startDate: "2033-05-01T00:00:00.000Z",
        endDate: "2033-05-02T00:00:00.000Z",
        numGuests: 2,
        paymentType: "FULL",
        fullName: `Sandbox Guest ${runSuffix}`,
        email: `sandbox-${runSuffix}@example.com`,
        nationalID: `SB-${runSuffix}`,
        nationality: "VN",
      });
    expect(sandboxBookingRes.status).toBe(201);
    createdBookingIds.push(sandboxBookingRes.body.booking.id);
    const sbDb = await prisma.booking.findUnique({
      where: { id: sandboxBookingRes.body.booking.id },
    });
    createdGuestIds.push(sbDb.guestID);

    const sandboxPayRes = await request(app)
      .post(
        `/api/public/bookings/${sandboxBookingRes.body.booking.bookingCode}/sandbox-pay`,
      )
      .send({
        token: sandboxBookingRes.body.lookupToken,
        orderCode: sandboxBookingRes.body.payment.orderCode,
      });
    expect(sandboxPayRes.status).toBe(200);
    expect(sandboxPayRes.body.status).toBe("PAID");

    // Auto-expire flow: let a booking expire via BullMQ, then send a late webhook -> 409
    const expireTargetRes = await request(app)
      .post("/api/public/bookings")
      .send({
        cabinID: testCabin.id,
        startDate: "2033-06-01T00:00:00.000Z",
        endDate: "2033-06-02T00:00:00.000Z",
        numGuests: 2,
        paymentType: "DEPOSIT",
        fullName: `Expire Guest ${runSuffix}`,
        email: `expire-${runSuffix}@example.com`,
        nationalID: `EX-${runSuffix}`,
        nationality: "VN",
      });
    expect(expireTargetRes.status).toBe(201);
    const expireBookingId = expireTargetRes.body.booking.id;
    createdBookingIds.push(expireBookingId);
    const exDb = await prisma.booking.findUnique({ where: { id: expireBookingId } });
    createdGuestIds.push(exDb.guestID);

    await new Promise((resolve) => setTimeout(resolve, 700));
    const cancelledBooking = await prisma.booking.findUnique({
      where: { id: expireBookingId },
    });
    expect(cancelledBooking.status).toBe("cancelled");

    const lateBody = JSON.stringify({
      eventId: `evt_late_${runSuffix}`,
      orderCode: expireTargetRes.body.payment.orderCode,
      amount: expireTargetRes.body.payment.amount,
      status: "PAID",
    });
    const lateWebhookRes = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature", signWebhookPayload(lateBody))
      .send(lateBody);
    expect(lateWebhookRes.status).toBe(409);
    expect(lateWebhookRes.body.code).toBe("BOOKING_ALREADY_CANCELLED");
  });
});
