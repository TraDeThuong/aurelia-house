export const ROLES = ["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPING"];

export const ROLE_LABELS = {
  ADMIN: "Administrator",
  MANAGER: "Resort Manager",
  RECEPTIONIST: "Receptionist",
  HOUSEKEEPING: "Housekeeping",
};

export const ROLE_TAG_COLORS = {
  ADMIN: "indigo",
  MANAGER: "blue",
  RECEPTIONIST: "green",
  HOUSEKEEPING: "yellow",
};

export const PERMISSIONS = {
  "nav:dashboard": ["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPING"],
  "nav:bookings": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "nav:cabins": ["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPING"],
  "nav:guests": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "nav:users": ["ADMIN", "MANAGER"],
  "nav:settings": ["ADMIN", "MANAGER"],
  "nav:inbox": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "nav:copilot": ["ADMIN", "MANAGER", "RECEPTIONIST"],

  "chat:manage": ["ADMIN", "MANAGER", "RECEPTIONIST"],

  "bookings:view": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "bookings:create": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "bookings:mutate": ["ADMIN", "MANAGER", "RECEPTIONIST"],
  "bookings:delete": ["ADMIN", "MANAGER"],

  "cabins:create": ["ADMIN", "MANAGER"],
  "cabins:edit": ["ADMIN", "MANAGER"],
  "cabins:delete": ["ADMIN"],

  "guests:view": ["ADMIN", "MANAGER", "RECEPTIONIST"],

  "staff:view": ["ADMIN", "MANAGER"],
  "staff:manage": ["ADMIN"],

  "settings:edit": ["ADMIN", "MANAGER"],

  "dashboard:revenue": ["ADMIN", "MANAGER", "RECEPTIONIST"],
};

export function isValidRole(role) {
  return typeof role === "string" && ROLES.includes(role);
}

export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  const allowedRoles = PERMISSIONS[permission];
  if (!allowedRoles) return false;
  return allowedRoles.includes(role);
}
