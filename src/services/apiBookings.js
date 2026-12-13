import { eachDayOfInterval } from "date-fns";
import { PAGE_SIZE } from "../utils/constants";
import { apiFetch, buildListParams } from "./apiClient";

export async function getBookings({ filter, sortBy, page, search, paid } = {}) {
  const qs = buildListParams({ filter, sortBy, page, pageSize: PAGE_SIZE });
  const params = new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : "");
  if (search) params.set("search", search);
  if (paid && paid !== "all") params.set("paid", paid);
  const query = params.toString();
  return apiFetch(`/api/bookings${query ? `?${query}` : ""}`);
}

export async function getBookingSummary() {
  return apiFetch("/api/bookings/summary");
}

export async function getDashboardOverview() {
  return apiFetch("/api/bookings/dashboard-overview");
}

export async function getBooking(id) {
  return apiFetch(`/api/bookings/${id}`);
}

export async function getBookingAuditLogs(id) {
  const res = await apiFetch(`/api/bookings/${id}/audit-logs`);
  return res?.data ?? [];
}

export async function getBookingsAfterDate(date) {
  const qs = new URLSearchParams({ date }).toString();
  return apiFetch(`/api/bookings/after-date?${qs}`);
}

export async function getStaysAfterDate(date) {
  const qs = new URLSearchParams({ date }).toString();
  return apiFetch(`/api/bookings/stays-after-date?${qs}`);
}

export async function getStaysTodayActivity() {
  return apiFetch("/api/bookings/today-activity");
}

export async function updateBooking(id, obj) {
  return apiFetch(`/api/bookings/${id}`, {
    method: "PATCH",
    body: obj,
  });
}

export async function deleteBooking(id) {
  return apiFetch(`/api/bookings/${id}`, {
    method: "DELETE",
  });
}

export async function createBooking(newBooking) {
  return apiFetch("/api/bookings", {
    method: "POST",
    body: newBooking,
  });
}

export async function getBookedDatesByCabinId(cabinId) {
  const data = await apiFetch(`/api/bookings/booked-dates/${cabinId}`);

  return data
    .map((booking) =>
      eachDayOfInterval({
        start: new Date(booking.startDate),
        end: new Date(booking.endDate),
      }),
    )
    .flat();
}

export async function createBookingWithGuest(data) {
  return apiFetch("/api/bookings/with-guest", {
    method: "POST",
    body: data,
  });
}
