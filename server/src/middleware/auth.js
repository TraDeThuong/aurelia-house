import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";
import { hasRole } from "../lib/roles.js";
import { getJwtSecret, signAccessToken } from "../services/tokenService.js";

export function signToken(userOrId, role) {
  return signAccessToken(userOrId, role);
}

export function formatAuthUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    created_at: user.created_at,
    user_metadata: {
      fullName: user.fullName,
      avatar: user.avatar || "",
      jobTitle: user.jobTitle || "Resort Manager",
      department: user.department || "Management",
      isActive: user.isActive ?? true,
    },
  };
}

export function extractBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
}

export async function verifyAuthToken(token) {
  if (!token) {
    const err = new Error("Not authenticated");
    err.status = 401;
    err.code = "UNAUTHORIZED";
    throw err;
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    const err = new Error("Session expired or invalid");
    err.status = 401;
    err.code = "TOKEN_INVALID";
    throw err;
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(userId)) {
    const err = new Error("Invalid session token");
    err.status = 401;
    err.code = "TOKEN_INVALID";
    throw err;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    const err = new Error("User not found");
    err.status = 401;
    err.code = "UNAUTHORIZED";
    throw err;
  }
  if (!user.isActive) {
    const err = new Error("User account is deactivated");
    err.status = 403;
    err.code = "ACCOUNT_INACTIVE";
    throw err;
  }

  return user;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    req.user = await verifyAuthToken(token);
    next();
  } catch (err) {
    return res.status(err.status || 401).json({
      error: err.message || "Session expired or invalid",
      ...(err.code ? { code: err.code } : {}),
    });
  }
}

export async function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = await verifyAuthToken(token);
  } catch {
    req.user = null;
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Not authenticated",
        code: "UNAUTHORIZED",
      });
    }

    if (!hasRole(req.user, allowedRoles)) {
      return res.status(403).json({
        error: "You do not have permission to perform this action",
        code: "FORBIDDEN_ROLE",
        requiredRoles: allowedRoles,
        userRole: req.user.role,
      });
    }

    return next();
  };
}
