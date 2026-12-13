import { PAGE_SIZE } from "../utils/constants";
import { apiFetch, buildListParams } from "./apiClient";

export async function getGuest(email) {
  const qs = new URLSearchParams({ email }).toString();
  return apiFetch(`/api/guests/by-email?${qs}`);
}

export async function getGuests({ filter, sortBy, page, search, stayFilter } = {}) {
  const qs = buildListParams({ filter, sortBy, page, pageSize: PAGE_SIZE });
  const params = new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : "");
  if (search) params.set("search", search);
  if (stayFilter && stayFilter !== "all") params.set("stayFilter", stayFilter);
  const query = params.toString();
  return apiFetch(`/api/guests${query ? `?${query}` : ""}`);
}

export async function getGuestsSummary() {
  return apiFetch("/api/guests/summary");
}

export async function getGuestById(id) {
  return apiFetch(`/api/guests/${id}`);
}

export async function createGuest(newGuest) {
  return apiFetch("/api/guests", {
    method: "POST",
    body: newGuest,
  });
}
