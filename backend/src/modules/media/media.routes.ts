import express, { Router } from "express";
import { z } from "zod";
import prisma from "../../config/prisma";
import { actorOf, audit } from "../../lib/audit";
import { notFound } from "../../lib/errors";
import { ok, parse, param } from "../../lib/http";
import { authenticate } from "../../middleware/authenticate";
import { verifyAccessToken } from "../auth/session";
import { allows, requireOrg } from "../organisations/policy";
import * as media from "./media.service";

const router = Router();

router.post("/media/uploads", authenticate, async (req, res) => {
  const body = parse(z.object({
    purpose: z.enum(["POSTER", "BANNER", "GALLERY", "LOGO", "KYC"]),
    orgId: z.string().min(1),
    mime: z.string().min(3).max(100),
    bytes: z.number().int().positive(),
  }).strict(), req.body);
  await requireOrg(req, body.orgId, body.purpose === "KYC" ? "kyc.edit" : "media.upload");
  const m = await media.createUpload({ ...body, ownerId: req.auth!.userId });
  ok(res, { mediaId: m.id, upload: { method: "PUT", url: `/api/v1/media/${m.id}/content`, headers: { "Content-Type": m.mime } } }, 201);
});

router.put(
  "/media/:id/content",
  authenticate,
  express.raw({ type: () => true, limit: "16mb" }),
  async (req, res) => {
    const m = await media.putContent(param(req, "id"), req.auth!.userId, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
    ok(res, { media: media.publicMedia(m) });
  },
);

router.get("/media/:id", async (req, res) => {
  const m = await prisma.media.findUnique({ where: { id: param(req, "id") } });
  if (!m || m.isPrivate) throw notFound("Media");
  ok(res, { media: media.publicMedia(m) });
});

// Public images are served to anyone. Private (KYC) files only to the organisation's
// owners and finance members, or to admins, and every admin view is audit-logged.
router.get("/media/:id/content", async (req, res) => {
  const m = await prisma.media.findUnique({ where: { id: param(req, "id") } });
  if (!m || m.status !== "READY") throw notFound("Media");
  if (m.isPrivate) {
    const claims = verifyAccessToken((req.header("authorization") ?? "").replace(/^Bearer /, ""));
    if (!claims) throw notFound("Media");
    const user = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || user.status !== "ACTIVE" || user.tokenVersion !== claims.tv) throw notFound("Media");
    const isAdmin = user.role === "ADMIN" && !!user.adminRole && user.adminRole !== "FINANCE";
    const member = m.orgId
      ? await prisma.organisationMember.findUnique({ where: { orgId_userId: { orgId: m.orgId, userId: user.id } } })
      : null;
    const isOrgViewer = member?.status === "ACTIVE" && allows(member.role, "kyc.edit");
    if (!isAdmin && !isOrgViewer) throw notFound("Media");
    if (isAdmin) {
      req.auth = { userId: user.id, role: user.role, adminRole: user.adminRole, tokenVersion: user.tokenVersion };
      await audit(prisma, actorOf(req), { action: "kyc.viewed", subjectType: "Media", subjectId: m.id, orgId: m.orgId });
    }
    res.setHeader("Cache-Control", "private, no-store");
  } else {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
  res.setHeader("Content-Type", m.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", m.mime === "application/pdf" ? "inline" : "inline");
  res.send(await media.storage.get(m.key));
});

export default router;
