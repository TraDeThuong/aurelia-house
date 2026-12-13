import { z } from "zod";
import { ROLES } from "../lib/roles.js";

export const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address").max(160),
  password: z.string().min(1, "Password is required").max(128),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Please provide a valid email address").max(160),
  password: z
    .string()
    .min(8, "Password needs a minimum of 8 characters")
    .max(128),
  role: z.enum(ROLES).optional().default("RECEPTIONIST"),
  jobTitle: z.string().trim().min(2).max(80).optional().default("Front Desk Receptionist"),
  department: z.string().trim().min(2).max(80).optional().default("Reception"),
});

export const updateMeSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(120)
      .optional(),
    password: z
      .string()
      .min(8, "Password needs a minimum of 8 characters")
      .max(128)
      .optional(),
  })
  .strict();
