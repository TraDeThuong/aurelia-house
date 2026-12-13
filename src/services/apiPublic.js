import { apiFetch } from "./apiClient";

export async function getPublicPortalInfo() {
  return apiFetch("/api/public/portal-info", { skipAuth: true });
}

export async function getPublicAvailability({ startDate, endDate, numGuests } = {}) {
  const params = new URLSearchParams();
  if (startDate) params.set("startDate", new Date(startDate).toISOString());
  if (endDate) params.set("endDate", new Date(endDate).toISOString());
  if (numGuests) params.set("numGuests", String(numGuests));
  const qs = params.toString();
  return apiFetch(`/api/public/availability${qs ? `?${qs}` : ""}`, { skipAuth: true });
}

export async function getPublicQuote({
  cabinID,
  startDate,
  endDate,
  numGuests,
  hasBreakFast,
}) {
  const params = new URLSearchParams({
    cabinID: String(cabinID),
    startDate: new Date(startDate).toISOString(),
    endDate: new Date(endDate).toISOString(),
    numGuests: String(numGuests),
    hasBreakFast: String(Boolean(hasBreakFast)),
  });
  return apiFetch(`/api/public/quote?${params.toString()}`, { skipAuth: true });
}

export async function getPublicBookedDates(cabinId) {
  return apiFetch(`/api/bookings/booked-dates/${cabinId}`, { skipAuth: true });
}

export async function createPublicBooking(payload, idempotencyKey) {
  return apiFetch("/api/public/bookings", {
    method: "POST",
    skipAuth: true,
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
    body: payload,
  });
}

export async function lookupPublicBooking({ bookingCode, email, token }) {
  const params = new URLSearchParams({
    bookingCode: String(bookingCode || "").trim(),
  });
  if (email) params.set("email", String(email).trim());
  if (token) params.set("token", String(token).trim());

  return apiFetch(`/api/public/bookings/lookup?${params.toString()}`, {
    skipAuth: true,
  });
}

export async function createPublicPaymentIntent(bookingCode, payload) {
  return apiFetch(`/api/public/bookings/${encodeURIComponent(bookingCode)}/payment-intent`, {
    method: "POST",
    skipAuth: true,
    body: payload,
  });
}

export async function triggerSandboxPay(bookingCode, payload) {
  return apiFetch(`/api/public/bookings/${encodeURIComponent(bookingCode)}/sandbox-pay`, {
    method: "POST",
    skipAuth: true,
    body: payload,
  });
}
