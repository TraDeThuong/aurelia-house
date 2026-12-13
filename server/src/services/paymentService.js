import crypto from "node:crypto";
import QRCode from "qrcode";
import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound, unauthorized } from "../lib/errors.js";
import { cancelBookingExpiry } from "../queues/bookingExpiryQueue.js";
import realtimeBus from "../realtime/realtimeBus.js";
import { invalidateBookingCaches } from "./cacheService.js";
import { executeWithIdempotency, saveIdempotencyRecord } from "./idempotencyService.js";
import { writeAuditLog } from "./bookingService.js";
import { paymentWebhookSchema } from "../validators/publicSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

export function getPaymentWebhookSecret() {
  return process.env.PAYMENT_WEBHOOK_SECRET || "wild-oasis-webhook-secret-change-me";
}

export function isSandboxPaymentEnabled() {
  return process.env.PAYMENT_SANDBOX_ENABLED !== "false";
}

export function signWebhookPayload(rawPayload) {
  const payloadBuffer = Buffer.isBuffer(rawPayload)
    ? rawPayload
    : Buffer.from(
        typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload),
        "utf8",
      );
  const hex = crypto
    .createHmac("sha256", getPaymentWebhookSecret())
    .update(payloadBuffer)
    .digest("hex");
  return `sha256=${hex}`;
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!rawBody || !signatureHeader || typeof signatureHeader !== "string") {
    throw unauthorized("Missing webhook signature", "INVALID_WEBHOOK_SIGNATURE");
  }

  const normalizedSig = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice(7).trim()
    : signatureHeader.trim();

  if (!/^[a-f0-9]{64}$/i.test(normalizedSig)) {
    throw unauthorized("Malformed webhook signature", "INVALID_WEBHOOK_SIGNATURE");
  }

  const expectedHex = crypto
    .createHmac("sha256", getPaymentWebhookSecret())
    .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8"))
    .digest("hex");

  const providedBuf = Buffer.from(normalizedSig, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw unauthorized("Invalid webhook signature", "INVALID_WEBHOOK_SIGNATURE");
  }
}

export function generateOrderCode(bookingCode) {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  const safeCode = String(bookingCode || "RES").replace(/[^A-Z0-9-]/gi, "");
  return `PAY-${safeCode}-${rand}`;
}

export function buildVietQrContent({ orderCode, amount, bookingCode, resortName }) {
  return [
    "VIETQR_SANDBOX",
    `BANK:VCB`,
    `ACC:1029384756`,
    `NAME:${String(resortName || "THE WILD OASIS").toUpperCase()}`,
    `AMOUNT:${Math.round(Number(amount || 0))}`,
    `REF:${orderCode}`,
    `BOOKING:${bookingCode}`,
  ].join("|");
}

export async function generateQrDataUrl(text) {
  return QRCode.toDataURL(String(text), {
    width: 240,
    margin: 2,
    color: {
      dark: "#30271F",
      light: "#FAF7F2",
    },
  });
}

export async function verifyAndProcessPaymentWebhook({
  rawBody,
  signatureHeader,
  idempotencyKeyHeader = null,
}) {
  verifyWebhookSignature(rawBody, signatureHeader);

  let parsedJson;
  try {
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody);
    parsedJson = JSON.parse(rawStr);
  } catch {
    throw badRequest("Webhook payload must be valid JSON", "INVALID_JSON");
  }

  const input = parseWithSchema(paymentWebhookSchema, parsedJson);
  const effectiveIdempotencyKey = idempotencyKeyHeader || `webhook:${input.eventId}`;

  const result = await executeWithIdempotency({
    idempotencyKey: effectiveIdempotencyKey,
    method: "POST",
    path: "/api/payments/webhook",
    payload: parsedJson,
    handler: async (idempotencyMeta) => {
      const txResult = await prisma.$transaction(
        async (tx) => {
          const paymentTx = await tx.paymentTransaction.findUnique({
            where: { orderCode: input.orderCode },
          });

          if (!paymentTx) {
            throw notFound("Payment order not found", "PAYMENT_ORDER_NOT_FOUND");
          }

          const lockedRows = await tx.$queryRaw`
            SELECT
              id,
              booking_code AS bookingCode,
              cabin_id AS cabinID,
              status,
              is_paid AS isPaid,
              paid_amount AS paidAmount,
              total_price AS totalPrice
            FROM bookings
            WHERE id = ${paymentTx.bookingID}
            FOR UPDATE
          `;

          if (!lockedRows || lockedRows.length === 0) {
            throw notFound("Booking not found", "BOOKING_NOT_FOUND");
          }

          const booking = lockedRows[0];

          if (paymentTx.status === "PAID" || paymentTx.eventId === input.eventId) {
            const replayBody = {
              ok: true,
              idempotentReplay: true,
              paidConfirmed: false,
              bookingId: paymentTx.bookingID,
              bookingCode: booking.bookingCode,
              orderCode: paymentTx.orderCode,
              status: paymentTx.status,
            };

            if (idempotencyMeta) {
              await saveIdempotencyRecord(tx, {
                ...idempotencyMeta,
                statusCode: 200,
                responseBody: replayBody,
              });
            }
            return { statusCode: 200, body: replayBody };
          }

          if (input.status === "FAILED") {
            await tx.paymentTransaction.update({
              where: { id: paymentTx.id },
              data: {
                status: "FAILED",
                eventId: input.eventId,
                signatureValid: true,
                rawPayload: parsedJson,
              },
            });

            await writeAuditLog(tx, {
              bookingID: paymentTx.bookingID,
              actorUserId: null,
              action: "PAYMENT_FAILED_WEBHOOK",
              fromStatus: booking.status,
              toStatus: booking.status,
              metadata: {
                provider: input.provider,
                eventId: input.eventId,
                orderCode: paymentTx.orderCode,
                amount: input.amount,
              },
            });

            const failedBody = {
              ok: true,
              paidConfirmed: false,
              bookingId: paymentTx.bookingID,
              bookingCode: booking.bookingCode,
              orderCode: paymentTx.orderCode,
              status: "FAILED",
            };

            if (idempotencyMeta) {
              await saveIdempotencyRecord(tx, {
                ...idempotencyMeta,
                statusCode: 200,
                responseBody: failedBody,
              });
            }
            return { statusCode: 200, body: failedBody };
          }

          if (booking.status === "cancelled") {
            throw conflict(
              "Booking was already cancelled or hold expired",
              "BOOKING_ALREADY_CANCELLED",
            );
          }

          if (Number(input.amount) + 1 < Number(paymentTx.amount)) {
            throw badRequest(
              `Paid amount (${input.amount}) is less than expected order amount (${paymentTx.amount})`,
              "PAYMENT_AMOUNT_MISMATCH",
            );
          }

          const paidTimestamp = input.paidAt ? new Date(input.paidAt) : new Date();
          const safePaidAt = Number.isNaN(paidTimestamp.getTime())
            ? new Date()
            : paidTimestamp;

          await tx.paymentTransaction.update({
            where: { id: paymentTx.id },
            data: {
              status: "PAID",
              eventId: input.eventId,
              provider: input.provider,
              signatureValid: true,
              paidAt: safePaidAt,
              rawPayload: parsedJson,
            },
          });

          const nextPaidAmount =
            Number(booking.paidAmount ?? 0) + Number(input.amount);

          await tx.booking.update({
            where: { id: paymentTx.bookingID },
            data: {
              isPaid: true,
              paidAmount: nextPaidAmount,
              paidAt: safePaidAt,
              holdExpiresAt: null,
            },
          });

          await writeAuditLog(tx, {
            bookingID: paymentTx.bookingID,
            actorUserId: null,
            action: "PAYMENT_CONFIRMED_WEBHOOK",
            fromStatus: booking.status,
            toStatus: booking.status,
            metadata: {
              provider: input.provider,
              eventId: input.eventId,
              orderCode: paymentTx.orderCode,
              paymentType: paymentTx.paymentType,
              amount: Number(input.amount),
              totalPaidAmount: nextPaidAmount,
            },
          });

          const responseBody = {
            ok: true,
            paidConfirmed: true,
            bookingId: paymentTx.bookingID,
            bookingCode: booking.bookingCode,
            cabinID: Number(booking.cabinID),
            bookingStatus: booking.status,
            orderCode: paymentTx.orderCode,
            paymentType: paymentTx.paymentType,
            amount: Number(input.amount),
            paidAmount: nextPaidAmount,
            status: "PAID",
          };

          if (idempotencyMeta) {
            await saveIdempotencyRecord(tx, {
              ...idempotencyMeta,
              statusCode: 200,
              responseBody,
            });
          }

          return { statusCode: 200, body: responseBody };
        },
        { timeout: 10000 },
      );

      return txResult;
    },
  });

  if (!result.replayed && result.body?.paidConfirmed) {
    await cancelBookingExpiry(result.body.bookingId);
    await invalidateBookingCaches();
    await realtimeBus.emitBookingEvent("booking:updated", {
      bookingId: result.body.bookingId,
      cabinID: result.body.cabinID,
      status: result.body.bookingStatus,
      isPaid: true,
      paidAmount: result.body.paidAmount,
      source: "PAYMENT_WEBHOOK",
    });
  }

  return result;
}
