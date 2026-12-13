import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";
import { forbidden, unauthorized } from "../lib/errors.js";

export const REFRESH_COOKIE_NAME = "wild_oasis_refresh_token";

export function getJwtSecret() {
  return process.env.JWT_SECRET || "wild-oasis-dev-secret-change-me";
}

export function getAccessTokenExpiresIn() {
  return process.env.ACCESS_TOKEN_EXPIRES_IN || "15m";
}

export function getRefreshTokenTtlMs() {
  const days = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 7;
  return safeDays * 24 * 60 * 60 * 1000;
}

export function hashRefreshToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

export function signAccessToken(userOrId, role = undefined) {
  const userId = typeof userOrId === "object" && userOrId !== null ? userOrId.id : userOrId;
  const userRole =
    typeof userOrId === "object" && userOrId !== null ? userOrId.role : role;

  const payload = {
    sub: userId,
    ...(userRole ? { role: userRole } : {}),
    type: "access",
    jti: crypto.randomUUID(),
  };

  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: getAccessTokenExpiresIn(),
  });
}

function getCookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
  };
}

export function setRefreshCookie(res, rawToken, ttlMs = getRefreshTokenTtlMs()) {
  if (!res?.cookie) return;
  res.cookie(REFRESH_COOKIE_NAME, rawToken, getCookieOptions(ttlMs));
}

export function clearRefreshCookie(res) {
  if (!res?.clearCookie) return;
  res.clearCookie(REFRESH_COOKIE_NAME, getCookieOptions());
}

export async function issueSessionTokens({ user, req, res }) {
  const rawRefreshToken = crypto.randomBytes(48).toString("hex");
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const familyId = crypto.randomUUID();
  const ttlMs = getRefreshTokenTtlMs();
  const expiresAt = new Date(Date.now() + ttlMs);

  await prisma.refreshToken.create({
    data: {
      userID: user.id,
      tokenHash,
      familyId,
      expiresAt,
      userAgent: req?.get?.("user-agent")?.slice(0, 255) || null,
      ipAddress: req?.ip?.slice(0, 64) || null,
    },
  });

  setRefreshCookie(res, rawRefreshToken, ttlMs);

  return {
    accessToken: signAccessToken(user),
    expiresIn: getAccessTokenExpiresIn(),
  };
}

export async function rotateRefreshToken({ rawRefreshToken, req, res }) {
  if (!rawRefreshToken) {
    throw unauthorized("Refresh token is missing", "REFRESH_TOKEN_MISSING");
  }

  const currentHash = hashRefreshToken(rawRefreshToken);
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: currentHash },
    include: { user: true },
  });

  if (!record) {
    clearRefreshCookie(res);
    throw unauthorized("Invalid refresh token", "REFRESH_TOKEN_INVALID");
  }

  if (record.revokedAt) {
    // Reuse detected: invalidate the entire token family immediately
    await prisma.refreshToken.updateMany({
      where: { familyId: record.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearRefreshCookie(res);
    throw unauthorized(
      "Refresh token reuse detected. Session revoked.",
      "TOKEN_REUSE_DETECTED",
    );
  }

  if (record.expiresAt <= new Date()) {
    clearRefreshCookie(res);
    throw unauthorized("Refresh token expired", "REFRESH_TOKEN_EXPIRED");
  }

  if (!record.user || !record.user.isActive) {
    await prisma.refreshToken.updateMany({
      where: { familyId: record.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearRefreshCookie(res);
    throw forbidden(
      "Account is deactivated. Please contact an administrator.",
      "ACCOUNT_INACTIVE",
    );
  }

  const nextRawToken = crypto.randomBytes(48).toString("hex");
  const nextHash = hashRefreshToken(nextRawToken);
  const ttlMs = getRefreshTokenTtlMs();
  const nextExpiresAt = new Date(Date.now() + ttlMs);

  const rotated = await prisma.$transaction(async (tx) => {
    const revokeResult = await tx.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: {
        revokedAt: new Date(),
        replacedBy: nextHash,
      },
    });

    if (revokeResult.count === 0) {
      await tx.refreshToken.updateMany({
        where: { familyId: record.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return false;
    }

    await tx.refreshToken.create({
      data: {
        userID: record.user.id,
        tokenHash: nextHash,
        familyId: record.familyId,
        expiresAt: nextExpiresAt,
        userAgent: req?.get?.("user-agent")?.slice(0, 255) || null,
        ipAddress: req?.ip?.slice(0, 64) || null,
      },
    });
    return true;
  });

  if (!rotated) {
    clearRefreshCookie(res);
    throw unauthorized(
      "Refresh token reuse detected. Session revoked.",
      "TOKEN_REUSE_DETECTED",
    );
  }

  setRefreshCookie(res, nextRawToken, ttlMs);

  return {
    user: record.user,
    accessToken: signAccessToken(record.user),
    expiresIn: getAccessTokenExpiresIn(),
  };
}

export async function revokeRefreshToken(rawRefreshToken, res) {
  try {
    if (rawRefreshToken) {
      const tokenHash = hashRefreshToken(rawRefreshToken);
      const record = await prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (record) {
        await prisma.refreshToken.updateMany({
          where: { familyId: record.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }
  } finally {
    clearRefreshCookie(res);
  }
}

export async function revokeAllUserRefreshTokens(userId) {
  await prisma.refreshToken.updateMany({
    where: { userID: userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
