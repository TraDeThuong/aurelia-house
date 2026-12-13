import prisma from "../lib/prisma.js";

export async function pruneExpiredSecurityRecords({
  revokedRetentionDays = 7,
} = {}) {
  const now = new Date();
  const revokedCutoff = new Date(
    now.getTime() - Math.max(1, Number(revokedRetentionDays)) * 86400000,
  );

  const [deletedIdempotency, deletedRefreshTokens] = await Promise.all([
    prisma.idempotencyRecord.deleteMany({
      where: {
        expiresAt: { lte: now },
      },
    }),
    prisma.refreshToken.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: now } },
          { revokedAt: { lte: revokedCutoff } },
        ],
      },
    }),
  ]);

  return {
    deletedIdempotencyCount: deletedIdempotency.count,
    deletedRefreshTokensCount: deletedRefreshTokens.count,
  };
}
