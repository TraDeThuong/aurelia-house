import crypto from "node:crypto";
import prisma from "../lib/prisma.js";
import { badRequest, conflict } from "../lib/errors.js";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function canonicalize(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`)
    .join(",")}}`;
}

export function hashRequestPayload(payload) {
  return crypto
    .createHash("sha256")
    .update(canonicalize(payload ?? {}))
    .digest("hex");
}

export function normalizeIdempotencyKey(rawHeader) {
  if (rawHeader === undefined || rawHeader === null || rawHeader === "") {
    return null;
  }
  const key = String(rawHeader).trim();
  if (!key) return null;
  if (key.length > 128) {
    throw badRequest(
      "Idempotency-Key must not exceed 128 characters",
      "INVALID_IDEMPOTENCY_KEY",
    );
  }
  return key;
}

export async function findIdempotentReplay({ key, method, path, requestHash }) {
  if (!key) return null;

  const existing = await prisma.idempotencyRecord.findUnique({
    where: {
      key_method_path: { key, method, path },
    },
  });

  if (!existing) return null;

  if (existing.expiresAt <= new Date()) {
    await prisma.idempotencyRecord
      .delete({ where: { id: existing.id } })
      .catch(() => {});
    return null;
  }

  if (existing.requestHash !== requestHash) {
    throw conflict(
      "Idempotency-Key was already used with a different request payload",
      "IDEMPOTENCY_KEY_REUSED",
    );
  }

  return {
    replayed: true,
    statusCode: existing.statusCode,
    body: existing.responseBody,
  };
}

export async function saveIdempotencyRecord(
  tx,
  { key, method, path, requestHash, statusCode, responseBody, ttlMs = DEFAULT_TTL_MS },
) {
  if (!key) return;

  await tx.idempotencyRecord.create({
    data: {
      key,
      method,
      path,
      requestHash,
      statusCode,
      responseBody,
      expiresAt: new Date(Date.now() + ttlMs),
    },
  });
}

export async function executeWithIdempotency({
  idempotencyKey,
  method,
  path,
  payload,
  handler,
}) {
  const key = normalizeIdempotencyKey(idempotencyKey);
  if (!key) {
    const result = await handler(null);
    return { replayed: false, ...result };
  }

  const requestHash = hashRequestPayload(payload);
  const existingReplay = await findIdempotentReplay({
    key,
    method,
    path,
    requestHash,
  });
  if (existingReplay) {
    return existingReplay;
  }

  try {
    const result = await handler({ key, method, path, requestHash });
    return { replayed: false, ...result };
  } catch (err) {
    // Handle concurrent duplicate request with the exact same Idempotency-Key
    // that passed the initial lookup before the winning request committed.
    if (err?.code === "P2002") {
      const concurrentReplay = await findIdempotentReplay({
        key,
        method,
        path,
        requestHash,
      });
      if (concurrentReplay) {
        return concurrentReplay;
      }
    }
    throw err;
  }
}
