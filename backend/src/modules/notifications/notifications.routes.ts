import { Router } from "express";
import prisma from "../../config/prisma";
import { ok, page, paged, param } from "../../lib/http";
import { authenticate } from "../../middleware/authenticate";

// Mounted behind authenticate (see app.ts).
const router = Router();

router.get("/me/notifications", async (req, res) => {
  const { limit, cursor } = page(req.query);
  const rows = await prisma.notification.findMany({
    where: { userId: req.auth!.userId, ...(req.query.unread === "true" ? { readAt: null } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const unread = await prisma.notification.count({ where: { userId: req.auth!.userId, readAt: null } });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { notifications: items, unread }, 200, { nextCursor });
});

router.post("/me/notifications/:id/read", async (req, res) => {
  await prisma.notification.updateMany({ where: { id: param(req, "id"), userId: req.auth!.userId, readAt: null }, data: { readAt: new Date() } });
  ok(res, { read: true });
});

router.post("/me/notifications/read-all", async (req, res) => {
  const r = await prisma.notification.updateMany({ where: { userId: req.auth!.userId, readAt: null }, data: { readAt: new Date() } });
  ok(res, { read: r.count });
});

export default router;
