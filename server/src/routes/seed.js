import { Router } from "express";
import prisma from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { resetAndSeedAll, resetAndSeedBookings } from "../../prisma/seedData.js";
import { invalidateBookingCaches } from "../services/cacheService.js";

const router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.post("/all", async (_req, res, next) => {
  try {
    const result = await resetAndSeedAll(prisma, { includeUserAndSettings: false });
    await invalidateBookingCaches();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/bookings", async (_req, res, next) => {
  try {
    const bookings = await resetAndSeedBookings(prisma);
    await invalidateBookingCaches();
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

export default router;
