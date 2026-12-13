import crypto from "node:crypto";
import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import {
  createBookingSchema,
  createBookingWithGuestSchema,
  parseWithSchema,
  updateBookingSchema,
} from "../validators/bookingSchemas.js";
import {
  resolveAuditAction,
  validateBookingTransition,
} from "./bookingStateMachine.js";
import {
  executeWithIdempotency,
  saveIdempotencyRecord,
} from "./idempotencyService.js";
import { invalidateBookingCaches } from "./cacheService.js";
import {
  cancelBookingExpiry,
  scheduleBookingExpiry,
} from "../queues/bookingExpiryQueue.js";
import realtimeBus from "../realtime/realtimeBus.js";

const DEFAULT_SETTINGS = {
  minBookingLength: 1,
  maxBookingLeng: 30,
  maxGuestPerBooking: 10,
  breakfastPrice: 150000,
};

export function getFlagUrl(countryCode) {
  return `https://flagcdn.com/w40/${String(countryCode || "").toLowerCase()}.png`;
}

export function computeNightDiff(startDate, endDate) {
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate(),
  );
  const endUtc = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate(),
  );
  return Math.round((endUtc - startUtc) / 86400000);
}

export function generateBookingCode() {
  const now = new Date();
  const y = String(now.getUTCFullYear()).slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `TWO-${y}${m}${d}-${rand}`;
}

export async function lockCabinForUpdate(tx, cabinID) {
  const rows = await tx.$queryRaw`
    SELECT
      id,
      name,
      max_capacity AS maxCapacity,
      regular_price AS regularPrice,
      discount
    FROM cabins
    WHERE id = ${cabinID}
    FOR UPDATE
  `;

  if (!rows || rows.length === 0) {
    throw notFound("Cabin not found", "CABIN_NOT_FOUND");
  }

  const row = rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    maxCapacity: Number(row.maxCapacity),
    regularPrice: Number(row.regularPrice),
    discount: Number(row.discount ?? 0),
  };
}

export async function getEffectiveSettings(tx) {
  const setting = await tx.setting.findFirst({ orderBy: { id: "asc" } });
  return setting ?? DEFAULT_SETTINGS;
}

export function validateStayRules({ startDate, endDate, numGuests, cabin, settings }) {
  const numNights = computeNightDiff(startDate, endDate);
  if (Number.isNaN(numNights) || numNights <= 0 || endDate <= startDate) {
    throw badRequest(
      "End date must be at least 1 night after start date",
      "INVALID_DATE_RANGE",
    );
  }

  const minNights = Number(settings.minBookingLength ?? 1);
  const maxNights = Number(settings.maxBookingLeng ?? 30);
  if (numNights < minNights || numNights > maxNights) {
    throw badRequest(
      `Stay duration must be between ${minNights} and ${maxNights} nights (got ${numNights})`,
      "INVALID_STAY_LENGTH",
      { minNights, maxNights, numNights },
    );
  }

  const maxGuestsAllowed = Math.min(
    cabin.maxCapacity,
    Number(settings.maxGuestPerBooking ?? cabin.maxCapacity),
  );
  if (numGuests < 1 || numGuests > maxGuestsAllowed) {
    throw badRequest(
      `Number of guests (${numGuests}) exceeds allowed capacity (${maxGuestsAllowed}) for ${cabin.name}`,
      "CAPACITY_EXCEEDED",
      { numGuests, cabinMaxCapacity: cabin.maxCapacity, maxGuestsAllowed },
    );
  }

  return numNights;
}

export async function assertNoOverlappingBooking(
  tx,
  { cabinID, startDate, endDate, excludeBookingId = null },
) {
  const overlapping = await tx.booking.findFirst({
    where: {
      cabinID,
      status: { not: "cancelled" },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      startDate: { lt: endDate },
      endDate: { gt: startDate },
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      status: true,
    },
  });

  if (overlapping) {
    throw conflict(
      `Cabin is already booked from ${overlapping.startDate.toISOString().slice(0, 10)} to ${overlapping.endDate.toISOString().slice(0, 10)}`,
      "BOOKING_DATE_CONFLICT",
      {
        conflictingBookingId: overlapping.id,
        conflictingStartDate: overlapping.startDate,
        conflictingEndDate: overlapping.endDate,
        conflictingStatus: overlapping.status,
      },
    );
  }
}

export function calculateBookingPricing({
  cabin,
  settings,
  numNights,
  numGuests,
  hasBreakFast,
  includeTax = false,
}) {
  const nightlyRate = Math.max(0, cabin.regularPrice - cabin.discount);
  const cabinPrice = numNights * nightlyRate;
  const extrasPrice = hasBreakFast
    ? numNights * numGuests * Number(settings.breakfastPrice ?? 0)
    : 0;
  const subtotal = cabinPrice + extrasPrice;
  const taxRate = Number(settings.taxRate ?? 0);
  const depositRate = Number(settings.depositRate ?? 30);
  const taxAmount = includeTax ? Math.round(subtotal * (taxRate / 100)) : 0;
  const totalPrice = subtotal + taxAmount;
  const depositAmount = Math.round(totalPrice * (depositRate / 100));

  return {
    nightlyRate,
    cabinPrice,
    extrasPrice,
    subtotal,
    taxRate,
    taxAmount,
    totalPrice,
    depositRate,
    depositAmount,
  };
}

export async function writeAuditLog(
  tx,
  { bookingID, actorUserId = null, action, fromStatus = null, toStatus = null, metadata = undefined },
) {
  await tx.bookingAuditLog.create({
    data: {
      bookingID,
      actorUserID: actorUserId,
      action,
      fromStatus,
      toStatus,
      metadata,
    },
  });
}

export async function createBooking({
  rawBody,
  actorUserId = null,
  idempotencyKey = null,
  method = "POST",
  path = "/api/bookings",
}) {
  const input = parseWithSchema(createBookingSchema, rawBody);

  const result = await executeWithIdempotency({
    idempotencyKey,
    method,
    path,
    payload: rawBody,
    handler: async (idempotencyMeta) => {
      const booking = await prisma.$transaction(
        async (tx) => {
          const cabin = await lockCabinForUpdate(tx, input.cabinID);
          const guest = await tx.guest.findUnique({
            where: { id: input.guestID },
            select: { id: true },
          });
          if (!guest) {
            throw notFound("Guest not found", "GUEST_NOT_FOUND");
          }

          const settings = await getEffectiveSettings(tx);
          const numNights = validateStayRules({
            startDate: input.startDate,
            endDate: input.endDate,
            numGuests: input.numGuests,
            cabin,
            settings,
          });

          await assertNoOverlappingBooking(tx, {
            cabinID: cabin.id,
            startDate: input.startDate,
            endDate: input.endDate,
          });

          const { cabinPrice, extrasPrice, totalPrice, depositAmount } = calculateBookingPricing({
            cabin,
            settings,
            numNights,
            numGuests: input.numGuests,
            hasBreakFast: input.hasBreakFast,
          });

          const created = await tx.booking.create({
            data: {
              bookingCode: generateBookingCode(),
              cabinID: cabin.id,
              guestID: guest.id,
              startDate: input.startDate,
              endDate: input.endDate,
              numNights,
              numGuests: input.numGuests,
              cabinPrice,
              extrasPrice,
              totalPrice,
              depositAmount,
              paidAmount: input.isPaid ? totalPrice : 0,
              paidAt: input.isPaid ? new Date() : null,
              source: "STAFF",
              status: input.status,
              hasBreakFast: input.hasBreakFast,
              isPaid: input.isPaid,
              observations: input.observations,
            },
          });

          await writeAuditLog(tx, {
            bookingID: created.id,
            actorUserId,
            action: "BOOKING_CREATED",
            toStatus: created.status,
            metadata: {
              cabinID: created.cabinID,
              numNights: created.numNights,
              totalPrice: created.totalPrice,
            },
          });

          if (idempotencyMeta) {
            await saveIdempotencyRecord(tx, {
              ...idempotencyMeta,
              statusCode: 201,
              responseBody: created,
            });
          }

          return created;
        },
        { timeout: 10000 },
      );

      return { statusCode: 201, body: booking };
    },
  });

  if (!result.replayed && result.body) {
    await invalidateBookingCaches();
    if (result.body.status === "unconfirmed" && !result.body.isPaid) {
      await scheduleBookingExpiry(result.body.id);
    }
    await realtimeBus.emitBookingEvent("booking:created", {
      bookingId: result.body.id,
      cabinID: result.body.cabinID,
      status: result.body.status,
      actorUserId,
    });
  }

  return result;
}

export async function createBookingWithGuest({
  rawBody,
  actorUserId = null,
  idempotencyKey = null,
  method = "POST",
  path = "/api/bookings/with-guest",
}) {
  const input = parseWithSchema(createBookingWithGuestSchema, rawBody);

  const result = await executeWithIdempotency({
    idempotencyKey,
    method,
    path,
    payload: rawBody,
    handler: async (idempotencyMeta) => {
      const booking = await prisma.$transaction(
        async (tx) => {
          const cabin = await lockCabinForUpdate(tx, input.cabinID);
          const settings = await getEffectiveSettings(tx);

          const numNights = validateStayRules({
            startDate: input.startDate,
            endDate: input.endDate,
            numGuests: input.numGuests,
            cabin,
            settings,
          });

          await assertNoOverlappingBooking(tx, {
            cabinID: cabin.id,
            startDate: input.startDate,
            endDate: input.endDate,
          });

          const guest = await tx.guest.create({
            data: {
              fullName: input.fullName,
              email: input.email.toLowerCase(),
              nationality: input.nationality,
              nationalID: input.nationalID,
              countryFlag: getFlagUrl(input.nationality),
            },
          });

          const { cabinPrice, extrasPrice, totalPrice, depositAmount } = calculateBookingPricing({
            cabin,
            settings,
            numNights,
            numGuests: input.numGuests,
            hasBreakFast: input.hasBreakFast,
          });

          const created = await tx.booking.create({
            data: {
              bookingCode: generateBookingCode(),
              cabinID: cabin.id,
              guestID: guest.id,
              status: input.status,
              startDate: input.startDate,
              endDate: input.endDate,
              numGuests: input.numGuests,
              numNights,
              cabinPrice,
              extrasPrice,
              totalPrice,
              depositAmount,
              paidAmount: input.isPaid ? totalPrice : 0,
              paidAt: input.isPaid ? new Date() : null,
              source: "STAFF",
              hasBreakFast: input.hasBreakFast,
              isPaid: input.isPaid,
              observations: input.observations,
            },
          });

          await writeAuditLog(tx, {
            bookingID: created.id,
            actorUserId,
            action: "BOOKING_CREATED_WITH_GUEST",
            toStatus: created.status,
            metadata: {
              cabinID: created.cabinID,
              guestID: guest.id,
              numNights: created.numNights,
              totalPrice: created.totalPrice,
            },
          });

          if (idempotencyMeta) {
            await saveIdempotencyRecord(tx, {
              ...idempotencyMeta,
              statusCode: 201,
              responseBody: created,
            });
          }

          return created;
        },
        { timeout: 10000 },
      );

      return { statusCode: 201, body: booking };
    },
  });

  if (!result.replayed && result.body) {
    await invalidateBookingCaches();
    if (result.body.status === "unconfirmed" && !result.body.isPaid) {
      await scheduleBookingExpiry(result.body.id);
    }
    await realtimeBus.emitBookingEvent("booking:created", {
      bookingId: result.body.id,
      cabinID: result.body.cabinID,
      status: result.body.status,
      actorUserId,
    });
  }

  return result;
}

export async function updateBooking({ bookingId, rawBody, actorUserId = null }) {
  const input = parseWithSchema(updateBookingSchema, rawBody);

  const updated = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: bookingId },
      });

      if (!existing) {
        throw notFound("Booking not found", "BOOKING_NOT_FOUND");
      }

      const cabin = await lockCabinForUpdate(tx, existing.cabinID);

      validateBookingTransition({
        currentStatus: existing.status,
        nextStatus: input.status,
        currentIsPaid: existing.isPaid,
        nextIsPaid: input.isPaid,
      });

      const nextStartDate = input.startDate ?? existing.startDate;
      const nextEndDate = input.endDate ?? existing.endDate;
      const nextNumGuests = input.numGuests ?? existing.numGuests;
      const nextHasBreakFast = input.hasBreakFast ?? existing.hasBreakFast;
      const nextStatus = input.status ?? existing.status;
      const nextIsPaid = input.isPaid ?? existing.isPaid;

      const datesChanged =
        input.startDate !== undefined || input.endDate !== undefined;
      const pricingInputsChanged =
        datesChanged ||
        input.numGuests !== undefined ||
        input.hasBreakFast !== undefined;

      let nextNumNights = existing.numNights;
      let nextCabinPrice = existing.cabinPrice;
      let nextExtrasPrice = existing.extrasPrice;
      let nextTotalPrice = existing.totalPrice;

      if (datesChanged || input.numGuests !== undefined) {
        const settings = await getEffectiveSettings(tx);
        nextNumNights = validateStayRules({
          startDate: nextStartDate,
          endDate: nextEndDate,
          numGuests: nextNumGuests,
          cabin,
          settings,
        });

        if (nextStatus !== "cancelled") {
          await assertNoOverlappingBooking(tx, {
            cabinID: existing.cabinID,
            startDate: nextStartDate,
            endDate: nextEndDate,
            excludeBookingId: existing.id,
          });
        }
      }

      if (pricingInputsChanged) {
        const settings = await getEffectiveSettings(tx);
        const pricing = calculateBookingPricing({
          cabin,
          settings,
          numNights: nextNumNights,
          numGuests: nextNumGuests,
          hasBreakFast: nextHasBreakFast,
        });
        if (datesChanged || input.numGuests !== undefined) {
          nextCabinPrice = pricing.cabinPrice;
        }
        nextExtrasPrice = pricing.extrasPrice;
        nextTotalPrice = nextCabinPrice + nextExtrasPrice;
      }

      const nextPaidAmount = nextIsPaid
        ? Math.max(Number(existing.paidAmount ?? 0), nextTotalPrice)
        : 0;
      const nextPaidAt = nextIsPaid
        ? existing.paidAt ?? new Date()
        : null;

      const saved = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          isPaid: nextIsPaid,
          paidAmount: nextPaidAmount,
          paidAt: nextPaidAt,
          ...(nextIsPaid ? { holdExpiresAt: null } : {}),
          hasBreakFast: nextHasBreakFast,
          numGuests: nextNumGuests,
          numNights: nextNumNights,
          startDate: nextStartDate,
          endDate: nextEndDate,
          cabinPrice: nextCabinPrice,
          extrasPrice: nextExtrasPrice,
          totalPrice: nextTotalPrice,
          ...(input.observations !== undefined
            ? { observations: input.observations }
            : {}),
        },
      });

      await writeAuditLog(tx, {
        bookingID: saved.id,
        actorUserId,
        action: resolveAuditAction(existing.status, saved.status),
        fromStatus: existing.status,
        toStatus: saved.status,
        metadata: {
          changedFields: Object.keys(input),
          previousTotalPrice: existing.totalPrice,
          newTotalPrice: saved.totalPrice,
        },
      });

      return saved;
    },
    { timeout: 10000 },
  );

  await invalidateBookingCaches();
  if (updated.status !== "unconfirmed" || updated.isPaid) {
    await cancelBookingExpiry(updated.id);
  }
  await realtimeBus.emitBookingEvent("booking:updated", {
    bookingId: updated.id,
    cabinID: updated.cabinID,
    status: updated.status,
    isPaid: updated.isPaid,
    actorUserId,
  });

  return updated;
}

export async function deleteBooking({ bookingId, actorUserId = null }) {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, cabinID: true },
  });
  if (!existing) {
    throw notFound("Booking not found", "BOOKING_NOT_FOUND");
  }

  await prisma.booking.delete({ where: { id: existing.id } });
  await cancelBookingExpiry(existing.id);
  await invalidateBookingCaches();
  await realtimeBus.emitBookingEvent("booking:deleted", {
    bookingId: existing.id,
    cabinID: existing.cabinID,
    actorUserId,
  });

  return { deleted: true, id: existing.id };
}

export async function getBookingAuditLogs(bookingId) {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true },
  });
  if (!existing) {
    throw notFound("Booking not found", "BOOKING_NOT_FOUND");
  }

  return prisma.bookingAuditLog.findMany({
    where: { bookingID: bookingId },
    orderBy: { createdAt: "desc" },
    include: {
      actor: {
        select: { id: true, fullName: true, email: true, jobTitle: true },
      },
    },
  });
}
