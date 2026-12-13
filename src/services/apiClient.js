const TOKEN_STORAGE_KEY = "aurelia_house_auth_token";
const API_BASE = import.meta.env.VITE_API_URL || "";

let refreshPromise = null;

export function getAuthToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        setAuthToken(null);
        return null;
      }

      const data = await response.json().catch(() => ({}));
      const nextToken = data?.session?.access_token ?? null;
      setAuthToken(nextToken);
      return nextToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch(path, options = {}) {
  const { body, headers = {}, skipAuth = false, _retried = false, ...rest } = options;
  const token = getAuthToken();

  const requestHeaders = { ...headers };
  if (!skipAuth && token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let requestBody = body;
  if (body && !(body instanceof FormData) && typeof body === "object") {
    requestHeaders["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: "include",
    headers: requestHeaders,
    body: requestBody,
  });

  if (
    response.status === 401 &&
    !skipAuth &&
    !_retried &&
    !path.startsWith("/api/auth/login") &&
    !path.startsWith("/api/auth/refresh") &&
    !path.startsWith("/api/auth/logout")
  ) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      return apiFetch(path, {
        ...options,
        _retried: true,
      });
    }
  }

  if (response.status === 204) return null;

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload.error || payload.message || "Request failed");
    err.status = response.status;
    err.code = payload.code;
    throw err;
  }

  return payload;
}

export function buildListParams({ filter, sortBy, page, pageSize } = {}) {
  const params = new URLSearchParams();
  if (filter?.field && filter?.value !== undefined) {
    params.set("filterField", filter.field);
    params.set("filterValue", String(filter.value));
  }
  if (sortBy?.field) {
    params.set("sortBy", sortBy.field);
    if (sortBy.direction) params.set("direction", sortBy.direction);
  }
  if (page) {
    params.set("page", String(page));
    if (pageSize) params.set("pageSize", String(pageSize));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
