import { Router } from "express";
import prisma from "../lib/prisma.js";
import { parsePagination, parseSort } from "../lib/queryHelpers.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createBooking,
  createBookingWithGuest,
  deleteBooking,
  getBookingAuditLogs,
  updateBooking,
} from "../services/bookingService.js";
import { CACHE_KEYS, getOrSetCache } from "../services/cacheService.js";

const router = Router();
const FRONT_DESK_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST"];
const OPS_ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPING"];

function getUtcDayBounds(date = new Date()) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(23, 59, 59, 999);
  return { start, end };
}

router.get("/after-date", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const dateStr = req.query.date;
    if (!dateStr) {
      return res.status(400).json({ error: "date query parameter is required" });
    }

    const fromDate = new Date(String(dateStr));
    const { end: todayEnd } = getUtcDayBounds();

    const data = await prisma.booking.findMany({
      where: {
        created_at: {
          gte: fromDate,
          lte: todayEnd,
        },
      },
      select: {
        id: true,
        created_at: true,
        totalPrice: true,
        cabinPrice: true,
        extrasPrice: true,
        isPaid: true,
        hasBreakFast: true,
        status: true,
        numNights: true,
        cabinID: true,
        Cabins: { select: { name: true } },
      },
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/stays-after-date", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const dateStr = req.query.date;
    if (!dateStr) {
      return res.status(400).json({ error: "date query parameter is required" });
    }

    const fromDate = new Date(String(dateStr));
    const { end: todayEnd } = getUtcDayBounds();

    const data = await prisma.booking.findMany({
      where: {
        startDate: {
          gte: fromDate,
          lte: todayEnd,
        },
      },
      include: {
        Guests: {
          select: { fullName: true },
        },
        Cabins: {
          select: { id: true, name: true },
        },
      },
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/today-activity", requireAuth, requireRole(...OPS_ROLES), async (_req, res, next) => {
  try {
    const { start: todayStart, end: todayEnd } = getUtcDayBounds();

    const data = await prisma.booking.findMany({
      where: {
        OR: [
          {
            status: "unconfirmed",
            startDate: { gte: todayStart, lte: todayEnd },
          },
          {
            status: "checked-in",
            endDate: { gte: todayStart, lte: todayEnd },
          },
        ],
      },
      orderBy: { created_at: "asc" },
      include: {
        Guests: {
          select: {
            fullName: true,
            nationality: true,
            countryFlag: true,
          },
        },
      },
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/booked-dates/:cabinId", async (req, res, next) => {
  try {
    const cabinID = Number(req.params.cabinId);
    if (!Number.isInteger(cabinID)) {
      return res.status(400).json({ error: "Invalid cabin id" });
    }

    const { start: todayStart } = getUtcDayBounds();

    const data = await prisma.booking.findMany({
      where: {
        cabinID,
        status: { not: "cancelled" },
        OR: [
          { startDate: { gte: todayStart } },
          { status: "checked-in" },
        ],
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
      },
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/dashboard-overview", requireAuth, requireRole(...OPS_ROLES), async (req, res, next) => {
  try {
    const { data, cacheStatus } = await getOrSetCache({
      key: CACHE_KEYS.DASHBOARD_OVERVIEW,
      ttlSeconds: 60,
      fetcher: async () => {
        const { start: todayStart, end: todayEnd } = getUtcDayBounds();

        const [cabins, activeStays, arrivingToday, unpaidBookings, specialRequests] =
          await Promise.all([
            prisma.cabin.findMany({
              orderBy: { name: "asc" },
              select: { id: true, name: true, maxCapacity: true, regularPrice: true, discount: true },
            }),
            prisma.booking.findMany({
              where: { status: "checked-in" },
              select: {
                id: true,
                cabinID: true,
                startDate: true,
                endDate: true,
                numGuests: true,
                hasBreakFast: true,
                isPaid: true,
                totalPrice: true,
                Guests: { select: { fullName: true, nationality: true, countryFlag: true } },
              },
            }),
            prisma.booking.findMany({
              where: {
                status: "unconfirmed",
                startDate: { gte: todayStart, lte: todayEnd },
              },
              select: {
                id: true,
                cabinID: true,
                numGuests: true,
                hasBreakFast: true,
                Guests: { select: { fullName: true } },
              },
            }),
            prisma.booking.findMany({
              where: { isPaid: false, status: { notIn: ["checked-out", "cancelled"] } },
              select: { id: true, totalPrice: true, status: true },
            }),
            prisma.booking.findMany({
              where: {
                status: { in: ["checked-in", "unconfirmed"] },
                observations: { not: "" },
              },
              orderBy: { startDate: "asc" },
              take: 6,
              select: {
                id: true,
                status: true,
                startDate: true,
                hasBreakFast: true,
                observations: true,
                Cabins: { select: { name: true } },
                Guests: { select: { fullName: true } },
              },
            }),
          ]);

        const stayByCabinId = new Map(activeStays.map((s) => [s.cabinID, s]));
        const arrivingByCabinId = new Map(arrivingToday.map((a) => [a.cabinID, a]));

        const cabinBoard = cabins.map((cabin) => {
          const stay = stayByCabinId.get(cabin.id);
          const arriving = arrivingByCabinId.get(cabin.id);
          let state = "available";
          let guestName = null;

          if (stay) {
            state = "occupied";
            guestName = stay.Guests?.fullName ?? null;
          } else if (arriving) {
            state = "arriving";
            guestName = arriving.Guests?.fullName ?? null;
          }

          return {
            ...cabin,
            state,
            guestName,
            bookingId: stay?.id ?? arriving?.id ?? null,
          };
        });

        const unpaidAmount = unpaidBookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);
        const breakfastGuestsToday = activeStays
          .filter((s) => s.hasBreakFast)
          .reduce((sum, s) => sum + (s.numGuests ?? 1), 0);

        return {
          cabinBoard,
          occupiedCount: activeStays.length,
          availableCount: cabins.length - activeStays.length,
          arrivingTodayCount: arrivingToday.length,
          unpaidCount: unpaidBookings.length,
          unpaidAmount,
          breakfastGuestsToday,
          specialRequests: specialRequests.filter((r) => r.observations?.trim()),
        };
      },
    });

    res.setHeader("X-Cache", cacheStatus);
    if (req.user.role === "HOUSEKEEPING") {
      return res.json({
        ...data,
        unpaidCount: 0,
        unpaidAmount: 0,
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/summary", requireAuth, requireRole(...FRONT_DESK_ROLES), async (_req, res, next) => {
  try {
    const { data, cacheStatus } = await getOrSetCache({
      key: CACHE_KEYS.BOOKING_SUMMARY,
      ttlSeconds: 60,
      fetcher: async () => {
        const [grouped, unpaidAgg, totalAgg] = await Promise.all([
          prisma.booking.groupBy({
            by: ["status"],
            _count: { _all: true },
          }),
          prisma.booking.aggregate({
            where: { isPaid: false, status: { not: "cancelled" } },
            _count: { _all: true },
            _sum: { totalPrice: true },
          }),
          prisma.booking.aggregate({
            where: { status: { not: "cancelled" } },
            _count: { _all: true },
            _sum: { totalPrice: true },
          }),
        ]);

        const statusCounts = Object.fromEntries(
          grouped.map((g) => [g.status, g._count._all]),
        );

        return {
          totalCount: totalAgg._count._all ?? 0,
          totalRevenue: totalAgg._sum.totalPrice ?? 0,
          unconfirmedCount: statusCounts.unconfirmed ?? 0,
          checkedInCount: statusCounts["checked-in"] ?? 0,
          checkedOutCount: statusCounts["checked-out"] ?? 0,
          cancelledCount: statusCounts.cancelled ?? 0,
          unpaidCount: unpaidAgg._count._all ?? 0,
          unpaidAmount: unpaidAgg._sum.totalPrice ?? 0,
        };
      },
    });

    res.setHeader("X-Cache", cacheStatus);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const where = {};
    const { filterField, filterValue, search, paid } = req.query;
    if (filterField && filterValue && ["status", "cabinID", "guestID"].includes(filterField)) {
      where[filterField] = filterField === "status"
        ? String(filterValue)
        : Number(filterValue);
    }

    if (paid === "paid") where.isPaid = true;
    if (paid === "unpaid") where.isPaid = false;

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      where.OR = [
        { Guests: { fullName: { contains: trimmedSearch } } },
        { Guests: { email: { contains: trimmedSearch } } },
        { Cabins: { name: { contains: trimmedSearch } } },
      ];
    }

    const orderBy = parseSort(
      req.query,
      ["startDate", "endDate", "totalPrice", "created_at", "id"],
      "startDate",
      "desc",
    );
    const pagination = parsePagination(req.query);

    const [data, count] = await Promise.all([
      prisma.booking.findMany({
        where,
        orderBy,
        ...(pagination ?? {}),
        select: {
          id: true,
          bookingCode: true,
          created_at: true,
          startDate: true,
          endDate: true,
          numNights: true,
          numGuests: true,
          cabinPrice: true,
          extrasPrice: true,
          taxAmount: true,
          depositAmount: true,
          paidAmount: true,
          source: true,
          status: true,
          isPaid: true,
          hasBreakFast: true,
          observations: true,
          totalPrice: true,
          Cabins: { select: { name: true } },
          Guests: { select: { fullName: true, email: true } },
        },
      }),
      prisma.booking.count({ where }),
    ]);

    res.json({ data, count });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/audit-logs", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid booking id" });
    }

    const logs = await getBookingAuditLogs(id);
    res.json({ data: logs });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid booking id" });
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        Cabins: true,
        Guests: true,
        payments: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    res.json(booking);
  } catch (err) {
    next(err);
  }
});

router.post("/", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const result = await createBooking({
      rawBody: req.body,
      actorUserId: req.user.id,
      idempotencyKey: req.get("Idempotency-Key"),
      method: req.method,
      path: req.originalUrl.split("?")[0],
    });
    if (result.replayed) {
      res.setHeader("X-Idempotent-Replay", "true");
    }
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post("/with-guest", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const result = await createBookingWithGuest({
      rawBody: req.body,
      actorUserId: req.user.id,
      idempotencyKey: req.get("Idempotency-Key"),
      method: req.method,
      path: req.originalUrl.split("?")[0],
    });
    if (result.replayed) {
      res.setHeader("X-Idempotent-Replay", "true");
    }
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireAuth, requireRole(...FRONT_DESK_ROLES), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid booking id" });
    }

    const updated = await updateBooking({
      bookingId: id,
      rawBody: req.body,
      actorUserId: req.user.id,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, requireRole("ADMIN", "MANAGER"), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid booking id" });
    }

    const result = await deleteBooking({
      bookingId: id,
      actorUserId: req.user.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
