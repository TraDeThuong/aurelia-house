import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  publicBookingRateLimiter,
  publicLookupRateLimiter,
} from "../middleware/rateLimiters.js";
import {
  createOrResumeGuestConversation,
  findConversationByGuestToken,
  getGuestConversation,
  getStaffConversationDetail,
  getStaffUnreadCount,
  listStaffConversations,
  markConversationRead,
  sendGuestMessage,
  sendStaffMessage,
  updateConversationStatus,
} from "../services/chatService.js";

const router = Router();
const CHAT_STAFF_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST"];

function extractGuestSessionToken(req) {
  return (
    req.get("X-Guest-Session-Token") ||
    req.query.sessionToken ||
    req.body?.guestSessionToken ||
    ""
  );
}

// Guest Chat Routes
router.post("/guest/session", publicBookingRateLimiter, async (req, res, next) => {
  try {
    const data = await createOrResumeGuestConversation(req.body);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/guest/conversations/current", publicLookupRateLimiter, async (req, res, next) => {
  try {
    const token = extractGuestSessionToken(req);
    const data = await getGuestConversation(token);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post("/guest/messages", publicBookingRateLimiter, async (req, res, next) => {
  try {
    const token = extractGuestSessionToken(req);
    const result = await sendGuestMessage({
      guestSessionToken: token,
      content: req.body?.content,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/guest/read", publicLookupRateLimiter, async (req, res, next) => {
  try {
    const token = extractGuestSessionToken(req);
    const conv = await findConversationByGuestToken(token);
    const summary = await markConversationRead({
      conversationId: conv.id,
      readerType: "GUEST",
    });
    res.json({ conversation: summary });
  } catch (err) {
    next(err);
  }
});

// Staff Inbox Routes
router.get(
  "/staff/unread-count",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (_req, res, next) => {
    try {
      const result = await getStaffUnreadCount();
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/staff/conversations",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (req, res, next) => {
    try {
      const result = await listStaffConversations({
        status: req.query.status,
        search: req.query.search,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/staff/conversations/:id",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid conversation id" });
      }
      const detail = await getStaffConversationDetail(id);
      res.json(detail);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/staff/conversations/:id/messages",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid conversation id" });
      }
      const result = await sendStaffMessage({
        conversationId: id,
        staffUser: req.user,
        content: req.body?.content,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/staff/conversations/:id/read",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid conversation id" });
      }
      const summary = await markConversationRead({
        conversationId: id,
        readerType: "STAFF",
      });
      res.json({ conversation: summary });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/staff/conversations/:id/status",
  requireAuth,
  requireRole(...CHAT_STAFF_ROLES),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid conversation id" });
      }
      const summary = await updateConversationStatus({
        conversationId: id,
        rawBody: req.body,
        staffUser: req.user,
      });
      res.json({ conversation: summary });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
