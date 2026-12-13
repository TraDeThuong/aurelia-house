import crypto from "node:crypto";
import prisma from "../lib/prisma.js";
import { notFound, unauthorized } from "../lib/errors.js";
import realtimeBus from "../realtime/realtimeBus.js";
import {
  cancelAiChatFallback,
  scheduleAiChatFallback,
} from "../queues/aiChatFallbackQueue.js";
import {
  guestChatSessionSchema,
  sendMessageSchema,
  updateConversationStatusSchema,
} from "../validators/chatSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

function hashLookupToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function serializeBookingContext(booking) {
  if (!booking) return null;
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    status: booking.status,
    isPaid: booking.isPaid,
    startDate: booking.startDate,
    endDate: booking.endDate,
    numNights: booking.numNights,
    numGuests: booking.numGuests,
    totalPrice: booking.totalPrice,
    paidAmount: booking.paidAmount,
    hasBreakFast: booking.hasBreakFast,
    observations: booking.observations,
    cabin: booking.Cabins
      ? {
          id: booking.Cabins.id,
          name: booking.Cabins.name,
        }
      : undefined,
  };
}

function serializeConversationSummary(conv, includeSessionToken = false) {
  const latestMessage = conv.messages?.[0] ?? null;
  return {
    id: conv.id,
    guestID: conv.guestID,
    bookingID: conv.bookingID,
    guestName: conv.guestName,
    guestEmail: conv.guestEmail,
    ...(includeSessionToken ? { guestSessionToken: conv.guestSessionToken } : {}),
    status: conv.status,
    lastMessageAt: conv.lastMessageAt,
    unreadForStaff: conv.unreadForStaff,
    unreadForGuest: conv.unreadForGuest,
    createdAt: conv.createdAt,
    guest: conv.guest
      ? {
          id: conv.guest.id,
          fullName: conv.guest.fullName,
          email: conv.guest.email,
          nationality: conv.guest.nationality,
          countryFlag: conv.guest.countryFlag,
          nationalID: conv.guest.nationalID,
        }
      : null,
    booking: serializeBookingContext(conv.booking),
    lastMessage: latestMessage
      ? {
          id: latestMessage.id,
          senderType: latestMessage.senderType,
          senderName: latestMessage.senderName,
          content: latestMessage.content,
          createdAt: latestMessage.createdAt,
        }
      : null,
  };
}

async function resolveVerifiedBookingLink({ bookingCode, guestEmail, lookupToken }) {
  if (!bookingCode) return null;
  const normalizedCode = String(bookingCode).trim().toUpperCase();
  const booking = await prisma.booking.findUnique({
    where: { bookingCode: normalizedCode },
    include: {
      Cabins: { select: { id: true, name: true } },
      Guests: true,
    },
  });
  if (!booking) return null;

  const emailMatches =
    guestEmail &&
    booking.Guests?.email?.toLowerCase() === String(guestEmail).trim().toLowerCase();
  const tokenMatches =
    lookupToken &&
    booking.lookupTokenHash &&
    booking.lookupTokenHash === hashLookupToken(lookupToken);

  if (!emailMatches && !tokenMatches) {
    return null;
  }

  return booking;
}

export async function findConversationByGuestToken(guestSessionToken) {
  if (!guestSessionToken) {
    throw unauthorized("Guest chat session token is required", "CHAT_SESSION_REQUIRED");
  }

  const conversation = await prisma.conversation.findUnique({
    where: { guestSessionToken: String(guestSessionToken).trim() },
    include: {
      guest: true,
      booking: {
        include: { Cabins: { select: { id: true, name: true } } },
      },
    },
  });

  if (!conversation) {
    throw unauthorized("Invalid guest chat session", "INVALID_CHAT_SESSION");
  }

  return conversation;
}

export async function createOrResumeGuestConversation(rawBody = {}) {
  const input = parseWithSchema(guestChatSessionSchema, rawBody);

  const verifiedBooking = await resolveVerifiedBookingLink({
    bookingCode: input.bookingCode,
    guestEmail: input.guestEmail,
    lookupToken: input.lookupToken,
  });

  let conversation = null;
  if (input.guestSessionToken) {
    conversation = await prisma.conversation.findUnique({
      where: { guestSessionToken: input.guestSessionToken },
    });
  }

  if (conversation) {
    const updateData = {};
    if (input.guestName && conversation.guestName === "Guest") {
      updateData.guestName = input.guestName;
    }
    if (input.guestEmail && !conversation.guestEmail) {
      updateData.guestEmail = input.guestEmail.toLowerCase();
    }
    if (verifiedBooking && !conversation.bookingID) {
      updateData.bookingID = verifiedBooking.id;
      updateData.guestID = verifiedBooking.guestID;
      if (verifiedBooking.Guests?.fullName) {
        updateData.guestName = verifiedBooking.Guests.fullName;
      }
      if (verifiedBooking.Guests?.email) {
        updateData.guestEmail = verifiedBooking.Guests.email;
      }
    }

    if (Object.keys(updateData).length > 0) {
      conversation = await prisma.conversation.update({
        where: { id: conversation.id },
        data: updateData,
      });
    }
  } else {
    const sessionToken = crypto.randomBytes(24).toString("hex");
    const resolvedName =
      verifiedBooking?.Guests?.fullName || input.guestName || "Guest";
    const resolvedEmail =
      verifiedBooking?.Guests?.email ||
      (input.guestEmail ? input.guestEmail.toLowerCase() : null);

    conversation = await prisma.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: {
          guestSessionToken: sessionToken,
          guestName: resolvedName,
          guestEmail: resolvedEmail,
          guestID: verifiedBooking?.guestID ?? null,
          bookingID: verifiedBooking?.id ?? null,
          status: "OPEN",
        },
      });

      await tx.message.create({
        data: {
          conversationID: created.id,
          senderType: "SYSTEM",
          senderName: "The Wild Oasis Concierge",
          content: verifiedBooking
            ? `Connected to Concierge Desk for reservation ${verifiedBooking.bookingCode} (Cabin ${verifiedBooking.Cabins?.name ?? ""}). How may we assist your stay?`
            : "Welcome to The Wild Oasis Concierge! Ask us anything about our cabins, check-in hours, or your reservation.",
        },
      });

      return created;
    });
  }

  const full = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    include: {
      guest: true,
      booking: {
        include: { Cabins: { select: { id: true, name: true } } },
      },
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return {
    conversation: serializeConversationSummary(full, true),
    messages: full.messages,
  };
}

export async function getGuestConversation(guestSessionToken) {
  const existing = await findConversationByGuestToken(guestSessionToken);
  const messages = await prisma.message.findMany({
    where: { conversationID: existing.id },
    orderBy: { createdAt: "asc" },
  });

  return {
    conversation: serializeConversationSummary(existing, true),
    messages,
  };
}

async function appendMessageAndNotify({
  conversationId,
  senderType,
  senderUserId = null,
  senderName,
  rawContent,
}) {
  const { content } = parseWithSchema(sendMessageSchema, { content: rawContent });
  const now = new Date();

  const { message, updatedConversation } = await prisma.$transaction(async (tx) => {
    const existing = await tx.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!existing) {
      throw notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
    }

    const msg = await tx.message.create({
      data: {
        conversationID: conversationId,
        senderType,
        senderUserID: senderUserId,
        senderName,
        content,
      },
    });

    const conversationData = {
      lastMessageAt: now,
      ...(senderType === "GUEST"
        ? {
            unreadForStaff: { increment: 1 },
            unreadForGuest: 0,
            status: "OPEN",
          }
        : {}),
      ...(senderType === "STAFF" || senderType === "AI"
        ? {
            unreadForGuest: { increment: 1 },
            unreadForStaff: 0,
          }
        : {}),
    };

    if (senderType === "STAFF") {
      await tx.message.updateMany({
        where: {
          conversationID: conversationId,
          senderType: "GUEST",
          readAt: null,
        },
        data: { readAt: now },
      });
    } else if (senderType === "GUEST") {
      await tx.message.updateMany({
        where: {
          conversationID: conversationId,
          senderType: { in: ["STAFF", "AI"] },
          readAt: null,
        },
        data: { readAt: now },
      });
    }

    const updated = await tx.conversation.update({
      where: { id: conversationId },
      data: conversationData,
      include: {
        guest: true,
        booking: {
          include: { Cabins: { select: { id: true, name: true } } },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    return { message: msg, updatedConversation: updated };
  });

  const summary = serializeConversationSummary(updatedConversation, false);

  await realtimeBus.emitChatEvent("chat:message", {
    conversationId,
    message,
  });

  await realtimeBus.emitChatEvent("chat:conversation-updated", {
    conversation: summary,
  });

  return { message, conversation: summary };
}

export async function sendGuestMessage({ guestSessionToken, content }) {
  const conversation = await findConversationByGuestToken(guestSessionToken);
  const result = await appendMessageAndNotify({
    conversationId: conversation.id,
    senderType: "GUEST",
    senderName: conversation.guestName || "Guest",
    rawContent: content,
  });
  await scheduleAiChatFallback(conversation.id, result.message.id);
  return result;
}

export async function sendStaffMessage({ conversationId, staffUser, content }) {
  const result = await appendMessageAndNotify({
    conversationId: Number(conversationId),
    senderType: "STAFF",
    senderUserId: staffUser.id,
    senderName: staffUser.fullName,
    rawContent: content,
  });
  await cancelAiChatFallback(Number(conversationId));
  return result;
}

export async function markConversationRead({ conversationId, readerType }) {
  const convId = Number(conversationId);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.conversation.findUnique({ where: { id: convId } });
    if (!existing) {
      throw notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
    }

    const targetSenderTypes =
      readerType === "STAFF" ? ["GUEST"] : ["STAFF", "AI"];

    await tx.message.updateMany({
      where: {
        conversationID: convId,
        senderType: { in: targetSenderTypes },
        readAt: null,
      },
      data: { readAt: now },
    });

    return tx.conversation.update({
      where: { id: convId },
      data:
        readerType === "STAFF"
          ? { unreadForStaff: 0 }
          : { unreadForGuest: 0 },
      include: {
        guest: true,
        booking: {
          include: { Cabins: { select: { id: true, name: true } } },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  });

  const summary = serializeConversationSummary(updated, false);

  await realtimeBus.emitChatEvent("chat:read", {
    conversationId: convId,
    readerType,
    readAt: now.toISOString(),
  });
  await realtimeBus.emitChatEvent("chat:conversation-updated", {
    conversation: summary,
  });

  return summary;
}

export async function listStaffConversations({ status = "ALL", search = "" } = {}) {
  const where = {};
  if (status === "OPEN" || status === "RESOLVED") {
    where.status = status;
  }

  const trimmed = String(search || "").trim();
  if (trimmed) {
    where.OR = [
      { guestName: { contains: trimmed } },
      { guestEmail: { contains: trimmed } },
      { booking: { bookingCode: { contains: trimmed } } },
    ];
  }

  const [conversations, unreadAgg] = await Promise.all([
    prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      include: {
        guest: true,
        booking: {
          include: { Cabins: { select: { id: true, name: true } } },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    prisma.conversation.aggregate({
      where: { status: "OPEN" },
      _sum: { unreadForStaff: true },
    }),
  ]);

  return {
    data: conversations.map((c) => serializeConversationSummary(c, false)),
    totalUnreadForStaff: unreadAgg._sum.unreadForStaff ?? 0,
  };
}

export async function getStaffUnreadCount() {
  const agg = await prisma.conversation.aggregate({
    where: { status: "OPEN" },
    _sum: { unreadForStaff: true },
  });
  return { unreadCount: agg._sum.unreadForStaff ?? 0 };
}

export async function getStaffConversationDetail(conversationId) {
  const convId = Number(conversationId);
  const conv = await prisma.conversation.findUnique({
    where: { id: convId },
    include: {
      guest: {
        include: {
          bookings: {
            orderBy: { startDate: "desc" },
            take: 5,
            include: { Cabins: { select: { id: true, name: true } } },
          },
        },
      },
      booking: {
        include: { Cabins: { select: { id: true, name: true } } },
      },
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!conv) {
    throw notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
  }

  let fallbackBooking = conv.booking;
  if (!fallbackBooking && conv.guest?.bookings?.length) {
    fallbackBooking = conv.guest.bookings[0];
  } else if (!fallbackBooking && conv.guestEmail) {
    fallbackBooking = await prisma.booking.findFirst({
      where: { Guests: { email: conv.guestEmail } },
      orderBy: { startDate: "desc" },
      include: { Cabins: { select: { id: true, name: true } } },
    });
  }

  return {
    conversation: {
      ...serializeConversationSummary(conv, false),
      booking: serializeBookingContext(fallbackBooking),
    },
    messages: conv.messages,
    recentBookings: (conv.guest?.bookings || []).map(serializeBookingContext),
  };
}

export async function updateConversationStatus({
  conversationId,
  rawBody,
  staffUser,
}) {
  const convId = Number(conversationId);
  const { status } = parseWithSchema(updateConversationStatusSchema, rawBody);

  const existing = await prisma.conversation.findUnique({ where: { id: convId } });
  if (!existing) {
    throw notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
  }

  const { systemMsg, updated } = await prisma.$transaction(async (tx) => {
    const conv = await tx.conversation.update({
      where: { id: convId },
      data: { status },
      include: {
        guest: true,
        booking: {
          include: { Cabins: { select: { id: true, name: true } } },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    const msg = await tx.message.create({
      data: {
        conversationID: convId,
        senderType: "SYSTEM",
        senderUserID: staffUser.id,
        senderName: staffUser.fullName,
        content:
          status === "RESOLVED"
            ? `Conversation marked as resolved by ${staffUser.fullName}.`
            : `Conversation reopened by ${staffUser.fullName}.`,
      },
    });

    return { systemMsg: msg, updated: conv };
  });

  const summary = serializeConversationSummary(updated, false);
  await realtimeBus.emitChatEvent("chat:message", {
    conversationId: convId,
    message: systemMsg,
  });
  await realtimeBus.emitChatEvent("chat:conversation-updated", {
    conversation: summary,
  });

  return summary;
}
