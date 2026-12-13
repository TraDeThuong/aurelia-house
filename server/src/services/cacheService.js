import { getCacheRedis } from "../lib/redis.js";

export const CACHE_KEYS = Object.freeze({
  BOOKING_SUMMARY: "cache:bookings:summary",
  DASHBOARD_OVERVIEW: "cache:bookings:dashboard-overview",
  CABINS_LIST: "cache:cabins:list",
});

export async function getOrSetCache({ key, ttlSeconds = 60, fetcher }) {
  const redis = getCacheRedis();
  if (!redis || redis.status !== "ready") {
    const data = await fetcher();
    return { data, cacheStatus: "BYPASS" };
  }

  try {
    const cachedRaw = await redis.get(key);
    if (cachedRaw !== null) {
      return { data: JSON.parse(cachedRaw), cacheStatus: "HIT" };
    }
  } catch {
    const data = await fetcher();
    return { data, cacheStatus: "BYPASS" };
  }

  const data = await fetcher();

  try {
    await redis.set(key, JSON.stringify(data), "EX", ttlSeconds);
  } catch {
    // Non-fatal cache write failure; caller still receives fresh DB data.
  }

  return { data, cacheStatus: "MISS" };
}

export async function invalidateCacheKeys(keys) {
  const redis = getCacheRedis();
  if (!redis || redis.status !== "ready" || !keys.length) {
    return;
  }

  try {
    await redis.del(...keys);
  } catch {
    // Non-fatal cache invalidation failure.
  }
}

export async function invalidateBookingCaches() {
  await invalidateCacheKeys([
    CACHE_KEYS.BOOKING_SUMMARY,
    CACHE_KEYS.DASHBOARD_OVERVIEW,
    CACHE_KEYS.CABINS_LIST,
  ]);
}
