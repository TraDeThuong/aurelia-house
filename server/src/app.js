import crypto from "node:crypto";
import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import multer from "multer";
import swaggerUi from "swagger-ui-express";
import { openApiSpec } from "./docs/openapi.js";
import prisma from "./lib/prisma.js";
import { UPLOADS_ROOT } from "./middleware/upload.js";
import { apiRateLimiter } from "./middleware/rateLimiters.js";
import { isRedisHealthy } from "./lib/redis.js";
import authRouter from "./routes/auth.js";
import usersRouter from "./routes/users.js";
import cabinsRouter from "./routes/cabins.js";
import guestsRouter from "./routes/guests.js";
import bookingsRouter from "./routes/bookings.js";
import settingsRouter from "./routes/settings.js";
import seedRouter from "./routes/seed.js";
import publicRouter from "./routes/public.js";
import paymentsRouter from "./routes/payments.js";
import chatRouter from "./routes/chat.js";
import aiRouter from "./routes/ai.js";

const app = express();

app.use((req, res, next) => {
  const requestId = req.get("X-Request-Id") || crypto.randomUUID();
  req.id = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
});

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false,
  }),
);

app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use("/uploads", express.static(UPLOADS_ROOT));

app.get("/api/health", async (_req, res) => {
  let mysqlConnected = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    mysqlConnected = true;
  } catch {
    mysqlConnected = false;
  }

  const redisConnected = await isRedisHealthy();
  const statusCode = mysqlConnected ? 200 : 503;

  res.status(statusCode).json({
    ok: mysqlConnected,
    database: mysqlConnected ? "connected" : "disconnected",
    redis: redisConnected ? "connected" : "disconnected",
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get("/api/openapi.json", (_req, res) => {
  res.json(openApiSpec);
});
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.use("/api", apiRateLimiter);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/cabins", cabinsRouter);
app.use("/api/guests", guestsRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/seed", seedRouter);
app.use("/api/public", publicRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/ai", aiRouter);

app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds 10MB limit"
        : err.message;
    return res.status(400).json({
      error: message,
      code: err.code || "UPLOAD_ERROR",
      requestId: req.id,
    });
  }

  if (!err.status || err.status >= 500) {
    console.error(`[${req.id || "no-req-id"}]`, err);
  }
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
    requestId: req.id,
    ...(err.code ? { code: err.code } : {}),
    ...(err.details ? { details: err.details } : {}),
  });
});

export default app;
