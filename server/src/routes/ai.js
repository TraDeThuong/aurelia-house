import { Router } from "express";
import { notFound } from "../lib/errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  generateChatReplySuggestion,
  runOperationsCopilot,
} from "../services/aiConciergeService.js";
import { chatDraftSchema, copilotQuerySchema } from "../validators/aiSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();
const AI_STAFF_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST"];

router.use(requireAuth, requireRole(...AI_STAFF_ROLES));

router.post("/copilot/query", async (req, res, next) => {
  try {
    const { prompt } = parseWithSchema(copilotQuerySchema, req.body);
    const result = await runOperationsCopilot({ prompt, user: req.user });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/chat/draft", async (req, res, next) => {
  try {
    const { conversationId } = parseWithSchema(chatDraftSchema, req.body);
    const result = await generateChatReplySuggestion({
      conversationId,
      mode: "DRAFT",
    });
    if (!result) {
      throw notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
