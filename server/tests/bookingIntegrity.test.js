import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app.js";
import prisma from "../src/lib/prisma.js";
import { closeCacheRedis } from "../src/lib/redis.js";
import { signToken } from "../src/middleware/auth.js";
import { stopBookingExpiryResources } from "../src/queues/bookingExpiryQueue.js";

describe("Booking Integrity, Concurrency & State Machine", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdBookingIds = [];
  const createdGuestIds = [];
  const createdIdempotencyKeys = [];
  const originalQueueName = process.env.BOOKING_EXPIRY_QUEUE_NAME;

  let activeUser;
  let inactiveUser;
  let activeToken;
  let inactiveToken;
  let testCabin;
  let testGuest;
  let testSettings;

  beforeAll(async () => {
    process.env.BOOKING_EXPIRY_QUEUE_NAME = `booking-expiry-integrity-${runSuffix}`;
    const passwordHash = await bcrypt.hash("test-password-123", 4);

    activeUser = await prisma.user.create({
      data: {
        email: `test-active-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Active Staff",
        role: "RECEPTIONIST",
        jobTitle: "Receptionist",
        department: "Reception",
        isActive: true,
      },
    });

    inactiveUser = await prisma.user.create({
      data: {
        email: `test-inactive-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Inactive Staff",
        role: "RECEPTIONIST",
        jobTitle: "Former Staff",
        department: "Reception",
        isActive: false,
      },
    });

    activeToken = signToken(activeUser.id);
    inactiveToken = signToken(inactiveUser.id);

    testCabin = await prisma.cabin.create({
      data: {
        name: `Test Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 2000000,
        discount: 200000,
        image: "/uploads/cabins/test.jpg",
        description: "Temporary cabin for concurrency tests",
      },
    });

    testGuest = await prisma.guest.create({
      data: {
        fullName: `Test Guest ${runSuffix}`,
        email: `guest-${runSuffix}@example.com`,
        nationalID: `ID-${runSuffix}`,
        nationality: "VN",
        countryFlag: "https://flagcdn.com/w40/vn.png",
      },
    });
    createdGuestIds.push(testGuest.id);

    testSettings = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (!testSettings) {
      testSettings = await prisma.setting.create({
        data: {
          minBookingLength: 1,
          maxBookingLeng: 30,
          maxGuestPerBooking: 10,
          breakfastPrice: 150000,
        },
      });
    }
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    if (createdIdempotencyKeys.length > 0) {
      await prisma.idempotencyRecord.deleteMany({
        where: { key: { in: createdIdempotencyKeys } },
      });
    }
    if (createdGuestIds.length > 0) {
      await prisma.guest.deleteMany({
        where: { id: { in: createdGuestIds } },
      });
    }
    if (testCabin?.id) {
      await prisma.cabin.delete({ where: { id: testCabin.id } }).catch(() => {});
    }
    if (activeUser?.id) {
      await prisma.user.delete({ where: { id: activeUser.id } }).catch(() => {});
    }
    if (inactiveUser?.id) {
      await prisma.user.delete({ where: { id: inactiveUser.id } }).catch(() => {});
    }
    await stopBookingExpiryResources();
    if (originalQueueName === undefined) {
      delete process.env.BOOKING_EXPIRY_QUEUE_NAME;
    } else {
      process.env.BOOKING_EXPIRY_QUEUE_NAME = originalQueueName;
    }
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("allows only 1 booking out of 10 simultaneous overlapping requests (row lock prevents double-booking)", async () => {
    const startDate = "2030-07-10T00:00:00.000Z";
    const endDate = "2030-07-13T00:00:00.000Z";

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${activeToken}`)
          .send({
            cabinID: testCabin.id,
            guestID: testGuest.id,
            startDate,
            endDate,
            numGuests: 2,
            observations: `Concurrent request #${idx + 1}`,
          }),
      ),
    );

    const createdResponses = responses.filter((res) => res.status === 201);
    const conflictResponses = responses.filter((res) => res.status === 409);

    expect(createdResponses).toHaveLength(1);
    expect(conflictResponses).toHaveLength(9);

    createdBookingIds.push(createdResponses[0].body.id);

    for (const conflictRes of conflictResponses) {
      expect(conflictRes.body.code).toBe("BOOKING_DATE_CONFLICT");
    }

    const dbBookings = await prisma.booking.findMany({
      where: {
        cabinID: testCabin.id,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      },
    });
    expect(dbBookings).toHaveLength(1);
  });

  it("allows back-to-back bookings when checkout date equals next check-in date", async () => {
    const res = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-07-13T00:00:00.000Z",
        endDate: "2030-07-15T00:00:00.000Z",
        numGuests: 2,
      });

    expect(res.status).toBe(201);
    createdBookingIds.push(res.body.id);
    expect(res.body.numNights).toBe(2);
  });

  it("ignores client-tampered prices and enforces capacity & stay length rules", async () => {
    const capacityRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-08-01T00:00:00.000Z",
        endDate: "2030-08-03T00:00:00.000Z",
        numGuests: 6, // exceeds cabin maxCapacity (4)
      });

    expect(capacityRes.status).toBe(400);
    expect(capacityRes.body.code).toBe("CAPACITY_EXCEEDED");

    const priceTamperRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-08-01T00:00:00.000Z",
        endDate: "2030-08-04T00:00:00.000Z",
        numGuests: 2,
        cabinPrice: 1,
        totalPrice: 1,
      });

    expect(priceTamperRes.status).toBe(201);
    createdBookingIds.push(priceTamperRes.body.id);

    // 3 nights * (2,000,000 - 200,000) = 5,400,000
    expect(priceTamperRes.body.numNights).toBe(3);
    expect(priceTamperRes.body.cabinPrice).toBe(5400000);
    expect(priceTamperRes.body.totalPrice).toBe(5400000);
  });

  it("replays identical Idempotency-Key requests without duplicating guest or booking, and rejects mismatched payloads", async () => {
    const idempotencyKey = `idem-${runSuffix}-create-with-guest`;
    createdIdempotencyKeys.push(idempotencyKey);

    const payload = {
      fullName: `Idempotent Guest ${runSuffix}`,
      email: `idem-guest-${runSuffix}@example.com`,
      nationality: "VN",
      cabinID: testCabin.id,
      startDate: "2030-09-01T00:00:00.000Z",
      endDate: "2030-09-03T00:00:00.000Z",
      numGuests: 2,
      observations: "Retry safe",
    };

    const firstRes = await request(app)
      .post("/api/bookings/with-guest")
      .set("Authorization", `Bearer ${activeToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    expect(firstRes.status).toBe(201);
    expect(firstRes.headers["x-idempotent-replay"]).toBeUndefined();
    createdBookingIds.push(firstRes.body.id);
    createdGuestIds.push(firstRes.body.guestID);

    const replayRes = await request(app)
      .post("/api/bookings/with-guest")
      .set("Authorization", `Bearer ${activeToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    expect(replayRes.status).toBe(201);
    expect(replayRes.headers["x-idempotent-replay"]).toBe("true");
    expect(replayRes.body.id).toBe(firstRes.body.id);
    expect(replayRes.body.guestID).toBe(firstRes.body.guestID);

    const mismatchRes = await request(app)
      .post("/api/bookings/with-guest")
      .set("Authorization", `Bearer ${activeToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ ...payload, numGuests: 3 });

    expect(mismatchRes.status).toBe(409);
    expect(mismatchRes.body.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("enforces booking state machine, frees dates on cancellation, and records audit logs", async () => {
    const createRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-10-10T00:00:00.000Z",
        endDate: "2030-10-12T00:00:00.000Z",
        numGuests: 2,
      });

    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;
    createdBookingIds.push(bookingId);

    // Cannot check in without payment
    const unpaidCheckin = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({ status: "checked-in" });

    expect(unpaidCheckin.status).toBe(400);
    expect(unpaidCheckin.body.code).toBe("PAYMENT_REQUIRED_FOR_CHECKIN");

    // Valid check-in with payment and breakfast recalculates total server-side
    const checkinRes = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        status: "checked-in",
        isPaid: true,
        hasBreakFast: true,
      });

    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.status).toBe("checked-in");
    const expectedBreakfast = 2 * 2 * Number(testSettings.breakfastPrice);
    expect(checkinRes.body.extrasPrice).toBe(expectedBreakfast);
    expect(checkinRes.body.totalPrice).toBe(
      checkinRes.body.cabinPrice + expectedBreakfast,
    );

    // Valid check-out
    const checkoutRes = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({ status: "checked-out" });

    expect(checkoutRes.status).toBe(200);
    expect(checkoutRes.body.status).toBe("checked-out");

    // Invalid transition: checked-out -> unconfirmed
    const invalidRevert = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({ status: "unconfirmed" });

    expect(invalidRevert.status).toBe(409);
    expect(invalidRevert.body.code).toBe("INVALID_STATE_TRANSITION");

    // Audit trail contains creation + check-in + check-out
    const auditRes = await request(app)
      .get(`/api/bookings/${bookingId}/audit-logs`)
      .set("Authorization", `Bearer ${activeToken}`);

    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.map((log) => log.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "BOOKING_CREATED",
        "BOOKING_CHECKED_IN",
        "BOOKING_CHECKED_OUT",
      ]),
    );

    // Cancellation frees up the dates for a new booking
    const cancelTargetRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-11-01T00:00:00.000Z",
        endDate: "2030-11-03T00:00:00.000Z",
        numGuests: 2,
      });
    expect(cancelTargetRes.status).toBe(201);
    createdBookingIds.push(cancelTargetRes.body.id);

    const cancelRes = await request(app)
      .patch(`/api/bookings/${cancelTargetRes.body.id}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({ status: "cancelled" });
    expect(cancelRes.status).toBe(200);

    const rebookRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-11-01T00:00:00.000Z",
        endDate: "2030-11-03T00:00:00.000Z",
        numGuests: 2,
      });
    expect(rebookRes.status).toBe(201);
    createdBookingIds.push(rebookRes.body.id);
  });

  it("blocks deactivated users from logging in or calling protected endpoints", async () => {
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: inactiveUser.email,
        password: "test-password-123",
      });

    expect(loginRes.status).toBe(403);
    expect(loginRes.body.code).toBe("ACCOUNT_INACTIVE");

    const protectedRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${inactiveToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2030-12-01T00:00:00.000Z",
        endDate: "2030-12-03T00:00:00.000Z",
        numGuests: 1,
      });

    expect(protectedRes.status).toBe(403);
    expect(protectedRes.body.code).toBe("ACCOUNT_INACTIVE");
  });
});
