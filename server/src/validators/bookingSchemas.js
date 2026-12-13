import { z } from "zod";
import { parseWithSchema } from "./validate.js";

export { parseWithSchema };

export const BOOKING_STATUSES = [
  "unconfirmed",
  "checked-in",
  "checked-out",
  "cancelled",
];

const dateInputSchema = z.union([z.string(), z.date()]).transform((val, ctx) => {
  const parsed = val instanceof Date ? new Date(val.getTime()) : new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Invalid date value",
    });
    return z.NEVER;
  }
  return parsed;
});

const optionalBooleanLike = z
  .union([z.boolean(), z.literal("true"), z.literal("false")])
  .transform((val) => (typeof val === "string" ? val === "true" : val));

export const createBookingSchema = z.object({
  cabinID: z.coerce.number().int().positive(),
  guestID: z.coerce.number().int().positive(),
  startDate: dateInputSchema,
  endDate: dateInputSchema,
  numGuests: z.coerce.number().int().min(1),
  status: z.enum(["unconfirmed", "checked-in", "checked-out"]).default("unconfirmed"),
  hasBreakFast: optionalBooleanLike.optional().default(false),
  isPaid: optionalBooleanLike.optional().default(false),
  observations: z.string().max(2000).optional().default(""),
  // Accepted for legacy payload compatibility; server always recalculates.
  cabinPrice: z.coerce.number().nonnegative().optional(),
  extrasPrice: z.coerce.number().nonnegative().optional(),
  totalPrice: z.coerce.number().nonnegative().optional(),
  numNights: z.coerce.number().int().positive().optional(),
});

export const createBookingWithGuestSchema = z.object({
  fullName: z.string().trim().min(2, "Guest name must be at least 2 characters").max(120),
  email: z.string().trim().email("Invalid guest email").max(160),
  nationality: z.string().trim().min(2, "Country is required").max(80),
  nationalID: z.string().trim().max(64).optional().default(""),
  cabinID: z.coerce.number().int().positive("Cabin is required"),
  startDate: dateInputSchema,
  endDate: dateInputSchema,
  numGuests: z.coerce.number().int().min(1, "At least 1 guest is required"),
  status: z.enum(["unconfirmed", "checked-in", "checked-out"]).default("unconfirmed"),
  hasBreakFast: optionalBooleanLike.optional().default(false),
  isPaid: optionalBooleanLike.optional().default(false),
  observations: z.string().max(2000).optional().default(""),
});

export const updateBookingSchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  isPaid: optionalBooleanLike.optional(),
  hasBreakFast: optionalBooleanLike.optional(),
  numGuests: z.coerce.number().int().min(1).optional(),
  observations: z.string().max(2000).optional(),
  startDate: dateInputSchema.optional(),
  endDate: dateInputSchema.optional(),
  // Accepted for backwards-compatibility with legacy frontend callers, but
  // ignored in favor of server-side recalculation.
  extrasPrice: z.coerce.number().nonnegative().optional(),
  totalPrice: z.coerce.number().nonnegative().optional(),
  cabinPrice: z.coerce.number().nonnegative().optional(),
  numNights: z.coerce.number().int().positive().optional(),
});
