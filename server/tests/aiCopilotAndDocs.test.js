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
  startAiChatFallbackWorker,
  stopAiChatFallbackResources,
} from "../src/queues/aiChatFallbackQueue.js";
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

describe("Bài toán 06: AI Concierge, Operations Copilot, BullMQ AI Fallback & OpenAPI Docs", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdConversationIds = [];
  const createdBookingIds = [];
  const createdGuestIds = [];
  const createdUserIds = [];

  const originalAiDelay = process.env.AI_CHAT_FALLBACK_DELAY_MS;
  const originalAiQueueName = process.env.AI_CHAT_FALLBACK_QUEUE_NAME;
  const originalRealtimeChannel = process.env.REALTIME_CHANNEL;
  const originalAiForceLocal = process.env.AI_FORCE_LOCAL;

  let httpServer;
  let closeSocketServer;
  let serverUrl;
  let managerUser;
  let housekeepingUser;
  let managerToken;
  let housekeepingToken;
  let testCabin;
  let testGuest;
  let testBooking;

  beforeAll(async () => {
    process.env.AI_CHAT_FALLBACK_DELAY_MS = "350";
    process.env.AI_CHAT_FALLBACK_QUEUE_NAME = `ai-chat-fallback-test-${runSuffix}`;
    process.env.REALTIME_CHANNEL = `wild-oasis:realtime:aitest-${runSuffix}`;
    process.env.AI_FORCE_LOCAL = "true";

    const redisReady = await waitForRedisReady(3000);
    if (!redisReady) {
      throw new Error("Redis must be running for AI Concierge tests");
    }

    await realtimeBus.initRedisPubSub();
    await startAiChatFallbackWorker();

    const passwordHash = await bcrypt.hash("AiPass123!", 4);
    managerUser = await prisma.user.create({
      data: {
        email: `ai-manager-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "AI Manager",
        role: "MANAGER",
        jobTitle: "Operations Manager",
        department: "Management",
        isActive: true,
      },
    });
    housekeepingUser = await prisma.user.create({
      data: {
        email: `ai-hk-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "AI Housekeeping",
        role: "HOUSEKEEPING",
        jobTitle: "Housekeeping",
        department: "Housekeeping",
        isActive: true,
      },
    });
    createdUserIds.push(managerUser.id, housekeepingUser.id);
    managerToken = signToken(managerUser);
    housekeepingToken = signToken(housekeepingUser);

    testCabin = await prisma.cabin.create({
      data: {
        name: `AI Cabin ${runSuffix}`,
        maxCapacity: 6,
        regularPrice: 3000000,
        discount: 0,
        image: "/uploads/cabins/cabin-005.jpg",
        description: "Cabin for AI Copilot & Auto-Responder tests",
      },
    });

    testGuest = await prisma.guest.create({
      data: {
        fullName: `AI Guest ${runSuffix}`,
        email: `ai-guest-${runSuffix}@example.com`,
        nationalID: `AI-${runSuffix}`,
        nationality: "VN",
        countryFlag: "https://flagcdn.com/w40/vn.png",
      },
    });
    createdGuestIds.push(testGuest.id);

    testBooking = await prisma.booking.create({
      data: {
        bookingCode: `TWO-AI-${runSuffix.toUpperCase()}`,
        cabinID: testCabin.id,
        guestID: testGuest.id,
        startDate: new Date("2035-07-01T00:00:00.000Z"),
        endDate: new Date("2035-07-03T00:00:00.000Z"),
        numNights: 2,
        numGuests: 4,
        cabinPrice: 6000000,
        extrasPrice: 0,
        totalPrice: 6000000,
        status: "unconfirmed",
        isPaid: false,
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
    if (originalAiDelay === undefined) delete process.env.AI_CHAT_FALLBACK_DELAY_MS;
    else process.env.AI_CHAT_FALLBACK_DELAY_MS = originalAiDelay;

    if (originalAiQueueName === undefined) delete process.env.AI_CHAT_FALLBACK_QUEUE_NAME;
    else process.env.AI_CHAT_FALLBACK_QUEUE_NAME = originalAiQueueName;

    if (originalRealtimeChannel === undefined) delete process.env.REALTIME_CHANNEL;
    else process.env.REALTIME_CHANNEL = originalRealtimeChannel;

    if (originalAiForceLocal === undefined) delete process.env.AI_FORCE_LOCAL;
    else process.env.AI_FORCE_LOCAL = originalAiForceLocal;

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
    await stopAiChatFallbackResources();
    await stopBookingExpiryResources();
    await realtimeBus.closeRedisPubSub();
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("serves OpenAPI JSON specification and interactive Swagger UI", async () => {
    const jsonRes = await request(app).get("/api/openapi.json");
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe("3.0.3");
    expect(jsonRes.body.paths["/api/public/bookings"]).toBeDefined();
    expect(jsonRes.body.paths["/api/payments/webhook"]).toBeDefined();
    expect(jsonRes.body.paths["/api/ai/copilot/query"]).toBeDefined();

    const docsRes = await request(app).get("/api/docs/");
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toMatch(/swagger-ui/i);
  });

  it("executes read-only MySQL tools and RAG in AI Operations Copilot and enforces RBAC", async () => {
    expect(
      (
        await request(app)
          .post("/api/ai/copilot/query")
          .send({ prompt: "Cuối tuần này còn phòng không?" })
      ).status,
    ).toBe(401);

    expect(
      (
        await request(app)
          .post("/api/ai/copilot/query")
          .set("Authorization", `Bearer ${housekeepingToken}`)
          .send({ prompt: "Tổng doanh thu 7 ngày qua?" })
      ).status,
    ).toBe(403);

    // 1. Availability query
    const availRes = await request(app)
      .post("/api/ai/copilot/query")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ prompt: "Cuối tuần này còn phòng nào cho 4 người không?" });

    expect(availRes.status).toBe(200);
    expect(availRes.body.toolCalls.map((t) => t.name)).toContain(
      "search_available_cabins",
    );
    expect(availRes.body.cards[0].type).toBe("CABIN_AVAILABILITY");
    expect(
      availRes.body.cards[0].items.some((item) => item.id === testCabin.id),
    ).toBe(true);

    // 2. Revenue & unpaid summary query
    const revRes = await request(app)
      .post("/api/ai/copilot/query")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        prompt: "Tổng doanh thu 7 ngày qua và phòng nào đang chưa thanh toán?",
      });

    expect(revRes.status).toBe(200);
    expect(revRes.body.toolCalls.map((t) => t.name)).toContain(
      "get_revenue_and_unpaid_summary",
    );
    const revCard = revRes.body.cards.find((c) => c.type === "REVENUE_SUMMARY");
    expect(revCard).toBeDefined();
    expect(revCard.metrics.unpaidCount).toBeGreaterThanOrEqual(1);

    // 3. Policy RAG query
    const policyRes = await request(app)
      .post("/api/ai/copilot/query")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ prompt: "Chính sách giờ check-in, giá ăn sáng và thuế đặt cọc?" });

    expect(policyRes.status).toBe(200);
    expect(policyRes.body.toolCalls.map((t) => t.name)).toContain(
      "get_resort_policies_rag",
    );
    expect(policyRes.body.answer).toMatch(/check-in|14:00|breakfast/i);
  });

  it("generates staff AI chat draft and triggers BullMQ AI auto-responder only when staff does not reply in time", async () => {
    // Conversation A: Guest asks about breakfast & check-in -> no staff reply -> BullMQ AI auto-responds!
    const sessionA = await request(app).post("/api/chat/guest/session").send({
      guestEmail: testGuest.email,
      bookingCode: testBooking.bookingCode,
    });
    const convA = sessionA.body.conversation;
    createdConversationIds.push(convA.id);

    const guestSocket = createSocketClient(`${serverUrl}/chat`, {
      auth: { guestSessionToken: convA.guestSessionToken },
      transports: ["websocket"],
    });

    try {
      await waitForSocketEvent(guestSocket, "chat:ready");

      const aiMsgPromise = waitForSocketEvent(
        guestSocket,
        "chat:message",
        (p) => p.conversationId === convA.id && p.message?.senderType === "AI",
      );

      const sendRes = await request(app)
        .post("/api/chat/guest/messages")
        .set("X-Guest-Session-Token", convA.guestSessionToken)
        .send({ content: "Giờ check-in và giá ăn sáng bên mình như thế nào ạ?" });
      expect(sendRes.status).toBe(201);

      // Staff Draft endpoint returns grounded suggestion with RAG + booking context
      const draftRes = await request(app)
        .post("/api/ai/chat/draft")
        .set("Authorization", `Bearer ${managerToken}`)
        .send({ conversationId: convA.id });
      expect(draftRes.status).toBe(200);
      expect(draftRes.body.draft).toContain(testBooking.bookingCode);
      expect(draftRes.body.toolCalls.map((t) => t.name)).toContain(
        "get_resort_policies_rag",
      );

      // Wait for BullMQ AI fallback event over Socket.IO
      const aiEvent = await aiMsgPromise;
      expect(aiEvent.message.senderType).toBe("AI");
      expect(aiEvent.message.content).toMatch(/Aria|14:00|breakfast/i);
    } finally {
      guestSocket.disconnect();
    }

    // Conversation B: Staff replies before 350ms TTL -> AI auto-responder is cancelled!
    const sessionB = await request(app).post("/api/chat/guest/session").send({
      guestName: "Fast Staff Reply Guest",
    });
    const convB = sessionB.body.conversation;
    createdConversationIds.push(convB.id);

    const guestMsgB = await request(app)
      .post("/api/chat/guest/messages")
      .set("X-Guest-Session-Token", convB.guestSessionToken)
      .send({ content: "Cuối tuần này còn phòng không?" });
    expect(guestMsgB.status).toBe(201);

    const staffReplyB = await request(app)
      .post(`/api/chat/staff/conversations/${convB.id}/messages`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ content: "Chào bạn, lễ tân xin hỗ trợ ngay ạ!" });
    expect(staffReplyB.status).toBe(201);

    await new Promise((resolve) => setTimeout(resolve, 600));
    const messagesB = await prisma.message.findMany({
      where: { conversationID: convB.id },
    });
    expect(messagesB.some((m) => m.senderType === "AI")).toBe(false);
  });
});
