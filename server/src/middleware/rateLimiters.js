import { rateLimit, MemoryStore } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { getCacheRedis, isRedisDisabled } from "../lib/redis.js";

class ResilientRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.memoryStore = new MemoryStore();
    this.redisStore = null;
    this.options = null;
  }

  init(options) {
    this.options = options;
    this.memoryStore.init(options);
  }

  getActiveStore() {
    if (isRedisDisabled()) return this.memoryStore;
    const redis = getCacheRedis();
    if (!redis || redis.status !== "ready") {
      return this.memoryStore;
    }

    if (!this.redisStore) {
      this.redisStore = new RedisStore({
        prefix: this.prefix,
        sendCommand: (...args) => redis.call(...args),
      });
      if (this.options) {
        this.redisStore.init(this.options);
      }
    }
    return this.redisStore;
  }

  async increment(key) {
    const store = this.getActiveStore();
    if (store === this.memoryStore) {
      return this.memoryStore.increment(key);
    }
    try {
      return await store.increment(key);
    } catch {
      return this.memoryStore.increment(key);
    }
  }

  async decrement(key) {
    const store = this.getActiveStore();
    if (store === this.memoryStore) {
      return this.memoryStore.decrement(key);
    }
    try {
      return await store.decrement(key);
    } catch {
      return this.memoryStore.decrement(key);
    }
  }

  async resetKey(key) {
    const store = this.getActiveStore();
    await this.memoryStore.resetKey(key);
    if (store !== this.memoryStore) {
      await store.resetKey(key).catch(() => {});
    }
  }
}

export function createRateLimiter({
  prefix,
  windowMs,
  max,
  message = "Too many requests, please try again later.",
  code = "RATE_LIMIT_EXCEEDED",
  skipSuccessfulRequests = false,
  skip,
  keyGenerator,
}) {
  const effectivePrefix =
    process.env.NODE_ENV === "test" ? `test:${process.pid}:${prefix}` : prefix;
  const store = new ResilientRateLimitStore(effectivePrefix);

  const limiter = rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests,
    ...(skip ? { skip } : {}),
    store,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_req, res) => {
      res.status(429).json({
        error: message,
        code,
      });
    },
  });

  limiter.resetKey = (key) => store.resetKey(key);
  return limiter;
}

const skipGeneralLimitInTest = () =>
  process.env.NODE_ENV === "test" &&
  process.env.TEST_ENFORCE_GENERAL_RATE_LIMIT !== "true";

export const loginRateLimiter = createRateLimiter({
  prefix: "rl:auth:login:",
  windowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  max: () => Number(process.env.LOGIN_RATE_LIMIT_MAX || 10),
  skipSuccessfulRequests: true,
  message: "Too many failed login attempts. Please wait and try again.",
  code: "LOGIN_RATE_LIMITED",
});

export const refreshRateLimiter = createRateLimiter({
  prefix: "rl:auth:refresh:",
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.REFRESH_RATE_LIMIT_MAX || 60),
  message: "Too many token refresh requests. Please try again later.",
  code: "REFRESH_RATE_LIMITED",
});

export const apiRateLimiter = createRateLimiter({
  prefix: "rl:api:general:",
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.API_RATE_LIMIT_MAX || 600),
  skip: skipGeneralLimitInTest,
  message: "Too many requests from this IP. Please slow down.",
  code: "API_RATE_LIMITED",
});

export const publicBookingRateLimiter = createRateLimiter({
  prefix: "rl:public:booking:",
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.PUBLIC_BOOKING_RATE_LIMIT_MAX || 30),
  skip: skipGeneralLimitInTest,
  message: "Too many booking requests. Please wait a few minutes.",
  code: "PUBLIC_BOOKING_RATE_LIMITED",
});

export const publicLookupRateLimiter = createRateLimiter({
  prefix: "rl:public:lookup:",
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.PUBLIC_LOOKUP_RATE_LIMIT_MAX || 60),
  skip: skipGeneralLimitInTest,
  message: "Too many reservation lookup attempts. Please wait a moment.",
  code: "PUBLIC_LOOKUP_RATE_LIMITED",
});
