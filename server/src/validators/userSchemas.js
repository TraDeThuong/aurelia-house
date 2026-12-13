import { z } from "zod";
import { ROLES } from "../lib/roles.js";

export const updateUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(120)
      .optional(),
    role: z.enum(ROLES).optional(),
    jobTitle: z.string().trim().min(2, "Job title is required").max(80).optional(),
    department: z.string().trim().min(2, "Department is required").max(80).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });
