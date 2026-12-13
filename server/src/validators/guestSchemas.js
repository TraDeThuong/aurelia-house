import { z } from "zod";

export const createGuestSchema = z.object({
  fullName: z.string().trim().min(2, "Guest name must be at least 2 characters").max(120),
  email: z.string().trim().email("Invalid guest email").max(160),
  nationalID: z.string().trim().min(3, "National ID is required").max(64),
  nationality: z.string().trim().min(2, "Nationality is required").max(80),
  countryFlag: z.string().trim().max(500).optional().default(""),
  created_at: z
    .union([z.string(), z.date()])
    .transform((val, ctx) => {
      const parsed = val instanceof Date ? val : new Date(val);
      if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid created_at date",
        });
        return z.NEVER;
      }
      return parsed;
    })
    .optional(),
});

export const updateGuestSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(160).optional(),
    nationalID: z.string().trim().min(3).max(64).optional(),
    nationality: z.string().trim().min(2).max(80).optional(),
    countryFlag: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });
