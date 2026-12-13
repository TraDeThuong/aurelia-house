import crypto from "node:crypto";
import prisma from "../lib/prisma.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import {
  getDefaultHoldTtlMs,
  scheduleBookingExpiry,
} from "../queues/bookingExpiryQueue.js";
import realtimeBus from "../realtime/realtimeBus.js";
import {
  assertNoOverlappingBooking,
  calculateBookingPricing,
  generateBookingCode,
  getEffectiveSettings,
  getFlagUrl,
  lockCabinForUpdate,
  validateStayRules,
  writeAuditLog,
} from "./bookingService.js";
import { invalidateBookingCaches } from "./cacheService.js";
import { executeWithIdempotency, saveIdempotencyRecord } from "./idempotencyService.js";
import {
  buildVietQrContent,
  generateOrderCode,
  generateQrDataUrl,
  isSandboxPaymentEnabled,
  signWebhookPayload,
  verifyAndProcessPaymentWebhook,
} from "./paymentService.js";
import {
  publicAvailabilityQuerySchema,
  publicCreateBookingSchema,
  publicLookupQuerySchema,
  publicPaymentIntentSchema,
  publicQuoteQuerySchema,
  publicSandboxPaySchema,
} from "../validators/publicSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

function hashLookupToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function sanitizePublicCabin(cabin) {
  return {
    id: cabin.id,
    name: cabin.name,
    maxCapacity: cabin.maxCapacity,
    regularPrice: cabin.regularPrice,
    discount: cabin.discount,
    image: cabin.image,
    description: cabin.description,
  };
}

function sanitizePublicSettings(settings) {
  return {
    minBookingLength: settings.minBookingLength,
    maxBookingLeng: settings.maxBookingLeng,
    maxGuestPerBooking: settings.maxGuestPerBooking,
    breakfastPrice: settings.breakfastPrice,
    checkInTime: settings.checkInTime,
    checkOutTime: settings.checkOutTime,
    taxRate: settings.taxRate,
    depositRate: settings.depositRate,
    resortName: settings.resortName,
    contactEmail: settings.contactEmail,
    contactPhone: settings.contactPhone,
    resortAddress: settings.resortAddress,
  };
}

function sanitizePublicBooking(booking) {
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    startDate: booking.startDate,
    endDate: booking.endDate,
    numNights: booking.numNights,
    numGuests: booking.numGuests,
    cabinPrice: booking.cabinPrice,
    extrasPrice: booking.extrasPrice,
    taxAmount: booking.taxAmount,
    totalPrice: booking.totalPrice,
    depositAmount: booking.depositAmount,
    paidAmount: booking.paidAmount,
    remainingAmount: Math.max(0, Number(booking.totalPrice) - Number(booking.paidAmount || 0)),
    paidAt: booking.paidAt,
    holdExpiresAt: booking.holdExpiresAt,
    status: booking.status,
    hasBreakFast: booking.hasBreakFast,
    isPaid: booking.isPaid,
    observations: booking.observations,
    source: booking.source,
    created_at: booking.created_at,
    cabin: booking.Cabins ? sanitizePublicCabin(booking.Cabins) : undefined,
    guest: booking.Guests
      ? {
          fullName: booking.Guests.fullName,
          email: booking.Guests.email,
          nationality: booking.Guests.nationality,
          countryFlag: booking.Guests.countryFlag,
        }
      : undefined,
  };
}

async function buildPaymentPresentation(paymentTx, bookingCode, resortName) {
  if (!paymentTx) return null;
  const vietQrText = buildVietQrContent({
    orderCode: paymentTx.orderCode,
    amount: paymentTx.amount,
    bookingCode,
    resortName,
  });
  const qrCodeDataUrl = await generateQrDataUrl(vietQrText);

  return {
    id: paymentTx.id,
    provider: paymentTx.provider,
    orderCode: paymentTx.orderCode,
    paymentType: paymentTx.paymentType,
    amount: paymentTx.amount,
    currency: paymentTx.currency,
    status: paymentTx.status,
    paidAt: paymentTx.paidAt,
    createdAt: paymentTx.createdAt,
    qrCodeDataUrl,
    qrContent: vietQrText,
  };
}

export async function getPublicPortalInfo() {
  const [settings, cabins] = await Promise.all([
    getEffectiveSettings(prisma),
    prisma.cabin.findMany({ orderBy: { id: "asc" } }),
  ]);

  return {
    settings: sanitizePublicSettings(settings),
    cabins: cabins.map(sanitizePublicCabin),
    sandboxEnabled: isSandboxPaymentEnabled(),
  };
}

export async function getPublicAvailability(rawQuery) {
  const query = parseWithSchema(publicAvailabilityQuerySchema, rawQuery);
  const where = {};
  if (query.numGuests) {
    where.maxCapacity = { gte: query.numGuests };
  }

  const cabins = await prisma.cabin.findMany({
    where,
    orderBy: { id: "asc" },
  });

  if (!query.startDate || !query.endDate) {
    return {
      cabins: cabins.map(sanitizePublicCabin),
    };
  }

  const overlapping = await prisma.booking.findMany({
    where: {
      status: { not: "cancelled" },
      startDate: { lt: query.endDate },
      endDate: { gt: query.startDate },
    },
    select: { cabinID: true },
    distinct: ["cabinID"],
  });

  const busyIds = new Set(overlapping.map((b) => b.cabinID));
  const availableCabins = cabins.filter((c) => !busyIds.has(c.id));

  return {
    cabins: availableCabins.map(sanitizePublicCabin),
    unavailableCabinIds: [...busyIds],
  };
}

export async function getPublicQuote(rawQuery) {
  const query = parseWithSchema(publicQuoteQuerySchema, rawQuery);
  const cabin = await prisma.cabin.findUnique({ where: { id: query.cabinID } });
  if (!cabin) {
    throw notFound("Cabin not found", "CABIN_NOT_FOUND");
  }

  const settings = await getEffectiveSettings(prisma);
  const numNights = validateStayRules({
    startDate: query.startDate,
    endDate: query.endDate,
    numGuests: query.numGuests,
    cabin,
    settings,
  });

  const pricing = calculateBookingPricing({
    cabin,
    settings,
    numNights,
    numGuests: query.numGuests,
    hasBreakFast: query.hasBreakFast,
    includeTax: true,
  });

  return {
    cabinID: cabin.id,
    cabinName: cabin.name,
    numNights,
    numGuests: query.numGuests,
    hasBreakFast: query.hasBreakFast,
    ...pricing,
  };
}

export async function createPublicBooking({
  rawBody,
  idempotencyKey = null,
  method = "POST",
  path = "/api/public/bookings",
}) {
  const input = parseWithSchema(publicCreateBookingSchema, rawBody);

  const result = await executeWithIdempotency({
    idempotencyKey,
    method,
    path,
    payload: rawBody,
    handler: async (idempotencyMeta) => {
      const lookupToken = crypto.randomBytes(24).toString("hex");
      const lookupTokenHash = hashLookupToken(lookupToken);
      const holdTtlMs = getDefaultHoldTtlMs();
      const holdExpiresAt = new Date(Date.now() + holdTtlMs);

      const createdPayload = await prisma.$transaction(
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

          const pricing = calculateBookingPricing({
            cabin,
            settings,
            numNights,
            numGuests: input.numGuests,
            hasBreakFast: input.hasBreakFast,
            includeTax: true,
          });

          const guest = await tx.guest.create({
            data: {
              fullName: input.fullName,
              email: input.email.toLowerCase(),
              nationalID: input.nationalID,
              nationality: input.nationality,
              countryFlag: getFlagUrl(input.nationality),
            },
          });

          const bookingCode = generateBookingCode();
          const created = await tx.booking.create({
            data: {
              bookingCode,
              lookupTokenHash,
              cabinID: cabin.id,
              guestID: guest.id,
              startDate: input.startDate,
              endDate: input.endDate,
              numNights,
              numGuests: input.numGuests,
              cabinPrice: pricing.cabinPrice,
              extrasPrice: pricing.extrasPrice,
              taxAmount: pricing.taxAmount,
              totalPrice: pricing.totalPrice,
              depositAmount: pricing.depositAmount,
              paidAmount: 0,
              holdExpiresAt,
              source: "GUEST_PORTAL",
              status: "unconfirmed",
              hasBreakFast: input.hasBreakFast,
              isPaid: false,
              observations: input.observations,
            },
            include: {
              Cabins: true,
              Guests: true,
            },
          });

          const dueAmount =
            input.paymentType === "FULL"
              ? pricing.totalPrice
              : pricing.depositAmount;

          const paymentTx = await tx.paymentTransaction.create({
            data: {
              bookingID: created.id,
              provider: "VIETQR_SANDBOX",
              orderCode: generateOrderCode(bookingCode),
              paymentType: input.paymentType,
              amount: dueAmount,
              currency: "VND",
              status: "PENDING",
            },
          });

          await writeAuditLog(tx, {
            bookingID: created.id,
            actorUserId: null,
            action: "PUBLIC_BOOKING_CREATED",
            toStatus: "unconfirmed",
            metadata: {
              bookingCode,
              cabinID: created.cabinID,
              numNights: created.numNights,
              taxAmount: created.taxAmount,
              totalPrice: created.totalPrice,
              depositAmount: created.depositAmount,
              paymentType: input.paymentType,
              holdExpiresAt: holdExpiresAt.toISOString(),
            },
          });

          const paymentPresentation = await buildPaymentPresentation(
            paymentTx,
            bookingCode,
            settings.resortName,
          );
          const passQrDataUrl = await generateQrDataUrl(
            `THE-WILD-OASIS|RESERVATION:${bookingCode}|CABIN:${created.Cabins?.name ?? created.cabinID}`,
          );

          const responseBody = {
            booking: sanitizePublicBooking(created),
            payment: paymentPresentation,
            lookupToken,
            passQrDataUrl,
            sandboxEnabled: isSandboxPaymentEnabled(),
          };

          if (idempotencyMeta) {
            await saveIdempotencyRecord(tx, {
              ...idempotencyMeta,
              statusCode: 201,
              responseBody,
            });
          }

          return responseBody;
        },
        { timeout: 10000 },
      );

      return { statusCode: 201, body: createdPayload };
    },
  });

  if (!result.replayed && result.body?.booking) {
    await invalidateBookingCaches();
    await scheduleBookingExpiry(result.body.booking.id);
    await realtimeBus.emitBookingEvent("booking:created", {
      bookingId: result.body.booking.id,
      bookingCode: result.body.booking.bookingCode,
      cabinID: result.body.booking.cabin?.id,
      status: result.body.booking.status,
      source: "GUEST_PORTAL",
    });
  }

  return result;
}

async function verifyGuestBookingAccess({ bookingCode, email, token }) {
  const booking = await prisma.booking.findUnique({
    where: { bookingCode: String(bookingCode).trim().toUpperCase() },
    include: {
      Cabins: true,
      Guests: true,
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!booking) {
    throw notFound("Reservation not found or credentials do not match", "RESERVATION_NOT_FOUND");
  }

  const emailMatches =
    email &&
    booking.Guests?.email?.toLowerCase() === String(email).trim().toLowerCase();
  const tokenMatches =
    token &&
    booking.lookupTokenHash &&
    booking.lookupTokenHash === hashLookupToken(String(token).trim());

  if (!emailMatches && !tokenMatches) {
    throw notFound("Reservation not found or credentials do not match", "RESERVATION_NOT_FOUND");
  }

  return booking;
}

export async function lookupPublicBooking(rawQuery) {
  const query = parseWithSchema(publicLookupQuerySchema, rawQuery);
  const booking = await verifyGuestBookingAccess(query);
  const settings = await getEffectiveSettings(prisma);

  const latestPayment = booking.payments?.[0] ?? null;
  const paymentPresentation = await buildPaymentPresentation(
    latestPayment,
    booking.bookingCode,
    settings.resortName,
  );
  const passQrDataUrl = await generateQrDataUrl(
    `THE-WILD-OASIS|RESERVATION:${booking.bookingCode}|CABIN:${booking.Cabins?.name ?? booking.cabinID}`,
  );

  return {
    booking: sanitizePublicBooking(booking),
    payment: paymentPresentation,
    payments: (booking.payments || []).map((p) => ({
      id: p.id,
      orderCode: p.orderCode,
      provider: p.provider,
      paymentType: p.paymentType,
      amount: p.amount,
      status: p.status,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    })),
    passQrDataUrl,
    settings: sanitizePublicSettings(settings),
    sandboxEnabled: isSandboxPaymentEnabled(),
  };
}

export async function createOrGetPublicPaymentIntent({ bookingCode, rawBody }) {
  const input = parseWithSchema(publicPaymentIntentSchema, rawBody);
  const booking = await verifyGuestBookingAccess({
    bookingCode,
    email: input.email,
    token: input.token,
  });

  if (booking.status === "cancelled") {
    throw conflict("Cannot pay for a cancelled reservation", "BOOKING_ALREADY_CANCELLED");
  }
  if (booking.isPaid) {
    throw conflict("Reservation is already paid", "BOOKING_ALREADY_PAID");
  }

  const settings = await getEffectiveSettings(prisma);
  const dueAmount =
    input.paymentType === "FULL"
      ? booking.totalPrice
      : booking.depositAmount > 0
        ? booking.depositAmount
        : Math.round(booking.totalPrice * (Number(settings.depositRate ?? 30) / 100));

  const existingPending = booking.payments?.find(
    (p) => p.status === "PENDING" && p.paymentType === input.paymentType,
  );

  const paymentTx =
    existingPending ||
    (await prisma.paymentTransaction.create({
      data: {
        bookingID: booking.id,
        provider: "VIETQR_SANDBOX",
        orderCode: generateOrderCode(booking.bookingCode),
        paymentType: input.paymentType,
        amount: dueAmount,
        currency: "VND",
        status: "PENDING",
      },
    }));

  return {
    bookingCode: booking.bookingCode,
    payment: await buildPaymentPresentation(
      paymentTx,
      booking.bookingCode,
      settings.resortName,
    ),
    sandboxEnabled: isSandboxPaymentEnabled(),
  };
}

export async function triggerSandboxPayment({ bookingCode, rawBody }) {
  if (!isSandboxPaymentEnabled()) {
    throw forbidden("Payment sandbox simulator is disabled", "SANDBOX_DISABLED");
  }

  const input = parseWithSchema(publicSandboxPaySchema, rawBody);
  const booking = await verifyGuestBookingAccess({
    bookingCode,
    email: input.email,
    token: input.token,
  });

  if (booking.status === "cancelled") {
    throw conflict("Booking hold has already expired or was cancelled", "BOOKING_ALREADY_CANCELLED");
  }

  const targetTx = input.orderCode
    ? booking.payments?.find((p) => p.orderCode === input.orderCode)
    : booking.payments?.find((p) => p.status === "PENDING") || booking.payments?.[0];

  if (!targetTx) {
    throw notFound("No pending payment order found for this reservation", "PAYMENT_ORDER_NOT_FOUND");
  }

  const webhookPayload = {
    eventId: `evt_sandbox_${crypto.randomUUID()}`,
    orderCode: targetTx.orderCode,
    amount: targetTx.amount,
    status: "PAID",
    provider: "VIETQR_SANDBOX",
    paidAt: new Date().toISOString(),
  };

  const rawString = JSON.stringify(webhookPayload);
  const signature = signWebhookPayload(rawString);

  const webhookResult = await verifyAndProcessPaymentWebhook({
    rawBody: Buffer.from(rawString, "utf8"),
    signatureHeader: signature,
    idempotencyKeyHeader: webhookPayload.eventId,
  });

  return webhookResult.body;
}
