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
import { stopBookingExpiryResources } from "../src/queues/bookingExpiryQueue.js";
import realtimeBus from "../src/realtime/realtimeBus.js";
import { initSocketServer } from "../src/realtime/socketServer.js";
import { invalidateBookingCaches } from "../src/services/cacheService.js";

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

describe("Bài toán 05: Real-time Guest-Staff Chat Box (/chat Namespace & Staff Live Inbox)", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdConversationIds = [];
  const createdBookingIds = [];
  const createdGuestIds = [];
  const createdUserIds = [];
  const originalQueueName = process.env.BOOKING_EXPIRY_QUEUE_NAME;
  const originalRealtimeChannel = process.env.REALTIME_CHANNEL;

  let httpServer;
  let closeSocketServer;
  let serverUrl;
  let receptionistUser;
  let housekeepingUser;
  let receptionistToken;
  let housekeepingToken;
  let testCabin;
  let testGuest;
  let testBooking;

  beforeAll(async () => {
    process.env.BOOKING_EXPIRY_QUEUE_NAME = `booking-expiry-chat-${runSuffix}`;
    process.env.REALTIME_CHANNEL = `wild-oasis:realtime:chattest-${runSuffix}`;

    const redisReady = await waitForRedisReady(3000);
    if (!redisReady) {
      throw new Error("Redis must be running for Real-time Chat tests");
    }

    await realtimeBus.initRedisPubSub();

    const passwordHash = await bcrypt.hash("ChatPass123!", 4);
    receptionistUser = await prisma.user.create({
      data: {
        email: `chat-reception-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Lê Minh Thư",
        role: "RECEPTIONIST",
        jobTitle: "Front Desk Lead",
        department: "Reception",
        isActive: true,
      },
    });
    housekeepingUser = await prisma.user.create({
      data: {
        email: `chat-hk-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Nguyễn Quốc Đạt",
        role: "HOUSEKEEPING",
        jobTitle: "Housekeeping Supervisor",
        department: "Housekeeping",
        isActive: true,
      },
    });
    createdUserIds.push(receptionistUser.id, housekeepingUser.id);
    receptionistToken = signToken(receptionistUser);
    housekeepingToken = signToken(housekeepingUser);

    testCabin = await prisma.cabin.create({
      data: {
        name: `Chat Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 2200000,
        discount: 0,
        image: "/uploads/cabins/cabin-004.jpg",
        description: "Cabin for chat context tests",
      },
    });

    testGuest = await prisma.guest.create({
      data: {
        fullName: `Chat Guest ${runSuffix}`,
        email: `chat-guest-${runSuffix}@example.com`,
        nationalID: `CG-${runSuffix}`,
        nationality: "VN",
        countryFlag: "https://flagcdn.com/w40/vn.png",
      },
    });
    createdGuestIds.push(testGuest.id);

    testBooking = await prisma.booking.create({
      data: {
        bookingCode: `TWO-CHAT-${runSuffix.toUpperCase()}`,
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: new Date("2034-01-10T00:00:00.000Z"),
        endDate: new Date("2034-01-13T00:00:00.000Z"),
        numNights: 3,
        numGuests: 2,
        cabinPrice: 6600000,
        extrasPrice: 0,
        totalPrice: 6600000,
        status: "unconfirmed",
        isPaid: false,
        observations: "Early check-in requested",
      },
    });
    createdBookingIds.push(testBooking.id);

    httpServer = http.createServer(app);
    const runtime = initSocketServer(httpServer);
    closeSocketServer = runtime.closeSocketServer;
    await new Promise((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });
    serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
  });

  afterAll(async () => {
    if (originalQueueName === undefined) delete process.env.BOOKING_EXPIRY_QUEUE_NAME;
    else process.env.BOOKING_EXPIRY_QUEUE_NAME = originalQueueName;

    if (originalRealtimeChannel === undefined) delete process.env.REALTIME_CHANNEL;
    else process.env.REALTIME_CHANNEL = originalRealtimeChannel;

    if (closeSocketServer) await closeSocketServer();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));

    if (createdConversationIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: { id: { in: createdConversationIds } },
      });
    }
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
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
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    await invalidateBookingCaches();
    await realtimeBus.closeRedisPubSub();
    await stopBookingExpiryResources();
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("enforces auth and RBAC on /api/chat/staff and /chat Socket.IO namespace", async () => {
    expect((await request(app).get("/api/chat/staff/conversations")).status).toBe(401);
    expect(
      (
        await request(app)
          .get("/api/chat/staff/conversations")
          .set("Authorization", `Bearer ${housekeepingToken}`)
      ).status,
    ).toBe(403);

    const badSocket = createSocketClient(`${serverUrl}/chat`, {
      auth: { token: housekeepingToken },
      transports: ["websocket"],
      reconnection: false,
    });

    const err = await new Promise((resolve) => {
      badSocket.once("connect_error", (e) => resolve(e));
    });
    badSocket.disconnect();
    expect(err.message).toMatch(/Insufficient permissions/i);
  });

  it("links guest chat session to verified booking, exchanges real-time messages/typing/read over /chat, and persists history", async () => {
    // Unverified guest with wrong email does NOT link booking context
    const unverifiedRes = await request(app).post("/api/chat/guest/session").send({
      guestName: "Stranger",
      guestEmail: "stranger@example.com",
      bookingCode: testBooking.bookingCode,
    });
    expect(unverifiedRes.status).toBe(200);
    expect(unverifiedRes.body.conversation.bookingID).toBeNull();
    createdConversationIds.push(unverifiedRes.body.conversation.id);

    // Verified guest with bookingCode + matching email links booking context automatically
    const sessionRes = await request(app).post("/api/chat/guest/session").send({
      guestEmail: testGuest.email,
      bookingCode: testBooking.bookingCode,
    });
    expect(sessionRes.status).toBe(200);
    const conv = sessionRes.body.conversation;
    expect(conv.bookingID).toBe(testBooking.id);
    expect(conv.guestID).toBe(testGuest.id);
    expect(conv.guestSessionToken).toBeTruthy();
    createdConversationIds.push(conv.id);

    const guestSocket = createSocketClient(`${serverUrl}/chat`, {
      auth: { guestSessionToken: conv.guestSessionToken },
      transports: ["websocket"],
    });
    const staffSocket = createSocketClient(`${serverUrl}/chat`, {
      auth: { token: receptionistToken },
      transports: ["websocket"],
    });

    try {
      await Promise.all([
        waitForSocketEvent(guestSocket, "chat:ready"),
        waitForSocketEvent(staffSocket, "chat:ready"),
      ]);

      // Staff joins the conversation room
      const joinAck = await new Promise((resolve) => {
        staffSocket.emit("chat:join", { conversationId: conv.id }, resolve);
      });
      expect(joinAck.ok).toBe(true);

      // Guest typing indicator reaches staff
      const staffTypingPromise = waitForSocketEvent(
        staffSocket,
        "chat:typing",
        (p) => p.conversationId === conv.id && p.actorType === "GUEST" && p.isTyping === true,
      );
      guestSocket.emit("chat:typing", { conversationId: conv.id, isTyping: true });
      const typingPayload = await staffTypingPromise;
      expect(typingPayload.isTyping).toBe(true);

      // Guest sends a message -> Staff receives it in real time & unreadForStaff increments
      const staffMsgPromise = waitForSocketEvent(
        staffSocket,
        "chat:message",
        (p) => p.conversationId === conv.id && p.message?.senderType === "GUEST",
      );

      const guestSendAck = await new Promise((resolve) => {
        guestSocket.emit(
          "chat:send",
          { content: "Can we check in at 12:30 PM?" },
          resolve,
        );
      });
      expect(guestSendAck.ok).toBe(true);

      const receivedByStaff = await staffMsgPromise;
      expect(receivedByStaff.message.content).toBe("Can we check in at 12:30 PM?");

      // Unread count endpoint reflects unread message
      const unreadRes = await request(app)
        .get("/api/chat/staff/unread-count")
        .set("Authorization", `Bearer ${receptionistToken}`);
      expect(unreadRes.status).toBe(200);
      expect(unreadRes.body.unreadCount).toBeGreaterThanOrEqual(1);

      // Staff marks conversation read -> Guest receives chat:read
      const guestReadPromise = waitForSocketEvent(
        guestSocket,
        "chat:read",
        (p) => p.conversationId === conv.id && p.readerType === "STAFF",
      );
      const readAck = await new Promise((resolve) => {
        staffSocket.emit("chat:read", { conversationId: conv.id }, resolve);
      });
      expect(readAck.ok).toBe(true);
      expect(readAck.conversation.unreadForStaff).toBe(0);
      await guestReadPromise;

      // Staff replies via socket -> Guest receives real-time message
      const guestMsgPromise = waitForSocketEvent(
        guestSocket,
        "chat:message",
        (p) => p.conversationId === conv.id && p.message?.senderType === "STAFF",
      );
      const staffSendAck = await new Promise((resolve) => {
        staffSocket.emit(
          "chat:send",
          {
            conversationId: conv.id,
            content: "Certainly! Your cabin will be ready by 12:30 PM.",
          },
          resolve,
        );
      });
      expect(staffSendAck.ok).toBe(true);

      const receivedByGuest = await guestMsgPromise;
      expect(receivedByGuest.message.senderName).toBe(receptionistUser.fullName);

      // Staff Inbox detail includes full linked booking context and persisted history
      const detailRes = await request(app)
        .get(`/api/chat/staff/conversations/${conv.id}`)
        .set("Authorization", `Bearer ${receptionistToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.conversation.booking.bookingCode).toBe(testBooking.bookingCode);
      expect(detailRes.body.conversation.booking.cabin.name).toBe(testCabin.name);
      expect(detailRes.body.messages.map((m) => m.content)).toEqual(
        expect.arrayContaining([
          "Can we check in at 12:30 PM?",
          "Certainly! Your cabin will be ready by 12:30 PM.",
        ]),
      );

      // Guest reload fallback returns full message history
      const reloadRes = await request(app)
        .get("/api/chat/guest/conversations/current")
        .set("X-Guest-Session-Token", conv.guestSessionToken);
      expect(reloadRes.status).toBe(200);
      expect(reloadRes.body.messages.length).toBeGreaterThanOrEqual(3);

      // Staff marks conversation resolved, then guest sends new message -> auto-reopens!
      const resolveRes = await request(app)
        .patch(`/api/chat/staff/conversations/${conv.id}/status`)
        .set("Authorization", `Bearer ${receptionistToken}`)
        .send({ status: "RESOLVED" });
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.conversation.status).toBe("RESOLVED");

      const reopenViaMsg = await request(app)
        .post("/api/chat/guest/messages")
        .set("X-Guest-Session-Token", conv.guestSessionToken)
        .send({ content: "Also need airport pickup please!" });
      expect(reopenViaMsg.status).toBe(201);
      expect(reopenViaMsg.body.conversation.status).toBe("OPEN");
    } finally {
      guestSocket.disconnect();
      staffSocket.disconnect();
    }
  });
});
