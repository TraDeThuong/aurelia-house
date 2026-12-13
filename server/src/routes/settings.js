import { Router } from "express";
import prisma from "../lib/prisma.js";
import { badRequest } from "../lib/errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { updateSettingSchema } from "../validators/settingSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    let settings = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (!settings) {
      settings = await prisma.setting.create({
        data: {
          minBookingLength: 1,
          maxBookingLeng: 30,
          maxGuestPerBooking: 10,
          breakfastPrice: 150000,
          checkInTime: "14:00",
          checkOutTime: "11:00",
          taxRate: 8,
          depositRate: 30,
          resortName: "The Wild Oasis Đà Lạt",
          contactEmail: "concierge@thewildoasis.vn",
          contactPhone: "+84 263 388 9999",
          resortAddress: "Hồ Tuyền Lâm, Phường 4, TP. Đà Lạt, Lâm Đồng",
        },
      });
    }
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

router.patch("/", requireAuth, requireRole("ADMIN", "MANAGER"), async (req, res, next) => {
  try {
    const existing = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (!existing) {
      return res.status(404).json({ error: "Settings not found" });
    }

    const parsed = parseWithSchema(updateSettingSchema, req.body);

    const effectiveMinLength = parsed.minBookingLength ?? existing.minBookingLength;
    const effectiveMaxLength = parsed.maxBookingLeng ?? existing.maxBookingLeng;
    if (effectiveMinLength > effectiveMaxLength) {
      throw badRequest(
        "Minimum booking length cannot exceed maximum booking length",
        "VALIDATION_ERROR",
      );
    }

    const updated = await prisma.setting.update({
      where: { id: existing.id },
      data: parsed,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
