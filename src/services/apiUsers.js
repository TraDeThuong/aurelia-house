import { apiFetch } from "./apiClient";

export async function getUsers() {
  return apiFetch("/api/users");
}

export async function updateUser(id, data) {
  return apiFetch(`/api/users/${id}`, {
    method: "PATCH",
    body: data,
  });
}

export async function deleteUser(id) {
  return apiFetch(`/api/users/${id}`, {
    method: "DELETE",
  });
}
