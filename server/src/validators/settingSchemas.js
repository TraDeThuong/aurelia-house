import { z } from "zod";

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const updateSettingSchema = z
  .object({
    minBookingLength: z.coerce
      .number()
      .int("Minimum booking length must be an integer")
      .min(1, "Minimum booking length must be at least 1")
      .max(365, "Minimum booking length cannot exceed 365")
      .optional(),
    maxBookingLeng: z.coerce
      .number()
      .int("Maximum booking length must be an integer")
      .min(1, "Maximum booking length must be at least 1")
      .max(365, "Maximum booking length cannot exceed 365")
      .optional(),
    maxGuestPerBooking: z.coerce
      .number()
      .int("Maximum guests per booking must be an integer")
      .min(1, "Maximum guests must be at least 1")
      .max(50, "Maximum guests cannot exceed 50")
      .optional(),
    breakfastPrice: z.coerce
      .number()
      .min(0, "Breakfast price cannot be negative")
      .max(100000000)
      .optional(),
    taxRate: z.coerce
      .number()
      .min(0, "Tax rate cannot be negative")
      .max(100, "Tax rate cannot exceed 100%")
      .optional(),
    depositRate: z.coerce
      .number()
      .min(0, "Deposit rate cannot be negative")
      .max(100, "Deposit rate cannot exceed 100%")
      .optional(),
    checkInTime: z
      .string()
      .trim()
      .regex(hhmmRegex, "Check-in time must be in HH:MM format")
      .optional(),
    checkOutTime: z
      .string()
      .trim()
      .regex(hhmmRegex, "Check-out time must be in HH:MM format")
      .optional(),
    resortName: z.string().trim().min(2).max(160).optional(),
    contactEmail: z.string().trim().email("Invalid contact email").max(160).optional(),
    contactPhone: z.string().trim().min(5).max(40).optional(),
    resortAddress: z.string().trim().min(3).max(300).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one setting field must be provided",
  });
