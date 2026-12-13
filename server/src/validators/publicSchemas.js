import { z } from "zod";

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

export const publicAvailabilityQuerySchema = z
  .object({
    startDate: dateInputSchema.optional(),
    endDate: dateInputSchema.optional(),
    numGuests: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine(
    (data) =>
      (!data.startDate && !data.endDate) ||
      (Boolean(data.startDate) && Boolean(data.endDate) && data.endDate > data.startDate),
    {
      message: "Both startDate and endDate must be provided with endDate after startDate",
      path: ["endDate"],
    },
  );

export const publicQuoteQuerySchema = z.object({
  cabinID: z.coerce.number().int().positive(),
  startDate: dateInputSchema,
  endDate: dateInputSchema,
  numGuests: z.coerce.number().int().min(1).max(50),
  hasBreakFast: optionalBooleanLike.optional().default(false),
});

export const publicCreateBookingSchema = z.object({
  cabinID: z.coerce.number().int().positive("Please select a cabin"),
  startDate: dateInputSchema,
  endDate: dateInputSchema,
  numGuests: z.coerce.number().int().min(1, "At least 1 guest is required"),
  hasBreakFast: optionalBooleanLike.optional().default(false),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Please provide a valid email address").max(160),
  nationalID: z.string().trim().min(3, "National ID / Passport is required").max(64),
  nationality: z.string().trim().min(2, "Country is required").max(80),
  observations: z.string().max(2000).optional().default(""),
  paymentType: z.enum(["DEPOSIT", "FULL"]).optional().default("DEPOSIT"),
});

export const publicLookupQuerySchema = z
  .object({
    bookingCode: z.string().trim().min(4, "Booking code is required").max(32),
    email: z.string().trim().email("Invalid email").max(160).optional(),
    token: z.string().trim().min(12).max(128).optional(),
  })
  .refine((data) => Boolean(data.email || data.token), {
    message: "Either email or reservation token is required",
    path: ["email"],
  });

export const publicPaymentIntentSchema = z
  .object({
    email: z.string().trim().email().max(160).optional(),
    token: z.string().trim().min(12).max(128).optional(),
    paymentType: z.enum(["DEPOSIT", "FULL"]).optional().default("DEPOSIT"),
  })
  .refine((data) => Boolean(data.email || data.token), {
    message: "Either email or reservation token is required",
    path: ["email"],
  });

export const publicSandboxPaySchema = z
  .object({
    email: z.string().trim().email().max(160).optional(),
    token: z.string().trim().min(12).max(128).optional(),
    orderCode: z.string().trim().min(3).max(64).optional(),
  })
  .refine((data) => Boolean(data.email || data.token), {
    message: "Either email or reservation token is required",
    path: ["email"],
  });

export const paymentWebhookSchema = z.object({
  eventId: z.string().trim().min(3, "eventId is required").max(128),
  orderCode: z.string().trim().min(3, "orderCode is required").max(64),
  amount: z.coerce.number().positive("amount must be positive"),
  status: z.enum(["PAID", "FAILED"]),
  provider: z.string().trim().min(2).max(32).optional().default("VIETQR_SANDBOX"),
  paidAt: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});
