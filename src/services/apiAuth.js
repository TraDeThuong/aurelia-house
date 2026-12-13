import { apiFetch, getAuthToken, setAuthToken } from "./apiClient";

export async function signup({ fullName, email, password, role, jobTitle, department }) {
  if (!email || !password) throw new Error("Email and password are required");

  return apiFetch("/api/auth/signup", {
    method: "POST",
    body: { fullName, email, password, role, jobTitle, department },
  });
}

export async function Login({ email, password }) {
  const data = await apiFetch("/api/auth/login", {
    method: "POST",
    skipAuth: true,
    body: { email, password },
  });

  setAuthToken(data?.session?.access_token);
  return data;
}

/*
    Verifies the current session and fetches the authenticated user.
    Returns the user object if authenticated, or null if not.
 */
export async function getCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const data = await apiFetch("/api/auth/me");
    return data?.user ?? null;
  } catch {
    setAuthToken(null);
    return null;
  }
}

export async function logout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST", skipAuth: true });
  } finally {
    setAuthToken(null);
  }
}

export async function updateCurrentUser({ password, fullName, avatar }) {
  let result;
  if (avatar instanceof File) {
    const formData = new FormData();
    if (fullName) formData.append("fullName", fullName);
    if (password) formData.append("password", password);
    formData.append("avatar", avatar);

    result = await apiFetch("/api/auth/me", {
      method: "PATCH",
      body: formData,
    });
  } else {
    result = await apiFetch("/api/auth/me", {
      method: "PATCH",
      body: {
        ...(fullName ? { fullName } : {}),
        ...(password ? { password } : {}),
      },
    });
  }

  if (result?.session?.access_token) {
    setAuthToken(result.session.access_token);
  }

  return result;
}
