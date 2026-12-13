import http from "node:http";
import app from "./app.js";
import { closeCacheRedis, waitForRedisReady } from "./lib/redis.js";
import {
  startAiChatFallbackWorker,
  stopAiChatFallbackResources,
} from "./queues/aiChatFallbackQueue.js";
import {
  startBookingExpiryWorker,
  stopBookingExpiryResources,
} from "./queues/bookingExpiryQueue.js";
import { initSocketServer } from "./realtime/socketServer.js";
import realtimeBus from "./realtime/realtimeBus.js";

const PORT = Number(process.env.PORT) || 3001;
const RUN_WORKERS_IN_API = process.env.RUN_WORKERS_IN_API !== "false";

const httpServer = http.createServer(app);
const { closeSocketServer } = initSocketServer(httpServer);

async function bootstrap() {
  const redisReady = await waitForRedisReady(1500);
  if (redisReady) {
    await realtimeBus.initRedisPubSub();
    if (RUN_WORKERS_IN_API) {
      await startBookingExpiryWorker();
      await startAiChatFallbackWorker();
      console.log(
        "Redis connected: Cache-Aside, Pub/Sub, and BullMQ workers active in API process",
      );
    } else {
      console.log(
        "Redis connected: Cache-Aside & Pub/Sub active (BullMQ workers delegated to worker service)",
      );
    }
  } else {
    console.warn("Redis unavailable: running in direct MySQL mode without cache/worker");
  }

  httpServer.listen(PORT, () => {
    console.log(`The Wild Oasis API + Socket.IO listening on http://localhost:${PORT}`);
  });
}

bootstrap();

async function shutdown() {
  await closeSocketServer();
  await realtimeBus.closeRedisPubSub();
  await stopBookingExpiryResources();
  await stopAiChatFallbackResources();
  await closeCacheRedis();
  httpServer.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
