import { apiFetch } from "./apiClient";

export async function getSettings() {
  return apiFetch("/api/settings");
}

// We expect a newSetting object that looks like {setting: newValue}
export async function updateSetting(newSetting) {
  return apiFetch("/api/settings", {
    method: "PATCH",
    body: newSetting,
  });
}
