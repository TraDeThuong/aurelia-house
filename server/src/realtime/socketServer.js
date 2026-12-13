import { Server } from "socket.io";
import { verifyAuthToken } from "../middleware/auth.js";
import {
  findConversationByGuestToken,
  markConversationRead,
  sendGuestMessage,
  sendStaffMessage,
} from "../services/chatService.js";
import realtimeBus from "./realtimeBus.js";

export const STAFF_OPS_ROOM = "staff:ops";
export const STAFF_INBOX_ROOM = "staff:inbox";

const CHAT_STAFF_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST"];

export function conversationRoom(conversationId) {
  return `conversation:${conversationId}`;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || true,
      credentials: true,
    },
  });

  // Default namespace: internal Staff Operations (/ops)
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || "";
      const bearerToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : null;
      const token = socket.handshake.auth?.token || bearerToken;

      const user = await verifyAuthToken(token);
      socket.data.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      };
      next();
    } catch (err) {
      next(new Error(err.message || "Unauthorized socket connection"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(STAFF_OPS_ROOM);
    socket.emit("realtime:ready", {
      userId: socket.data.user.id,
      room: STAFF_OPS_ROOM,
    });
  });

  const handleBookingEvent = ({ event, payload, emittedAt }) => {
    io.to(STAFF_OPS_ROOM).emit(event, {
      ...payload,
      emittedAt,
    });
  };

  realtimeBus.on("booking:event", handleBookingEvent);

  // /chat namespace: 2-way Guest <-> Staff Chat Box
  const chatIo = io.of("/chat");

  chatIo.use(async (socket, next) => {
    try {
      const guestSessionToken = socket.handshake.auth?.guestSessionToken;
      if (guestSessionToken) {
        const conversation = await findConversationByGuestToken(guestSessionToken);
        socket.data.actorType = "GUEST";
        socket.data.conversationId = conversation.id;
        socket.data.guestSessionToken = conversation.guestSessionToken;
        socket.data.displayName = conversation.guestName || "Guest";
        return next();
      }

      const authHeader = socket.handshake.headers?.authorization || "";
      const bearerToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : null;
      const token = socket.handshake.auth?.token || bearerToken;
      const user = await verifyAuthToken(token);

      if (!CHAT_STAFF_ROLES.includes(user.role)) {
        return next(new Error("Insufficient permissions for staff chat"));
      }

      socket.data.actorType = "STAFF";
      socket.data.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      };
      socket.data.displayName = user.fullName;
      return next();
    } catch (err) {
      return next(new Error(err.message || "Unauthorized chat connection"));
    }
  });

  chatIo.on("connection", (socket) => {
    if (socket.data.actorType === "GUEST") {
      const room = conversationRoom(socket.data.conversationId);
      socket.join(room);
      socket.emit("chat:ready", {
        actorType: "GUEST",
        conversationId: socket.data.conversationId,
        room,
      });
    } else {
      socket.join(STAFF_INBOX_ROOM);
      socket.emit("chat:ready", {
        actorType: "STAFF",
        userId: socket.data.user.id,
        room: STAFF_INBOX_ROOM,
      });
    }

    socket.on("chat:join", ({ conversationId } = {}, ack) => {
      const targetId = Number(conversationId);
      if (!Number.isInteger(targetId)) {
        return ack?.({ ok: false, error: "Invalid conversationId" });
      }
      if (
        socket.data.actorType === "GUEST" &&
        targetId !== socket.data.conversationId
      ) {
        return ack?.({ ok: false, error: "Forbidden conversation room" });
      }

      const room = conversationRoom(targetId);
      socket.join(room);
      return ack?.({ ok: true, room, conversationId: targetId });
    });

    socket.on("chat:send", async ({ conversationId, content } = {}, ack) => {
      try {
        let result;
        if (socket.data.actorType === "GUEST") {
          result = await sendGuestMessage({
            guestSessionToken: socket.data.guestSessionToken,
            content,
          });
        } else {
          const targetId = Number(conversationId);
          if (!Number.isInteger(targetId)) {
            return ack?.({ ok: false, error: "Invalid conversationId" });
          }
          result = await sendStaffMessage({
            conversationId: targetId,
            staffUser: socket.data.user,
            content,
          });
        }
        return ack?.({ ok: true, message: result.message });
      } catch (err) {
        return ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("chat:typing", ({ conversationId, isTyping } = {}) => {
      const targetId =
        socket.data.actorType === "GUEST"
          ? socket.data.conversationId
          : Number(conversationId);

      if (!Number.isInteger(targetId)) return;

      const payload = {
        conversationId: targetId,
        actorType: socket.data.actorType,
        senderName: socket.data.displayName,
        isTyping: Boolean(isTyping),
      };

      if (socket.data.actorType === "GUEST") {
        socket
          .to(conversationRoom(targetId))
          .to(STAFF_INBOX_ROOM)
          .emit("chat:typing", payload);
      } else {
        socket.to(conversationRoom(targetId)).emit("chat:typing", payload);
      }
    });

    socket.on("chat:read", async ({ conversationId } = {}, ack) => {
      try {
        const targetId =
          socket.data.actorType === "GUEST"
            ? socket.data.conversationId
            : Number(conversationId);

        if (!Number.isInteger(targetId)) {
          return ack?.({ ok: false, error: "Invalid conversationId" });
        }

        const summary = await markConversationRead({
          conversationId: targetId,
          readerType: socket.data.actorType,
        });
        return ack?.({ ok: true, conversation: summary });
      } catch (err) {
        return ack?.({ ok: false, error: err.message });
      }
    });
  });

  const handleChatEvent = ({ event, payload, emittedAt }) => {
    const convId = payload?.conversationId ?? payload?.conversation?.id;
    const outbound = { ...payload, emittedAt };

    if (convId) {
      chatIo
        .to(conversationRoom(convId))
        .to(STAFF_INBOX_ROOM)
        .emit(event, outbound);
    } else {
      chatIo.to(STAFF_INBOX_ROOM).emit(event, outbound);
    }
  };

  realtimeBus.on("chat:event", handleChatEvent);

  const closeSocketServer = async () => {
    realtimeBus.off("booking:event", handleBookingEvent);
    realtimeBus.off("chat:event", handleChatEvent);
    await new Promise((resolve) => io.close(() => resolve()));
  };

  return { io, chatIo, closeSocketServer };
}
