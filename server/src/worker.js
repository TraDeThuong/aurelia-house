import "dotenv/config";
import prisma from "./lib/prisma.js";
import { closeCacheRedis, waitForRedisReady } from "./lib/redis.js";
import {
  startAiChatFallbackWorker,
  stopAiChatFallbackResources,
} from "./queues/aiChatFallbackQueue.js";
import {
  startBookingExpiryWorker,
  stopBookingExpiryResources,
} from "./queues/bookingExpiryQueue.js";
import realtimeBus from "./realtime/realtimeBus.js";
import { pruneExpiredSecurityRecords } from "./services/cleanupService.js";

let cleanupTimer = null;

async function bootstrapWorker() {
  const redisReady = await waitForRedisReady(5000);
  if (!redisReady) {
    console.error("Redis is required for standalone worker process");
    process.exit(1);
  }

  await realtimeBus.initRedisPubSub();
  await startBookingExpiryWorker();
  await startAiChatFallbackWorker();

  await pruneExpiredSecurityRecords().catch(() => {});
  cleanupTimer = setInterval(() => {
    pruneExpiredSecurityRecords().catch(() => {});
  }, 60 * 60 * 1000);
  cleanupTimer.unref();

  console.log(
    "Aurelia House BullMQ Worker running (booking-expiry + ai-chat-fallback + Redis Pub/Sub)",
  );
}

bootstrapWorker();

async function shutdown() {
  if (cleanupTimer) clearInterval(cleanupTimer);
  await stopBookingExpiryResources();
  await stopAiChatFallbackResources();
  await realtimeBus.closeRedisPubSub();
  await closeCacheRedis();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
