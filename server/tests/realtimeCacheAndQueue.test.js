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

function waitForSocketEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);

    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(eventName, handler);
  });
}

describe("Redis Cache-Aside, BullMQ Auto-Expire & Socket.IO Realtime", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdBookingIds = [];
  const originalHoldTtl = process.env.BOOKING_HOLD_TTL_MS;
  const originalQueueName = process.env.BOOKING_EXPIRY_QUEUE_NAME;
  const originalRealtimeChannel = process.env.REALTIME_CHANNEL;

  let httpServer;
  let closeSocketServer;
  let serverUrl;
  let activeUser;
  let inactiveUser;
  let activeToken;
  let inactiveToken;
  let testCabin;
  let testGuest;

  beforeAll(async () => {
    process.env.BOOKING_HOLD_TTL_MS = "350";
    process.env.BOOKING_EXPIRY_QUEUE_NAME = `booking-expiry-test-${runSuffix}`;
    process.env.REALTIME_CHANNEL = `wild-oasis:realtime:test-${runSuffix}`;

    const redisReady = await waitForRedisReady(3000);
    if (!redisReady) {
      throw new Error("Redis must be running on 127.0.0.1:6379 for integration tests");
    }

    await realtimeBus.initRedisPubSub();
    await startBookingExpiryWorker();

    const passwordHash = await bcrypt.hash("test-password-123", 4);
    activeUser = await prisma.user.create({
      data: {
        email: `rt-active-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Realtime Active Staff",
        role: "RECEPTIONIST",
        jobTitle: "Receptionist",
        department: "Reception",
        isActive: true,
      },
    });

    inactiveUser = await prisma.user.create({
      data: {
        email: `rt-inactive-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Realtime Inactive Staff",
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
        name: `RT Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 1800000,
        discount: 100000,
        image: "/uploads/cabins/test.jpg",
        description: "Cabin for Redis/BullMQ/Socket.IO test",
      },
    });

    testGuest = await prisma.guest.create({
      data: {
        fullName: `RT Guest ${runSuffix}`,
        email: `rt-guest-${runSuffix}@example.com`,
        nationalID: `RT-${runSuffix}`,
        nationality: "VN",
        countryFlag: "https://flagcdn.com/w40/vn.png",
      },
    });

    httpServer = http.createServer(app);
    const socketRuntime = initSocketServer(httpServer);
    closeSocketServer = socketRuntime.closeSocketServer;

    await new Promise((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });
    const address = httpServer.address();
    serverUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (originalHoldTtl === undefined) {
      delete process.env.BOOKING_HOLD_TTL_MS;
    } else {
      process.env.BOOKING_HOLD_TTL_MS = originalHoldTtl;
    }
    if (originalQueueName === undefined) {
      delete process.env.BOOKING_EXPIRY_QUEUE_NAME;
    } else {
      process.env.BOOKING_EXPIRY_QUEUE_NAME = originalQueueName;
    }
    if (originalRealtimeChannel === undefined) {
      delete process.env.REALTIME_CHANNEL;
    } else {
      process.env.REALTIME_CHANNEL = originalRealtimeChannel;
    }

    if (closeSocketServer) {
      await closeSocketServer();
    }
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }

    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    if (testGuest?.id) {
      await prisma.guest.delete({ where: { id: testGuest.id } }).catch(() => {});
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

    await invalidateBookingCaches();
    await realtimeBus.closeRedisPubSub();
    await stopBookingExpiryResources();
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("serves MISS then HIT from Redis Cache-Aside and invalidates when bookings change", async () => {
    await invalidateBookingCaches();

    const firstSummary = await request(app)
      .get("/api/bookings/summary")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(firstSummary.status).toBe(200);
    expect(firstSummary.headers["x-cache"]).toBe("MISS");

    const secondSummary = await request(app)
      .get("/api/bookings/summary")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(secondSummary.status).toBe(200);
    expect(secondSummary.headers["x-cache"]).toBe("HIT");
    expect(secondSummary.body).toEqual(firstSummary.body);

    const firstOverview = await request(app)
      .get("/api/bookings/dashboard-overview")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(firstOverview.status).toBe(200);
    expect(firstOverview.headers["x-cache"]).toBe("MISS");

    const secondOverview = await request(app)
      .get("/api/bookings/dashboard-overview")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(secondOverview.status).toBe(200);
    expect(secondOverview.headers["x-cache"]).toBe("HIT");

    const firstCabins = await request(app)
      .get("/api/cabins")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(firstCabins.status).toBe(200);
    expect(firstCabins.headers["x-cache"]).toBe("MISS");

    const secondCabins = await request(app)
      .get("/api/cabins")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(secondCabins.status).toBe(200);
    expect(secondCabins.headers["x-cache"]).toBe("HIT");

    const createRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2031-01-10T00:00:00.000Z",
        endDate: "2031-01-12T00:00:00.000Z",
        numGuests: 2,
        isPaid: true,
        status: "checked-in",
      });
    expect(createRes.status).toBe(201);
    createdBookingIds.push(createRes.body.id);

    const afterMutationSummary = await request(app)
      .get("/api/bookings/summary")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(afterMutationSummary.status).toBe(200);
    expect(afterMutationSummary.headers["x-cache"]).toBe("MISS");
    expect(afterMutationSummary.body.totalCount).toBe(
      firstSummary.body.totalCount + 1,
    );
  });

  it("auto-expires unpaid unconfirmed bookings via BullMQ and broadcasts live Socket.IO events", async () => {
    const socket = createSocketClient(serverUrl, {
      auth: { token: activeToken },
      transports: ["websocket"],
    });

    try {
      await waitForSocketEvent(socket, "realtime:ready");

      const createdPromise = waitForSocketEvent(socket, "booking:created");
      const expiredPromise = waitForSocketEvent(socket, "booking:expired");

      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${activeToken}`)
        .send({
          cabinID: testCabin.id,
          guestID: testGuest.id,
          startDate: "2031-02-01T00:00:00.000Z",
          endDate: "2031-02-04T00:00:00.000Z",
          numGuests: 2,
          status: "unconfirmed",
          isPaid: false,
        });

      expect(createRes.status).toBe(201);
      const bookingId = createRes.body.id;
      createdBookingIds.push(bookingId);

      const createdEvent = await createdPromise;
      expect(createdEvent.bookingId).toBe(bookingId);
      expect(createdEvent.status).toBe("unconfirmed");

      const expiredEvent = await expiredPromise;
      expect(expiredEvent.bookingId).toBe(bookingId);
      expect(expiredEvent.status).toBe("cancelled");

      const dbBooking = await prisma.booking.findUnique({
        where: { id: bookingId },
      });
      expect(dbBooking?.status).toBe("cancelled");

      const auditLogs = await prisma.bookingAuditLog.findMany({
        where: { bookingID: bookingId },
      });
      expect(auditLogs.map((l) => l.action)).toContain("BOOKING_AUTO_EXPIRED");

      // Freed dates can now be booked again
      const rebookRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${activeToken}`)
        .send({
          cabinID: testCabin.id,
          guestID: testGuest.id,
          startDate: "2031-02-01T00:00:00.000Z",
          endDate: "2031-02-04T00:00:00.000Z",
          numGuests: 2,
          isPaid: true,
          status: "checked-in",
        });
      expect(rebookRes.status).toBe(201);
      createdBookingIds.push(rebookRes.body.id);
    } finally {
      socket.disconnect();
    }
  });

  it("cancels pending BullMQ expiry job when booking is paid and checked in before TTL", async () => {
    const createRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: "2031-03-01T00:00:00.000Z",
        endDate: "2031-03-03T00:00:00.000Z",
        numGuests: 2,
        status: "unconfirmed",
        isPaid: false,
      });

    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;
    createdBookingIds.push(bookingId);

    const checkinRes = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${activeToken}`)
      .send({ status: "checked-in", isPaid: true });

    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.status).toBe("checked-in");

    // Wait past the 350ms hold TTL to prove the job was cancelled and did not expire it
    await new Promise((resolve) => setTimeout(resolve, 600));

    const dbBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(dbBooking?.status).toBe("checked-in");
  });

  it("rejects unauthorized or deactivated users on Socket.IO handshake", async () => {
    const unauthSocket = createSocketClient(serverUrl, {
      transports: ["websocket"],
      reconnection: false,
    });

    const unauthError = await new Promise((resolve) => {
      unauthSocket.once("connect_error", (err) => resolve(err));
    });
    unauthSocket.disconnect();
    expect(unauthError.message).toMatch(/Not authenticated/i);

    const inactiveSocket = createSocketClient(serverUrl, {
      auth: { token: inactiveToken },
      transports: ["websocket"],
      reconnection: false,
    });

    const inactiveError = await new Promise((resolve) => {
      inactiveSocket.once("connect_error", (err) => resolve(err));
    });
    inactiveSocket.disconnect();
    expect(inactiveError.message).toMatch(/deactivated/i);
  });
});
