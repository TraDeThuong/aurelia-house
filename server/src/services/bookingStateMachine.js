import { conflict, badRequest } from "../lib/errors.js";

const ALLOWED_TRANSITIONS = Object.freeze({
  unconfirmed: new Set(["checked-in", "cancelled"]),
  "checked-in": new Set(["checked-out"]),
  "checked-out": new Set([]),
  cancelled: new Set([]),
});

export function validateBookingTransition({
  currentStatus,
  nextStatus,
  currentIsPaid,
  nextIsPaid,
}) {
  if (!nextStatus || nextStatus === currentStatus) {
    return;
  }

  const allowedTargets = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowedTargets || !allowedTargets.has(nextStatus)) {
    throw conflict(
      `Invalid status transition from '${currentStatus}' to '${nextStatus}'`,
      "INVALID_STATE_TRANSITION",
      {
        fromStatus: currentStatus,
        toStatus: nextStatus,
        allowedTargets: allowedTargets ? [...allowedTargets] : [],
      },
    );
  }

  const effectiveIsPaid = nextIsPaid ?? currentIsPaid;
  if (nextStatus === "checked-in" && !effectiveIsPaid) {
    throw badRequest(
      "Booking must be marked as paid before checking in",
      "PAYMENT_REQUIRED_FOR_CHECKIN",
    );
  }
}

export function resolveAuditAction(fromStatus, toStatus) {
  if (!toStatus || fromStatus === toStatus) return "BOOKING_UPDATED";
  if (toStatus === "checked-in") return "BOOKING_CHECKED_IN";
  if (toStatus === "checked-out") return "BOOKING_CHECKED_OUT";
  if (toStatus === "cancelled") return "BOOKING_CANCELLED";
  return "BOOKING_STATUS_CHANGED";
}
