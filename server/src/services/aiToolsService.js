import prisma from "../lib/prisma.js";
import { retrieveRelevantKnowledge } from "./ragService.js";

export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "search_available_cabins",
      description:
        "Search MySQL for cabins that have no overlapping non-cancelled bookings in a date window and fit the guest count.",
      parameters: {
        type: "object",
        properties: {
          startDate: {
            type: "string",
            description: "ISO date string (YYYY-MM-DD) for check-in",
          },
          endDate: {
            type: "string",
            description: "ISO date string (YYYY-MM-DD) for check-out",
          },
          numGuests: {
            type: "integer",
            description: "Minimum guest capacity required",
          },
        },
        required: ["startDate", "endDate"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_revenue_and_unpaid_summary",
      description:
        "Aggregate resort revenue over the last N days and list active unpaid bookings from MySQL.",
      parameters: {
        type: "object",
        properties: {
          days: {
            type: "integer",
            description: "Lookback window in days (default 7)",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_today_operations_overview",
      description:
        "Get today's scheduled check-ins, check-outs, occupied cabins, and special guest observations.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_resort_policies_rag",
      description:
        "Retrieve relevant resort policies, check-in/out times, breakfast pricing, tax/deposit rules, and location details.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Topic or question to search in the resort handbook",
          },
        },
        required: ["query"],
      },
    },
  },
];

function getUtcDayBounds(date = new Date()) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(23, 59, 59, 999);
  return { start, end };
}

export async function searchAvailableCabins({ startDate, endDate, numGuests = 1 }) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const safeGuests = Math.max(1, Number(numGuests) || 1);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { error: "Invalid date range", availableCabins: [] };
  }

  const [cabins, conflicting] = await Promise.all([
    prisma.cabin.findMany({
      where: { maxCapacity: { gte: safeGuests } },
      orderBy: [{ maxCapacity: "asc" }, { regularPrice: "asc" }],
    }),
    prisma.booking.findMany({
      where: {
        status: { not: "cancelled" },
        startDate: { lt: end },
        endDate: { gt: start },
      },
      select: { cabinID: true },
      distinct: ["cabinID"],
    }),
  ]);

  const busyIds = new Set(conflicting.map((b) => b.cabinID));
  const nights = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));

  const availableCabins = cabins
    .filter((c) => !busyIds.has(c.id))
    .map((c) => {
      const nightlyRate = Math.max(0, c.regularPrice - c.discount);
      return {
        id: c.id,
        name: c.name,
        maxCapacity: c.maxCapacity,
        regularPrice: c.regularPrice,
        discount: c.discount,
        nightlyRate,
        estimatedStaySubtotal: nightlyRate * nights,
      };
    });

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    nights,
    numGuests: safeGuests,
    availableCount: availableCabins.length,
    availableCabins,
  };
}

export async function getRevenueAndUnpaidSummary({ days = 7 } = {}) {
  const safeDays = Math.min(365, Math.max(1, Number(days) || 7));
  const since = new Date(Date.now() - safeDays * 86400000);
  since.setUTCHours(0, 0, 0, 0);

  const [recentBookings, unpaidBookings] = await Promise.all([
    prisma.booking.findMany({
      where: {
        created_at: { gte: since },
        status: { not: "cancelled" },
      },
      select: {
        id: true,
        totalPrice: true,
        paidAmount: true,
        isPaid: true,
        status: true,
      },
    }),
    prisma.booking.findMany({
      where: {
        isPaid: false,
        status: { notIn: ["cancelled", "checked-out"] },
      },
      orderBy: { startDate: "asc" },
      take: 12,
      select: {
        id: true,
        bookingCode: true,
        startDate: true,
        endDate: true,
        totalPrice: true,
        status: true,
        Cabins: { select: { name: true } },
        Guests: { select: { fullName: true } },
      },
    }),
  ]);

  const totalRevenue = recentBookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);
  const paidRevenue = recentBookings
    .filter((b) => b.isPaid)
    .reduce((sum, b) => sum + (b.paidAmount > 0 ? b.paidAmount : b.totalPrice ?? 0), 0);
  const unpaidAmount = unpaidBookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);

  return {
    days: safeDays,
    recentBookingsCount: recentBookings.length,
    totalRevenue,
    paidRevenue,
    unpaidCount: unpaidBookings.length,
    unpaidAmount,
    unpaidBookings: unpaidBookings.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      cabinName: b.Cabins?.name ?? "-",
      guestName: b.Guests?.fullName ?? "Guest",
      startDate: b.startDate.toISOString().slice(0, 10),
      status: b.status,
      totalPrice: b.totalPrice,
    })),
  };
}

export async function getTodayOperationsOverview() {
  const { start: todayStart, end: todayEnd } = getUtcDayBounds();

  const [arrivals, departures, occupiedStays, specialNotes] = await Promise.all([
    prisma.booking.findMany({
      where: {
        status: "unconfirmed",
        startDate: { gte: todayStart, lte: todayEnd },
      },
      include: {
        Cabins: { select: { name: true } },
        Guests: { select: { fullName: true } },
      },
    }),
    prisma.booking.findMany({
      where: {
        status: "checked-in",
        endDate: { gte: todayStart, lte: todayEnd },
      },
      include: {
        Cabins: { select: { name: true } },
        Guests: { select: { fullName: true } },
      },
    }),
    prisma.booking.count({ where: { status: "checked-in" } }),
    prisma.booking.findMany({
      where: {
        status: { in: ["unconfirmed", "checked-in"] },
        observations: { not: "" },
      },
      orderBy: { startDate: "asc" },
      take: 6,
      include: {
        Cabins: { select: { name: true } },
        Guests: { select: { fullName: true } },
      },
    }),
  ]);

  return {
    occupiedCabinsCount: occupiedStays,
    arrivalsToday: arrivals.map((a) => ({
      id: a.id,
      bookingCode: a.bookingCode,
      cabinName: a.Cabins?.name ?? "-",
      guestName: a.Guests?.fullName ?? "Guest",
      isPaid: a.isPaid,
    })),
    departuresToday: departures.map((d) => ({
      id: d.id,
      bookingCode: d.bookingCode,
      cabinName: d.Cabins?.name ?? "-",
      guestName: d.Guests?.fullName ?? "Guest",
    })),
    specialNotes: specialNotes
      .filter((s) => s.observations?.trim())
      .map((s) => ({
        id: s.id,
        cabinName: s.Cabins?.name ?? "-",
        guestName: s.Guests?.fullName ?? "Guest",
        observations: s.observations,
      })),
  };
}

export async function getResortPoliciesRag({ query }) {
  const chunks = await retrieveRelevantKnowledge(query, 3);
  return {
    chunks: chunks.map((c) => ({
      id: c.id,
      title: c.title,
      content: c.content,
    })),
  };
}

export async function executeAiTool(name, args = {}) {
  switch (name) {
    case "search_available_cabins":
      return searchAvailableCabins(args);
    case "get_revenue_and_unpaid_summary":
      return getRevenueAndUnpaidSummary(args);
    case "get_today_operations_overview":
      return getTodayOperationsOverview();
    case "get_resort_policies_rag":
      return getResortPoliciesRag(args);
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
