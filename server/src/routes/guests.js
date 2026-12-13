import { Router } from "express";
import prisma from "../lib/prisma.js";
import { parsePagination, parseSort } from "../lib/queryHelpers.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createGuestSchema,
  updateGuestSchema,
} from "../validators/guestSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();

const GUEST_STAFF_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST"];

const GUEST_SORT_FIELD_MAP = {
  startDate: "created_at",
  created_at: "created_at",
  fullName: "fullName",
  email: "email",
};

router.use(requireAuth, requireRole(...GUEST_STAFF_ROLES));

router.get("/summary", async (_req, res, next) => {
  try {
    const [totalGuests, nationalities, inHouseGrouped, bookingCounts] = await Promise.all([
      prisma.guest.count(),
      prisma.guest.findMany({
        distinct: ["nationality"],
        select: { nationality: true },
      }),
      prisma.booking.findMany({
        where: { status: "checked-in" },
        distinct: ["guestID"],
        select: { guestID: true },
      }),
      prisma.booking.groupBy({
        by: ["guestID"],
        _count: { _all: true },
      }),
    ]);

    const repeatGuests = bookingCounts.filter((b) => b._count._all >= 2).length;

    res.json({
      totalGuests,
      totalCountries: nationalities.filter((n) => n.nationality).length,
      inHouseGuests: inHouseGrouped.length,
      repeatGuests,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/by-email", async (req, res, next) => {
  try {
    const email = String(req.query.email || "").trim();
    if (!email) {
      return res.status(400).json({ error: "Email query parameter is required" });
    }

    const guest = await prisma.guest.findFirst({ where: { email } });
    if (!guest) {
      return res.status(404).json({ error: "Guest not found" });
    }
    res.json(guest);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid guest id" });
    }

    const guest = await prisma.guest.findUnique({
      where: { id },
      include: {
        bookings: {
          orderBy: { startDate: "desc" },
          include: {
            Cabins: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!guest) {
      return res.status(404).json({ error: "Guest not found" });
    }

    res.json(guest);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const where = {};
    const { filterField, filterValue, search, stayFilter } = req.query;
    if (filterField && filterValue && ["nationality", "email", "fullName"].includes(filterField)) {
      where[filterField] = String(filterValue);
    }

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      where.OR = [
        { fullName: { contains: trimmedSearch } },
        { email: { contains: trimmedSearch } },
        { nationalID: { contains: trimmedSearch } },
        { nationality: { contains: trimmedSearch } },
      ];
    }

    if (stayFilter === "in-house") {
      where.bookings = { some: { status: "checked-in" } };
    } else if (stayFilter === "upcoming") {
      where.bookings = { some: { status: "unconfirmed" } };
    }

    const mappedSortField = GUEST_SORT_FIELD_MAP[req.query.sortBy] || "created_at";
    const orderBy = parseSort(
      { sortBy: mappedSortField, direction: req.query.direction },
      ["created_at", "fullName", "email", "id"],
      "created_at",
      "desc",
    );
    const pagination = parsePagination(req.query);

    const [guests, count] = await Promise.all([
      prisma.guest.findMany({
        where,
        orderBy,
        ...(pagination ?? {}),
        select: {
          id: true,
          created_at: true,
          fullName: true,
          email: true,
          nationalID: true,
          nationality: true,
          countryFlag: true,
          bookings: {
            select: {
              id: true,
              status: true,
              totalPrice: true,
              startDate: true,
            },
            orderBy: { startDate: "desc" },
          },
        },
      }),
      prisma.guest.count({ where }),
    ]);

    const data = guests.map(({ bookings = [], ...guest }) => {
      const totalBookings = bookings.length;
      const totalSpent = bookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);
      const lastStayDate = bookings[0]?.startDate ?? null;
      let stayStatus = "none";
      if (bookings.some((b) => b.status === "checked-in")) stayStatus = "in-house";
      else if (bookings.some((b) => b.status === "unconfirmed")) stayStatus = "upcoming";
      else if (bookings.length > 0) stayStatus = "past";

      return {
        ...guest,
        totalBookings,
        totalSpent,
        lastStayDate,
        stayStatus,
      };
    });

    res.json({ data, count });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = parseWithSchema(createGuestSchema, req.body);

    const guest = await prisma.guest.create({
      data: {
        fullName: parsed.fullName,
        email: parsed.email.toLowerCase(),
        nationalID: parsed.nationalID,
        nationality: parsed.nationality,
        countryFlag: parsed.countryFlag,
        ...(parsed.created_at ? { created_at: parsed.created_at } : {}),
      },
    });
    res.status(201).json(guest);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid guest id" });
    }

    const existing = await prisma.guest.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Guest not found" });
    }

    const parsed = parseWithSchema(updateGuestSchema, req.body);
    const updated = await prisma.guest.update({
      where: { id },
      data: {
        ...parsed,
        ...(parsed.email ? { email: parsed.email.toLowerCase() } : {}),
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
