import { Router } from "express";
import { verifyAndProcessPaymentWebhook } from "../services/paymentService.js";

const router = Router();

router.post("/webhook", async (req, res, next) => {
  try {
    const rawBody =
      req.rawBody && Buffer.isBuffer(req.rawBody)
        ? req.rawBody
        : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");

    const signatureHeader =
      req.get("X-Webhook-Signature") || req.get("X-Signature") || "";
    const idempotencyKeyHeader =
      req.get("Idempotency-Key") || req.get("X-Idempotency-Key") || null;

    const result = await verifyAndProcessPaymentWebhook({
      rawBody,
      signatureHeader,
      idempotencyKeyHeader,
    });

    if (result.replayed || result.body?.idempotentReplay) {
      res.setHeader("X-Idempotent-Replay", "true");
    }

    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

export default router;
