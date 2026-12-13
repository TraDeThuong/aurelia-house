import { Router } from "express";
import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { createUploadMiddleware } from "../middleware/upload.js";
import {
  CACHE_KEYS,
  getOrSetCache,
  invalidateBookingCaches,
} from "../services/cacheService.js";
import {
  createCabinSchema,
  updateCabinSchema,
} from "../validators/cabinSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();
const uploadCabinImage = createUploadMiddleware("cabins");

function stripInternalCabinMetrics(cabin) {
  return {
    id: cabin.id,
    created_at: cabin.created_at,
    name: cabin.name,
    maxCapacity: cabin.maxCapacity,
    regularPrice: cabin.regularPrice,
    discount: cabin.discount,
    image: cabin.image,
    description: cabin.description,
  };
}

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const { data, cacheStatus } = await getOrSetCache({
      key: CACHE_KEYS.CABINS_LIST,
      ttlSeconds: 60,
      fetcher: async () => {
        const [cabins, bookingAggs, activeStays, upcomingCounts] = await Promise.all([
          prisma.cabin.findMany({ orderBy: { id: "asc" } }),
          prisma.booking.groupBy({
            by: ["cabinID"],
            where: { status: { not: "cancelled" } },
            _count: { _all: true },
            _sum: { totalPrice: true },
          }),
          prisma.booking.findMany({
            where: { status: "checked-in" },
            select: {
              cabinID: true,
              Guests: { select: { fullName: true } },
            },
          }),
          prisma.booking.groupBy({
            by: ["cabinID"],
            where: { status: "unconfirmed" },
            _count: { _all: true },
          }),
        ]);

        const aggByCabin = new Map(bookingAggs.map((b) => [b.cabinID, b]));
        const activeByCabin = new Map(activeStays.map((s) => [s.cabinID, s]));
        const upcomingByCabin = new Map(upcomingCounts.map((u) => [u.cabinID, u._count._all]));

        return cabins.map((cabin) => {
          const agg = aggByCabin.get(cabin.id);
          const active = activeByCabin.get(cabin.id);
          return {
            ...cabin,
            isOccupiedNow: Boolean(active),
            currentGuestName: active?.Guests?.fullName ?? null,
            bookingsCount: agg?._count?._all ?? 0,
            totalRevenue: agg?._sum?.totalPrice ?? 0,
            upcomingCount: upcomingByCabin.get(cabin.id) ?? 0,
          };
        });
      },
    });

    res.setHeader("X-Cache", cacheStatus);
    if (!req.user) {
      return res.json(data.map(stripInternalCabinMetrics));
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid cabin id" });
    }

    const cabin = await prisma.cabin.findUnique({ where: { id } });
    if (!cabin) {
      return res.status(404).json({ error: "Cabin not found" });
    }
    res.json(req.user ? cabin : stripInternalCabinMetrics(cabin));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requireAuth,
  requireRole("ADMIN", "MANAGER"),
  uploadCabinImage.single("image"),
  async (req, res, next) => {
    try {
      const parsed = parseWithSchema(createCabinSchema, req.body);
      const imagePath = req.file
        ? `/uploads/cabins/${req.file.filename}`
        : parsed.image;

      if (!imagePath) {
        throw badRequest("Cabin image is required", "VALIDATION_ERROR");
      }

      const cabin = await prisma.cabin.create({
        data: {
          name: parsed.name,
          maxCapacity: parsed.maxCapacity,
          regularPrice: parsed.regularPrice,
          discount: parsed.discount,
          description: parsed.description,
          image: imagePath,
        },
      });
      await invalidateBookingCaches();
      res.status(201).json(cabin);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("ADMIN", "MANAGER"),
  uploadCabinImage.single("image"),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid cabin id" });
      }

      const existing = await prisma.cabin.findUnique({ where: { id } });
      if (!existing) {
        throw notFound("Cabin not found");
      }

      const parsed = parseWithSchema(updateCabinSchema, req.body);
      const effectiveRegularPrice = parsed.regularPrice ?? existing.regularPrice;
      const effectiveDiscount = parsed.discount ?? existing.discount;

      if (effectiveDiscount >= effectiveRegularPrice) {
        throw badRequest(
          "Discount must be less than regular price",
          "VALIDATION_ERROR",
        );
      }

      const updateData = { ...parsed };
      if (req.file) {
        updateData.image = `/uploads/cabins/${req.file.filename}`;
      } else if (updateData.image === undefined || updateData.image === "") {
        delete updateData.image;
      }

      const cabin = await prisma.cabin.update({
        where: { id },
        data: updateData,
      });
      await invalidateBookingCaches();
      res.json(cabin);
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid cabin id" });
      }

      const existing = await prisma.cabin.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ error: "Cabin not found" });
      }

      await prisma.cabin.delete({ where: { id } });
      await invalidateBookingCaches();
      res.json({ deleted: true, id });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
