import { z } from "zod";

export const createCabinSchema = z
  .object({
    name: z.string().trim().min(1, "Cabin name is required").max(100),
    maxCapacity: z.coerce
      .number()
      .int("Capacity must be an integer")
      .min(1, "Capacity should be at least 1")
      .max(50, "Capacity cannot exceed 50"),
    regularPrice: z.coerce
      .number()
      .int("Regular price must be an integer")
      .positive("Regular price must be greater than 0"),
    discount: z.coerce
      .number()
      .int("Discount must be an integer")
      .min(0, "Discount cannot be negative")
      .default(0),
    description: z.string().max(2000).optional().default(""),
    image: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.discount < data.regularPrice, {
    message: "Discount must be less than regular price",
    path: ["discount"],
  });

export const updateCabinSchema = z.object({
  name: z.string().trim().min(1, "Cabin name is required").max(100).optional(),
  maxCapacity: z.coerce
    .number()
    .int("Capacity must be an integer")
    .min(1, "Capacity should be at least 1")
    .max(50, "Capacity cannot exceed 50")
    .optional(),
  regularPrice: z.coerce
    .number()
    .int("Regular price must be an integer")
    .positive("Regular price must be greater than 0")
    .optional(),
  discount: z.coerce
    .number()
    .int("Discount must be an integer")
    .min(0, "Discount cannot be negative")
    .optional(),
  description: z.string().max(2000).optional(),
  image: z.string().trim().max(500).optional(),
});
