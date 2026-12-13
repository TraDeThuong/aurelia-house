import { z } from "zod";

export const guestChatSessionSchema = z.object({
  guestSessionToken: z.string().trim().min(16).max(64).optional(),
  guestName: z.string().trim().min(2).max(120).optional(),
  guestEmail: z.string().trim().email().max(160).optional(),
  bookingCode: z.string().trim().min(4).max(32).optional(),
  lookupToken: z.string().trim().min(12).max(128).optional(),
});

export const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message cannot exceed 2000 characters"),
});

export const updateConversationStatusSchema = z.object({
  status: z.enum(["OPEN", "RESOLVED"]),
});
