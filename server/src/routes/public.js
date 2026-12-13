import { Router } from "express";
import {
  publicBookingRateLimiter,
  publicLookupRateLimiter,
} from "../middleware/rateLimiters.js";
import {
  createOrGetPublicPaymentIntent,
  createPublicBooking,
  getPublicAvailability,
  getPublicPortalInfo,
  getPublicQuote,
  lookupPublicBooking,
  triggerSandboxPayment,
} from "../services/publicBookingService.js";

const router = Router();

router.get("/portal-info", async (_req, res, next) => {
  try {
    const info = await getPublicPortalInfo();
    res.json(info);
  } catch (err) {
    next(err);
  }
});

router.get("/availability", async (req, res, next) => {
  try {
    const data = await getPublicAvailability(req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/quote", async (req, res, next) => {
  try {
    const quote = await getPublicQuote(req.query);
    res.json(quote);
  } catch (err) {
    next(err);
  }
});

router.post("/bookings", publicBookingRateLimiter, async (req, res, next) => {
  try {
    const result = await createPublicBooking({
      rawBody: req.body,
      idempotencyKey: req.get("Idempotency-Key"),
      method: req.method,
      path: req.originalUrl.split("?")[0],
    });
    if (result.replayed) {
      res.setHeader("X-Idempotent-Replay", "true");
    }
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.get("/bookings/lookup", publicLookupRateLimiter, async (req, res, next) => {
  try {
    const data = await lookupPublicBooking(req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/bookings/:bookingCode/payment-intent",
  publicBookingRateLimiter,
  async (req, res, next) => {
    try {
      const data = await createOrGetPublicPaymentIntent({
        bookingCode: req.params.bookingCode,
        rawBody: req.body,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/bookings/:bookingCode/sandbox-pay",
  publicBookingRateLimiter,
  async (req, res, next) => {
    try {
      const data = await triggerSandboxPayment({
        bookingCode: req.params.bookingCode,
        rawBody: req.body,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
