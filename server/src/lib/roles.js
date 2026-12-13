export const ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPING"];

export const ROLE_SET = new Set(ROLES);

export const ROLE_LABELS = {
  ADMIN: "Administrator",
  MANAGER: "Resort Manager",
  RECEPTIONIST: "Receptionist",
  HOUSEKEEPING: "Housekeeping",
};

export function isValidRole(role) {
  return typeof role === "string" && ROLE_SET.has(role);
}

export function hasRole(user, allowedRoles = []) {
  if (!user || !user.role) return false;
  return allowedRoles.includes(user.role);
}
