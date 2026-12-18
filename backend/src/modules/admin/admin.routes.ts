import { Router, type Request } from "express";
import { z } from "zod";
import type { Prisma, SubjectType } from "@prisma/client";
import prisma from "../../config/prisma";
import { actorOf, audit } from "../../lib/audit";
import { conflict, forbidden, invalidTransition, notFound } from "../../lib/errors";
import { ok, page, paged, parse, param } from "../../lib/http";
import { DEFAULTS, forgetSetting, type SettingKey } from "../../lib/settings";
import { enqueue } from "../../lib/outbox";
import { authenticate, requireAdmin } from "../../middleware/authenticate";
import { revokeAllSessions } from "../auth/auth.service";
import { forgetUser } from "../auth/session";
import * as engine from "../approvals/engine";
import { REASON_CODES } from "../approvals/reasons";
import { bumpCatalogue } from "../events/events.service";

const SUBJECTS = ["ORGANISATION", "VENUE", "SEAT_MAP", "EVENT_REVISION", "PERFORMANCE_BATCH", "EVENT_CANCELLATION", "COUPON", "PAYOUT_ACCOUNT", "PAYOUT"] as const;
const admin = (req: Request) => ({ ...actorOf(req), adminRole: req.auth!.adminRole });

const router = Router();
router.use(authenticate, requireAdmin());

// ----------------------------------------------------------------- dashboard
router.get("/dashboard", async (_req, res) => {
  const [byPriority, oldest, breached, orgs, pendingOrgs, published] = await Promise.all([
    prisma.approvalRequest.groupBy({ by: ["priority"], where: { status: { in: ["OPEN", "IN_REVIEW"] } }, _count: true }),
    prisma.approvalRequest.findFirst({ where: { status: { in: ["OPEN", "IN_REVIEW"] } }, orderBy: { submittedAt: "asc" }, select: { id: true, submittedAt: true, subjectType: true } }),
    prisma.approvalRequest.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] }, slaDueAt: { lt: new Date() } } }),
    prisma.organisation.count({ where: { status: "APPROVED" } }),
    prisma.organisation.count({ where: { status: "PENDING_REVIEW" } }),
    prisma.event.count({ where: { status: "PUBLISHED" } }),
  ]);
  ok(res, {
    queue: Object.fromEntries(byPriority.map((g) => [g.priority, g._count])),
    oldestWaiting: oldest,
    slaBreaches: breached,
    organisations: { approved: orgs, pending: pendingOrgs },
    publishedEvents: published,
  });
});

// ----------------------------------------------------------------- approval queue
router.get("/approvals", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  const q = parse(z.object({
    status: z.string().optional(),
    type: z.string().optional(),
    priority: z.string().optional(),
    assignee: z.string().optional(),
    orgId: z.string().optional(),
  }).passthrough(), req.query);
  const { limit, cursor } = page(req.query);
  const list = (v?: string) => (v ? v.split(",") : undefined);
  const where: Prisma.ApprovalRequestWhereInput = {
    status: { in: (list(q.status) ?? ["OPEN", "IN_REVIEW"]) as never[] },
    ...(q.type ? { subjectType: { in: list(q.type) as SubjectType[] } } : {}),
    ...(q.priority ? { priority: { in: list(q.priority) as never[] } } : {}),
    ...(q.assignee === "me" ? { assignedToId: req.auth!.userId } : q.assignee === "none" ? { assignedToId: null } : q.assignee ? { assignedToId: q.assignee } : {}),
    ...(q.orgId ? { orgId: q.orgId } : {}),
  };
  const rows = await prisma.approvalRequest.findMany({
    where,
    // Most urgent first, then the earliest due.
    orderBy: [{ priority: "desc" }, { slaDueAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true, subjectType: true, subjectId: true, round: true, status: true, priority: true, riskScore: true,
      submittedAt: true, slaDueAt: true, assignedToId: true, needsSecondApprover: true, version: true,
      org: { select: { id: true, displayName: true, trustTier: true } },
    },
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { approvals: items.map((r) => ({ ...r, overdue: r.slaDueAt < new Date() })) }, 200, { nextCursor });
});

router.get("/approvals/:id", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  const r = await prisma.approvalRequest.findUnique({
    where: { id: param(req, "id") },
    include: {
      decisions: { orderBy: { createdAt: "asc" }, include: { reviewer: { select: { id: true, name: true } } } },
      comments: { orderBy: { createdAt: "asc" } },
      submittedBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true } },
      org: { select: { id: true, displayName: true, legalName: true, status: true, trustTier: true, createdAt: true } },
    },
  });
  if (!r) throw notFound("Approval request");
  const [history, rounds] = await Promise.all([
    prisma.approvalRequest.groupBy({ by: ["status"], where: { orgId: r.orgId, id: { not: r.id } }, _count: true }),
    prisma.approvalRequest.findMany({ where: { subjectType: r.subjectType, subjectId: r.subjectId, id: { not: r.id } }, orderBy: { round: "asc" }, select: { id: true, round: true, status: true, decidedAt: true } }),
  ]);
  ok(res, {
    approval: r,
    organisationHistory: Object.fromEntries(history.map((h) => [h.status, h._count])),
    earlierRounds: rounds,
    reasonCodes: REASON_CODES,
  });
});

router.post("/approvals/:id/claim", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  ok(res, { approval: await engine.claim(param(req, "id"), admin(req)) });
});

router.post("/approvals/:id/release", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  ok(res, { approval: await engine.release(param(req, "id"), admin(req)) });
});

router.post("/approvals/:id/assign", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can assign reviews");
  const { userId } = parse(z.object({ userId: z.string().min(1) }).strict(), req.body);
  ok(res, { approval: await engine.assign(param(req, "id"), userId, admin(req)) });
});

router.post("/approvals/:id/comments", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  const r = await prisma.approvalRequest.findUnique({ where: { id: param(req, "id") } });
  if (!r) throw notFound("Approval request");
  const body = parse(z.object({
    body: z.string().trim().min(1).max(4000),
    field: z.string().max(100).optional(),
    visibility: z.enum(["ORGANISER", "INTERNAL"]).default("ORGANISER"),
  }).strict(), req.body);
  const c = await prisma.reviewComment.create({ data: { requestId: r.id, authorId: req.auth!.userId, ...body } });
  if (c.visibility === "ORGANISER") await enqueue(prisma, "approval.comment", { requestId: r.id, orgId: r.orgId });
  ok(res, { comment: c }, 201);
});

router.post("/approvals/:id/decision", requireAdmin("REVIEWER", "FINANCE"), async (req, res) => {
  const body = parse(z.object({
    decision: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES", "ESCALATE"]),
    reasonCodes: z.array(z.enum(REASON_CODES)).max(10).default([]),
    note: z.string().trim().max(4000).nullable().optional(),
    checklist: z.record(z.string(), z.boolean()).nullable().optional(),
    version: z.number().int().min(0),
  }).strict(), req.body);
  const r = await engine.decide(param(req, "id"), admin(req), body);
  ok(res, { approval: r.request, awaitingSecondApprover: r.awaitingSecondApprover });
});

// ----------------------------------------------------------------- organisations
router.get("/organisations", async (req, res) => {
  const { limit, cursor } = page(req.query);
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status.split(",") : undefined;
  const rows = await prisma.organisation.findMany({
    where: {
      ...(status ? { status: { in: status as never[] } } : {}),
      ...(q ? { OR: [{ displayName: { contains: q, mode: "insensitive" } }, { legalName: { contains: q, mode: "insensitive" } }, { contactEmail: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, displayName: true, legalName: true, status: true, trustTier: true, cityId: true, createdAt: true, _count: { select: { events: true, venues: true } } },
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { organisations: items }, 200, { nextCursor });
});

router.get("/organisations/:id", async (req, res) => {
  const org = await prisma.organisation.findUnique({
    where: { id: param(req, "id") },
    include: {
      members: { where: { status: "ACTIVE" }, include: { user: { select: { id: true, name: true, email: true } } } },
      documents: true,
      venues: { select: { id: true, name: true, status: true, cityId: true } },
      events: { orderBy: { createdAt: "desc" }, take: 50, select: { id: true, status: true, category: true, liveRevision: { select: { title: true } } } },
      payoutAccounts: { select: { id: true, holderName: true, bankName: true, accountLast4: true, ifsc: true, isPrimary: true, verifiedAt: true } },
    },
  });
  if (!org) throw notFound("Organisation");
  ok(res, { organisation: org });
});

router.post("/organisations/:id/suspend", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can suspend an organisation");
  const { reason } = parse(z.object({ reason: z.string().trim().min(10).max(2000) }).strict(), req.body);
  await prisma.$transaction(async (tx) => {
    const moved = await tx.organisation.updateMany({ where: { id: param(req, "id"), status: "APPROVED" }, data: { status: "SUSPENDED", suspendedReason: reason, version: { increment: 1 } } });
    if (!moved.count) throw conflict("INVALID_TRANSITION", "Only an approved organisation can be suspended");
    await tx.event.updateMany({ where: { orgId: param(req, "id"), status: { in: ["PUBLISHED", "SALES_PAUSED", "APPROVED"] } }, data: { status: "SUSPENDED" } });
    await audit(tx, actorOf(req), { action: "organisation.suspended", subjectType: "Organisation", subjectId: param(req, "id"), orgId: param(req, "id"), reason });
    await enqueue(tx, "org.suspended", { orgId: param(req, "id"), reason });
    await bumpCatalogue(tx);
  });
  ok(res, { status: "SUSPENDED" });
});

router.post("/organisations/:id/reinstate", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can reinstate an organisation");
  await prisma.$transaction(async (tx) => {
    const moved = await tx.organisation.updateMany({ where: { id: param(req, "id"), status: "SUSPENDED" }, data: { status: "APPROVED", suspendedReason: null, version: { increment: 1 } } });
    if (!moved.count) throw conflict("INVALID_TRANSITION", "The organisation is not suspended");
    // Events come back to where they would be; each is re-checked by its own state.
    const evts = await tx.event.findMany({ where: { orgId: param(req, "id"), status: "SUSPENDED" } });
    for (const e of evts) await tx.event.update({ where: { id: e.id }, data: { status: e.publishedAt ? "PUBLISHED" : "APPROVED" } });
    await audit(tx, actorOf(req), { action: "organisation.reinstated", subjectType: "Organisation", subjectId: param(req, "id"), orgId: param(req, "id") });
    await bumpCatalogue(tx);
  });
  ok(res, { status: "APPROVED" });
});

router.patch("/organisations/:id/commercials", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can change commission or trust tier");
  const body = parse(z.object({
    commissionBps: z.number().int().min(0).max(5000).optional(),
    trustTier: z.enum(["NEW", "VERIFIED", "TRUSTED"]).optional(),
    payoutHoldDays: z.number().int().min(0).max(90).optional(),
  }).strict(), req.body);
  const before = await prisma.organisation.findUnique({ where: { id: param(req, "id") }, select: { commissionBps: true, trustTier: true, payoutHoldDays: true } });
  if (!before) throw notFound("Organisation");
  const org = await prisma.organisation.update({ where: { id: param(req, "id") }, data: { ...body, version: { increment: 1 } } });
  await audit(prisma, actorOf(req), { action: "organisation.commercials_changed", subjectType: "Organisation", subjectId: org.id, orgId: org.id, before, after: body });
  ok(res, { organisation: { id: org.id, commissionBps: org.commissionBps, trustTier: org.trustTier, payoutHoldDays: org.payoutHoldDays } });
});

router.post("/kyc-documents/:id/:verdict", requireAdmin("REVIEWER"), async (req, res) => {
  const verdict = param(req, "verdict");
  if (verdict !== "verify" && verdict !== "reject") throw notFound("Route");
  const { note } = parse(z.object({ note: z.string().trim().max(1000).optional() }).strict(), req.body ?? {});
  const doc = await prisma.kycDocument.findUnique({ where: { id: param(req, "id") } });
  if (!doc) throw notFound("Document");
  const next = await prisma.kycDocument.update({
    where: { id: doc.id },
    data: { status: verdict === "verify" ? "VERIFIED" : "REJECTED", reviewedById: req.auth!.userId, reviewedAt: new Date(), note: note ?? null },
  });
  await audit(prisma, actorOf(req), { action: `kyc.${verdict === "verify" ? "verified" : "rejected"}`, subjectType: "KycDocument", subjectId: doc.id, orgId: doc.orgId, reason: note });
  ok(res, { document: next });
});

// ----------------------------------------------------------------- events oversight
router.get("/events", async (req, res) => {
  const { limit, cursor } = page(req.query);
  const status = typeof req.query.status === "string" ? req.query.status.split(",") : undefined;
  const rows = await prisma.event.findMany({
    where: status ? { status: { in: status as never[] } } : {},
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { liveRevision: { select: { title: true } }, org: { select: { id: true, displayName: true } } },
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { events: items }, 200, { nextCursor });
});

router.post("/events/:id/suspend", requireAdmin("REVIEWER"), async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(10).max(2000) }).strict(), req.body);
  const e = await prisma.event.findUnique({ where: { id: param(req, "id") } });
  if (!e) throw notFound("Event");
  if (!["PUBLISHED", "SALES_PAUSED", "APPROVED", "IN_REVIEW", "CHANGES_REQUESTED"].includes(e.status)) throw invalidTransition(e.status, "suspend");
  await prisma.$transaction(async (tx) => {
    await tx.event.update({ where: { id: e.id }, data: { status: "SUSPENDED", version: { increment: 1 } } });
    await audit(tx, actorOf(req), { action: "event.suspended", subjectType: "Event", subjectId: e.id, orgId: e.orgId, reason, before: { status: e.status } });
    await enqueue(tx, "event.suspended", { eventId: e.id, orgId: e.orgId, reason });
    await bumpCatalogue(tx);
  });
  ok(res, { status: "SUSPENDED" });
});

router.post("/events/:id/unsuspend", requireAdmin("REVIEWER"), async (req, res) => {
  const e = await prisma.event.findUnique({ where: { id: param(req, "id") } });
  if (!e) throw notFound("Event");
  if (e.status !== "SUSPENDED") throw invalidTransition(e.status, "unsuspend");
  const status = e.publishedAt ? "PUBLISHED" : e.liveRevisionId ? "APPROVED" : "DRAFT";
  await prisma.$transaction(async (tx) => {
    await tx.event.update({ where: { id: e.id }, data: { status, version: { increment: 1 } } });
    await audit(tx, actorOf(req), { action: "event.unsuspended", subjectType: "Event", subjectId: e.id, orgId: e.orgId, after: { status } });
    await bumpCatalogue(tx);
  });
  ok(res, { status });
});

// ----------------------------------------------------------------- users and roles
router.patch("/users/:id", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can change roles");
  const body = parse(z.object({
    role: z.enum(["USER", "ADMIN"]).optional(),
    adminRole: z.enum(["SUPER_ADMIN", "REVIEWER", "FINANCE", "SUPPORT"]).nullable().optional(),
    status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  }).strict(), req.body);
  if (param(req, "id") === req.auth!.userId) throw forbidden("FORBIDDEN", "You cannot change your own role or status");
  if (param(req, "id") === "system-auto-approver") throw forbidden("FORBIDDEN", "The system reviewer cannot be changed");
  const before = await prisma.user.findUnique({ where: { id: param(req, "id") }, select: { role: true, adminRole: true, status: true } });
  if (!before) throw notFound("User");
  const role = body.role ?? before.role;
  const data = { ...body, adminRole: role === "ADMIN" ? (body.adminRole ?? before.adminRole ?? "SUPPORT") : null };
  const user = await prisma.user.update({ where: { id: param(req, "id") }, data, select: { id: true, name: true, email: true, role: true, adminRole: true, status: true } });
  forgetUser(user.id);
  if (body.status === "SUSPENDED") await revokeAllSessions(user.id);
  await audit(prisma, actorOf(req), { action: "user.access_changed", subjectType: "User", subjectId: user.id, before, after: data });
  ok(res, { user });
});

router.post("/users/:id/force-logout", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN" && req.auth!.adminRole !== "SUPPORT") throw forbidden();
  await revokeAllSessions(param(req, "id"));
  await audit(prisma, actorOf(req), { action: "user.force_logout", subjectType: "User", subjectId: param(req, "id") });
  ok(res, { loggedOut: true });
});

// ----------------------------------------------------------------- settings and audit
router.get("/settings", requireAdmin(), async (_req, res) => {
  const rows = await prisma.setting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  ok(res, { settings: Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, stored[k] ?? DEFAULTS[k as SettingKey]])) });
});

router.put("/settings/:key", requireAdmin(), async (req, res) => {
  if (req.auth!.adminRole !== "SUPER_ADMIN") throw forbidden("FORBIDDEN", "Only a super admin can change settings");
  const key = param(req, "key") as SettingKey;
  if (!(key in DEFAULTS)) throw notFound("Setting");
  const { value } = parse(z.object({ value: z.unknown() }).strict(), req.body);
  if (typeof value !== typeof DEFAULTS[key] || Array.isArray(value) !== Array.isArray(DEFAULTS[key])) {
    throw conflict("SETTING_TYPE", "The value does not have the expected shape");
  }
  const before = await prisma.setting.findUnique({ where: { key } });
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as Prisma.InputJsonValue, updatedBy: req.auth!.userId }, update: { value: value as Prisma.InputJsonValue, updatedBy: req.auth!.userId } });
  forgetSetting(key);
  await audit(prisma, actorOf(req), { action: "setting.changed", subjectType: "Setting", subjectId: key, before: before?.value, after: value });
  ok(res, { key, value });
});

router.get("/audit-log", requireAdmin("SUPPORT"), async (req, res) => {
  const { limit, cursor } = page(req.query);
  const q = req.query as Record<string, string | undefined>;
  const rows = await prisma.auditLog.findMany({
    where: {
      ...(q.subjectType ? { subjectType: q.subjectType } : {}),
      ...(q.subjectId ? { subjectId: q.subjectId } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.orgId ? { orgId: q.orgId } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { entries: items }, 200, { nextCursor });
});

void SUBJECTS;
export default router;
