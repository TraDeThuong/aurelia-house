import { apiFetch } from "./apiClient";

const GUEST_CHAT_TOKEN_KEY = "aurelia_house_guest_chat_token";

export function getGuestChatSessionToken() {
  return localStorage.getItem(GUEST_CHAT_TOKEN_KEY);
}

export function setGuestChatSessionToken(token) {
  if (token) {
    localStorage.setItem(GUEST_CHAT_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(GUEST_CHAT_TOKEN_KEY);
  }
}

export async function createOrResumeGuestChat(payload = {}) {
  const existingToken = payload.guestSessionToken || getGuestChatSessionToken();
  const data = await apiFetch("/api/chat/guest/session", {
    method: "POST",
    skipAuth: true,
    body: {
      ...payload,
      ...(existingToken ? { guestSessionToken: existingToken } : {}),
    },
  });

  if (data?.conversation?.guestSessionToken) {
    setGuestChatSessionToken(data.conversation.guestSessionToken);
  }

  return data;
}

export async function getGuestChatCurrent(sessionToken = getGuestChatSessionToken()) {
  if (!sessionToken) return null;
  return apiFetch("/api/chat/guest/conversations/current", {
    skipAuth: true,
    headers: { "X-Guest-Session-Token": sessionToken },
  });
}

export async function sendGuestChatMessageRest(content, sessionToken = getGuestChatSessionToken()) {
  return apiFetch("/api/chat/guest/messages", {
    method: "POST",
    skipAuth: true,
    headers: { "X-Guest-Session-Token": sessionToken },
    body: { content },
  });
}

export async function markGuestChatReadRest(sessionToken = getGuestChatSessionToken()) {
  if (!sessionToken) return null;
  return apiFetch("/api/chat/guest/read", {
    method: "POST",
    skipAuth: true,
    headers: { "X-Guest-Session-Token": sessionToken },
  });
}

// Staff Inbox APIs
export async function getStaffConversations({ status = "ALL", search = "" } = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  const qs = params.toString();
  return apiFetch(`/api/chat/staff/conversations${qs ? `?${qs}` : ""}`);
}

export async function getStaffUnreadCount() {
  return apiFetch("/api/chat/staff/unread-count");
}

export async function getStaffConversationDetail(id) {
  return apiFetch(`/api/chat/staff/conversations/${id}`);
}

export async function sendStaffChatMessageRest(id, content) {
  return apiFetch(`/api/chat/staff/conversations/${id}/messages`, {
    method: "POST",
    body: { content },
  });
}

export async function markStaffChatReadRest(id) {
  return apiFetch(`/api/chat/staff/conversations/${id}/read`, {
    method: "POST",
  });
}

export async function updateStaffConversationStatus(id, status) {
  return apiFetch(`/api/chat/staff/conversations/${id}/status`, {
    method: "PATCH",
    body: { status },
  });
}
