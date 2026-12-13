import Redis from "ioredis";

export function getRedisUrl() {
  return process.env.REDIS_URL || "redis://127.0.0.1:6379";
}

export function isRedisDisabled() {
  return process.env.REDIS_DISABLED === "true";
}

export function createRedisClient({ forBullMQ = false } = {}) {
  if (isRedisDisabled()) {
    return null;
  }

  const client = new Redis(getRedisUrl(), {
    maxRetriesPerRequest: forBullMQ ? null : 1,
    enableReadyCheck: true,
    enableOfflineQueue: forBullMQ,
    lazyConnect: false,
    retryStrategy(times) {
      if (!forBullMQ && times > 3) {
        return null;
      }
      return Math.min(times * 200, 3000);
    },
  });

  client.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") {
      console.warn(`[Redis] ${err.message}`);
    }
  });

  return client;
}

const globalForRedis = globalThis;

export function getCacheRedis() {
  if (isRedisDisabled()) return null;
  if (!globalForRedis.__wildOasisCacheRedis) {
    globalForRedis.__wildOasisCacheRedis = createRedisClient({ forBullMQ: false });
  }
  return globalForRedis.__wildOasisCacheRedis;
}

export async function waitForRedisReady(timeoutMs = 1500) {
  const client = getCacheRedis();
  if (!client) return false;
  if (client.status === "ready") return true;
  if (client.status === "end" || client.status === "close") return false;

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve(client.status === "ready");
    }, timeoutMs);

    const onReady = () => {
      cleanup();
      resolve(true);
    };
    const onError = () => {
      cleanup();
      resolve(false);
    };
    const cleanup = () => {
      clearTimeout(timer);
      client.off("ready", onReady);
      client.off("error", onError);
    };

    client.once("ready", onReady);
    client.once("error", onError);
  });
}

export async function isRedisHealthy() {
  const client = getCacheRedis();
  if (!client || client.status !== "ready") {
    return false;
  }
  try {
    const pong = await client.ping();
    return pong === "PONG";
  } catch {
    return false;
  }
}

export async function closeCacheRedis() {
  const client = globalForRedis.__wildOasisCacheRedis;
  if (client) {
    globalForRedis.__wildOasisCacheRedis = undefined;
    await client.quit().catch(() => client.disconnect());
  }
}
