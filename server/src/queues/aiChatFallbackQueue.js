import { Queue, Worker } from "bullmq";
import {
  createRedisClient,
  isRedisDisabled,
  waitForRedisReady,
} from "../lib/redis.js";
import { handleAutoRespondIfUnanswered } from "../services/aiConciergeService.js";

export function getAiChatFallbackQueueName() {
  return process.env.AI_CHAT_FALLBACK_QUEUE_NAME || "ai-chat-fallback";
}

export function getAiFallbackDelayMs() {
  const parsed = Number(process.env.AI_CHAT_FALLBACK_DELAY_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15000;
}

export function isAiAutoResponderEnabled() {
  return process.env.AI_AUTO_RESPONDER_ENABLED !== "false";
}

const globalForAiQueue = globalThis;

function getJobId(conversationId) {
  return `ai-fallback-conv-${conversationId}`;
}

async function getAiQueue() {
  if (isRedisDisabled() || !isAiAutoResponderEnabled()) return null;

  const ready = await waitForRedisReady(1000);
  if (!ready) return null;

  if (!globalForAiQueue.__wildOasisAiFallbackQueue) {
    const connection = createRedisClient({ forBullMQ: true });
    if (!connection) return null;

    globalForAiQueue.__wildOasisAiFallbackQueueConnection = connection;
    globalForAiQueue.__wildOasisAiFallbackQueue = new Queue(
      getAiChatFallbackQueueName(),
      { connection },
    );
    await globalForAiQueue.__wildOasisAiFallbackQueue.waitUntilReady();
  }

  return globalForAiQueue.__wildOasisAiFallbackQueue;
}

export async function scheduleAiChatFallback(
  conversationId,
  triggerMessageId,
  { delayMs = getAiFallbackDelayMs() } = {},
) {
  const queue = await getAiQueue();
  if (!queue) return null;

  const jobId = getJobId(conversationId);
  const existing = await queue.getJob(jobId);
  if (existing) {
    await existing.remove().catch(() => {});
  }

  return queue.add(
    "ai-chat-auto-reply",
    { conversationId, triggerMessageId },
    {
      jobId,
      delay: Math.max(50, Number(delayMs)),
      removeOnComplete: true,
      removeOnFail: 20,
    },
  );
}

export async function cancelAiChatFallback(conversationId) {
  const queue = await getAiQueue();
  if (!queue) return false;

  const job = await queue.getJob(getJobId(conversationId));
  if (!job) return false;

  await job.remove().catch(() => {});
  return true;
}

export async function startAiChatFallbackWorker() {
  if (isRedisDisabled()) return null;

  const ready = await waitForRedisReady(1000);
  if (!ready) return null;

  if (globalForAiQueue.__wildOasisAiFallbackWorker) {
    return globalForAiQueue.__wildOasisAiFallbackWorker;
  }

  const connection = createRedisClient({ forBullMQ: true });
  if (!connection) return null;

  const worker = new Worker(
    getAiChatFallbackQueueName(),
    async (job) =>
      handleAutoRespondIfUnanswered({
        conversationId: job.data.conversationId,
        triggerMessageId: job.data.triggerMessageId,
      }),
    {
      connection,
      concurrency: 5,
    },
  );

  worker.on("failed", (job, err) => {
    console.warn(`[BullMQ AI] Job ${job?.id} failed: ${err.message}`);
  });

  worker.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") {
      console.warn(`[BullMQ AI] ${err.message}`);
    }
  });

  await worker.waitUntilReady();

  globalForAiQueue.__wildOasisAiFallbackWorkerConnection = connection;
  globalForAiQueue.__wildOasisAiFallbackWorker = worker;
  return worker;
}

export async function stopAiChatFallbackResources() {
  if (globalForAiQueue.__wildOasisAiFallbackWorker) {
    await globalForAiQueue.__wildOasisAiFallbackWorker.close().catch(() => {});
    globalForAiQueue.__wildOasisAiFallbackWorker = undefined;
  }
  if (globalForAiQueue.__wildOasisAiFallbackWorkerConnection) {
    await globalForAiQueue.__wildOasisAiFallbackWorkerConnection
      .quit()
      .catch(() =>
        globalForAiQueue.__wildOasisAiFallbackWorkerConnection.disconnect(),
      );
    globalForAiQueue.__wildOasisAiFallbackWorkerConnection = undefined;
  }
  if (globalForAiQueue.__wildOasisAiFallbackQueue) {
    await globalForAiQueue.__wildOasisAiFallbackQueue.close().catch(() => {});
    globalForAiQueue.__wildOasisAiFallbackQueue = undefined;
  }
  if (globalForAiQueue.__wildOasisAiFallbackQueueConnection) {
    await globalForAiQueue.__wildOasisAiFallbackQueueConnection
      .quit()
      .catch(() =>
        globalForAiQueue.__wildOasisAiFallbackQueueConnection.disconnect(),
      );
    globalForAiQueue.__wildOasisAiFallbackQueueConnection = undefined;
  }
}
