import { EventEmitter } from "node:events";
import { createRedisClient, isRedisDisabled, waitForRedisReady } from "../lib/redis.js";

function getRealtimeChannel() {
  return process.env.REALTIME_CHANNEL || "wild-oasis:realtime:bookings";
}

function getChatChannel() {
  return `${getRealtimeChannel()}:chat`;
}

class RealtimeEventBus extends EventEmitter {
  constructor() {
    super();
    this.pubClient = null;
    this.subClient = null;
    this.subscribedChannels = [];
  }

  async initRedisPubSub() {
    if (isRedisDisabled()) return false;
    const ready = await waitForRedisReady(1000);
    if (!ready) return false;

    const bookingChannel = getRealtimeChannel();
    const chatChannel = getChatChannel();

    if (
      this.subClient &&
      this.subscribedChannels[0] === bookingChannel &&
      this.subscribedChannels[1] === chatChannel
    ) {
      return true;
    }

    await this.closeRedisPubSub();

    this.pubClient = createRedisClient({ forBullMQ: true });
    this.subClient = createRedisClient({ forBullMQ: true });
    this.subscribedChannels = [bookingChannel, chatChannel];

    if (!this.pubClient || !this.subClient) {
      return false;
    }

    this.subClient.on("message", (msgChannel, rawMessage) => {
      try {
        const parsed = JSON.parse(rawMessage);
        if (msgChannel === this.subscribedChannels[0]) {
          this.emit("booking:event", parsed);
        } else if (msgChannel === this.subscribedChannels[1]) {
          this.emit("chat:event", parsed);
        }
      } catch {
        // Ignore malformed messages
      }
    });

    await Promise.all([
      new Promise((resolve) =>
        this.pubClient.status === "ready"
          ? resolve()
          : this.pubClient.once("ready", resolve),
      ),
      this.subClient.subscribe(bookingChannel, chatChannel),
    ]);
    return true;
  }

  async publishEnvelope(channel, localEventName, eventName, payload) {
    const envelope = {
      event: eventName,
      payload,
      emittedAt: new Date().toISOString(),
    };

    if (this.pubClient && this.pubClient.status === "ready") {
      try {
        await this.pubClient.publish(channel, JSON.stringify(envelope));
        return;
      } catch {
        // Fall back to local EventEmitter if publish fails
      }
    }

    this.emit(localEventName, envelope);
  }

  async emitBookingEvent(eventName, payload) {
    return this.publishEnvelope(
      getRealtimeChannel(),
      "booking:event",
      eventName,
      payload,
    );
  }

  async emitChatEvent(eventName, payload) {
    return this.publishEnvelope(
      getChatChannel(),
      "chat:event",
      eventName,
      payload,
    );
  }

  async closeRedisPubSub() {
    const pub = this.pubClient;
    const sub = this.subClient;
    this.pubClient = null;
    this.subClient = null;
    this.subscribedChannels = [];

    if (sub) {
      await sub.quit().catch(() => sub.disconnect());
    }
    if (pub) {
      await pub.quit().catch(() => pub.disconnect());
    }
  }
}

const globalForBus = globalThis;

const realtimeBus =
  globalForBus.__wildOasisRealtimeBus ?? new RealtimeEventBus();

if (process.env.NODE_ENV !== "production") {
  globalForBus.__wildOasisRealtimeBus = realtimeBus;
}

export default realtimeBus;
