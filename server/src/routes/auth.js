import { Router } from "express";
import bcrypt from "bcryptjs";
import prisma from "../lib/prisma.js";
import { formatAuthUser, requireAuth, requireRole } from "../middleware/auth.js";
import { loginRateLimiter, refreshRateLimiter } from "../middleware/rateLimiters.js";
import { createUploadMiddleware } from "../middleware/upload.js";
import {
  issueSessionTokens,
  REFRESH_COOKIE_NAME,
  revokeAllUserRefreshTokens,
  revokeRefreshToken,
  rotateRefreshToken,
} from "../services/tokenService.js";
import {
  loginSchema,
  signupSchema,
  updateMeSchema,
} from "../validators/authSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();
const uploadAvatar = createUploadMiddleware("avatars");

router.post("/signup", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const parsed = parseWithSchema(signupSchema, req.body);
    const normalizedEmail = parsed.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({
        error: "User already registered",
        code: "EMAIL_ALREADY_EXISTS",
      });
    }

    const passwordHash = await bcrypt.hash(parsed.password, 10);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: parsed.fullName,
        avatar: "",
        role: parsed.role,
        jobTitle: parsed.jobTitle,
        department: parsed.department,
        isActive: true,
      },
    });

    res.status(201).json({
      user: formatAuthUser(user),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/login", loginRateLimiter, async (req, res, next) => {
  try {
    const { email, password } = parseWithSchema(loginSchema, req.body);
    const normalizedEmail = email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return res.status(401).json({
        error: "Invalid login credentials",
        code: "INVALID_CREDENTIALS",
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({
        error: "Invalid login credentials",
        code: "INVALID_CREDENTIALS",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        error: "Account is deactivated. Please contact an administrator.",
        code: "ACCOUNT_INACTIVE",
      });
    }

    const { accessToken, expiresIn } = await issueSessionTokens({ user, req, res });
    res.json({
      user: formatAuthUser(user),
      session: {
        access_token: accessToken,
        expires_in: expiresIn,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/refresh", refreshRateLimiter, async (req, res, next) => {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { user, accessToken, expiresIn } = await rotateRefreshToken({
      rawRefreshToken,
      req,
      res,
    });

    res.json({
      user: formatAuthUser(user),
      session: {
        access_token: accessToken,
        expires_in: expiresIn,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: formatAuthUser(req.user) });
});

router.post("/logout", async (req, res, next) => {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await revokeRefreshToken(rawRefreshToken, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/me", requireAuth, uploadAvatar.single("avatar"), async (req, res, next) => {
  try {
    const rawPayload = {};
    if (req.body.fullName !== undefined && String(req.body.fullName).trim() !== "") {
      rawPayload.fullName = req.body.fullName;
    }
    if (req.body.password !== undefined && String(req.body.password).length > 0) {
      rawPayload.password = req.body.password;
    }

    const parsed = parseWithSchema(updateMeSchema, rawPayload);
    const updateData = {};

    if (parsed.fullName !== undefined) {
      updateData.fullName = parsed.fullName;
    }
    if (parsed.password !== undefined) {
      updateData.passwordHash = await bcrypt.hash(parsed.password, 10);
    }
    if (req.file) {
      updateData.avatar = `/uploads/avatars/${req.file.filename}`;
    }

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
    });

    let session;
    if (parsed.password !== undefined) {
      await revokeAllUserRefreshTokens(req.user.id);
      const tokens = await issueSessionTokens({ user: updated, req, res });
      session = {
        access_token: tokens.accessToken,
        expires_in: tokens.expiresIn,
      };
    }

    res.json({
      user: formatAuthUser(updated),
      ...(session ? { session } : {}),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
