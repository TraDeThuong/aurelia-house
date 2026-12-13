import { Router } from "express";
import prisma from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { revokeAllUserRefreshTokens } from "../services/tokenService.js";
import { updateUserSchema } from "../validators/userSchemas.js";
import { parseWithSchema } from "../validators/validate.js";

const router = Router();

function serializeStaff(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatar: user.avatar || "",
    role: user.role,
    jobTitle: user.jobTitle || "Staff",
    department: user.department || "Operations",
    isActive: user.isActive ?? true,
    created_at: user.created_at,
  };
}

router.get("/", requireAuth, requireRole("ADMIN", "MANAGER"), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { created_at: "asc" },
    });

    const data = users.map(serializeStaff);
    const departments = [...new Set(data.map((u) => u.department).filter(Boolean))];

    res.json({
      data,
      summary: {
        total: data.length,
        active: data.filter((u) => u.isActive).length,
        inactive: data.filter((u) => !u.isActive).length,
        departmentsCount: departments.length,
        departments,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid staff id" });
    }

    const parsed = parseWithSchema(updateUserSchema, req.body);

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Staff member not found" });
    }

    if (id === req.user.id && parsed.isActive === false) {
      return res.status(400).json({ error: "You cannot deactivate your own account" });
    }
    if (id === req.user.id && parsed.role && parsed.role !== "ADMIN") {
      return res.status(400).json({ error: "You cannot downgrade your own administrator role" });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: parsed,
    });

    if (
      parsed.isActive === false ||
      (parsed.role !== undefined && parsed.role !== existing.role)
    ) {
      await revokeAllUserRefreshTokens(id);
    }

    res.json(serializeStaff(updated));
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid staff id" });
    }

    if (id === req.user.id) {
      return res.status(400).json({ error: "You cannot delete your own account" });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Staff member not found" });
    }

    await prisma.user.delete({ where: { id } });
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;
