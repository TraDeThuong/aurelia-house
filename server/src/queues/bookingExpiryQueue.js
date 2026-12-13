import { Queue, Worker } from "bullmq";
import prisma from "../lib/prisma.js";
import {
  createRedisClient,
  isRedisDisabled,
  waitForRedisReady,
} from "../lib/redis.js";
import realtimeBus from "../realtime/realtimeBus.js";
import { invalidateBookingCaches } from "../services/cacheService.js";

export function getBookingExpiryQueueName() {
  return process.env.BOOKING_EXPIRY_QUEUE_NAME || "booking-expiry";
}

const globalForQueue = globalThis;

export function getDefaultHoldTtlMs() {
  const parsed = Number(process.env.BOOKING_HOLD_TTL_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15 * 60 * 1000;
}

function getExpiryJobId(bookingId) {
  return `expire-booking-${bookingId}`;
}

async function getExpiryQueue() {
  if (isRedisDisabled()) return null;

  const ready = await waitForRedisReady(1000);
  if (!ready) return null;

  if (!globalForQueue.__wildOasisExpiryQueue) {
    const connection = createRedisClient({ forBullMQ: true });
    if (!connection) return null;

    globalForQueue.__wildOasisExpiryQueueConnection = connection;
    globalForQueue.__wildOasisExpiryQueue = new Queue(
      getBookingExpiryQueueName(),
      { connection },
    );
    await globalForQueue.__wildOasisExpiryQueue.waitUntilReady();
  }

  return globalForQueue.__wildOasisExpiryQueue;
}

export async function scheduleBookingExpiry(
  bookingId,
  { delayMs = getDefaultHoldTtlMs() } = {},
) {
  const queue = await getExpiryQueue();
  if (!queue) return null;

  const jobId = getExpiryJobId(bookingId);
  const existing = await queue.getJob(jobId);
  if (existing) {
    await existing.remove().catch(() => {});
  }

  return queue.add(
    "expire-unpaid-booking",
    { bookingId },
    {
      jobId,
      delay: Math.max(50, Number(delayMs)),
      removeOnComplete: true,
      removeOnFail: 20,
    },
  );
}

export async function cancelBookingExpiry(bookingId) {
  const queue = await getExpiryQueue();
  if (!queue) return false;

  const job = await queue.getJob(getExpiryJobId(bookingId));
  if (!job) return false;

  await job.remove().catch(() => {});
  return true;
}

export async function processBookingExpiryJob(bookingId) {
  const result = await prisma.$transaction(
    async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: Number(bookingId) },
        select: {
          id: true,
          cabinID: true,
          status: true,
          isPaid: true,
        },
      });

      if (!booking) {
        return { skipped: true, reason: "BOOKING_NOT_FOUND" };
      }

      if (booking.status !== "unconfirmed" || booking.isPaid) {
        return { skipped: true, reason: "BOOKING_ALREADY_SETTLED" };
      }

      await tx.$queryRaw`
        SELECT id FROM cabins WHERE id = ${booking.cabinID} FOR UPDATE
      `;

      const fresh = await tx.booking.findUnique({
        where: { id: booking.id },
        select: { id: true, cabinID: true, status: true, isPaid: true },
      });

      if (!fresh || fresh.status !== "unconfirmed" || fresh.isPaid) {
        return { skipped: true, reason: "BOOKING_ALREADY_SETTLED" };
      }

      const updated = await tx.booking.update({
        where: { id: fresh.id },
        data: { status: "cancelled" },
      });

      await tx.bookingAuditLog.create({
        data: {
          bookingID: updated.id,
          actorUserID: null,
          action: "BOOKING_AUTO_EXPIRED",
          fromStatus: "unconfirmed",
          toStatus: "cancelled",
          metadata: {
            reason: "Payment hold TTL expired before payment confirmation",
          },
        },
      });

      return { skipped: false, booking: updated };
    },
    { timeout: 10000 },
  );

  if (!result.skipped && result.booking) {
    await invalidateBookingCaches();
    await realtimeBus.emitBookingEvent("booking:expired", {
      bookingId: result.booking.id,
      cabinID: result.booking.cabinID,
      status: result.booking.status,
    });
  }

  return result;
}

export async function startBookingExpiryWorker() {
  if (isRedisDisabled()) return null;

  const ready = await waitForRedisReady(1000);
  if (!ready) return null;

  if (globalForQueue.__wildOasisExpiryWorker) {
    return globalForQueue.__wildOasisExpiryWorker;
  }

  const connection = createRedisClient({ forBullMQ: true });
  if (!connection) return null;

  const worker = new Worker(
    getBookingExpiryQueueName(),
    async (job) => processBookingExpiryJob(job.data.bookingId),
    {
      connection,
      concurrency: 5,
    },
  );

  worker.on("failed", (job, err) => {
    console.warn(`[BullMQ] Job ${job?.id} failed: ${err.message}`);
  });

  worker.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") {
      console.warn(`[BullMQ] ${err.message}`);
    }
  });

  await worker.waitUntilReady();

  globalForQueue.__wildOasisExpiryWorkerConnection = connection;
  globalForQueue.__wildOasisExpiryWorker = worker;
  return worker;
}

export async function stopBookingExpiryResources() {
  if (globalForQueue.__wildOasisExpiryWorker) {
    await globalForQueue.__wildOasisExpiryWorker.close().catch(() => {});
    globalForQueue.__wildOasisExpiryWorker = undefined;
  }
  if (globalForQueue.__wildOasisExpiryWorkerConnection) {
    await globalForQueue.__wildOasisExpiryWorkerConnection
      .quit()
      .catch(() => globalForQueue.__wildOasisExpiryWorkerConnection.disconnect());
    globalForQueue.__wildOasisExpiryWorkerConnection = undefined;
  }
  if (globalForQueue.__wildOasisExpiryQueue) {
    await globalForQueue.__wildOasisExpiryQueue.close().catch(() => {});
    globalForQueue.__wildOasisExpiryQueue = undefined;
  }
  if (globalForQueue.__wildOasisExpiryQueueConnection) {
    await globalForQueue.__wildOasisExpiryQueueConnection
      .quit()
      .catch(() => globalForQueue.__wildOasisExpiryQueueConnection.disconnect());
    globalForQueue.__wildOasisExpiryQueueConnection = undefined;
  }
}
