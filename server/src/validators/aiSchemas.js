import { z } from "zod";

export const copilotQuerySchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(2, "Please enter a question for the AI Copilot")
    .max(1000, "Question cannot exceed 1000 characters"),
});

export const chatDraftSchema = z.object({
  conversationId: z.coerce.number().int().positive("Invalid conversation id"),
});
