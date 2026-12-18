import { Router, type Request } from "express";
import { z } from "zod";
import prisma from "../../config/prisma";
import { actorOf } from "../../lib/audit";
import { notFound } from "../../lib/errors";
import { ifMatch, ok, page, paged, parse, param } from "../../lib/http";
import { authenticate } from "../../middleware/authenticate";
import { requireOrg, type Perm } from "../organisations/policy";
import { diffRevisions } from "./diff";
import * as events from "./events.service";

const CATEGORIES = ["MOVIE", "CONCERT", "COMEDY", "THEATRE", "SPORTS", "WORKSHOP", "CONFERENCE", "FESTIVAL", "KIDS", "OTHER"] as const;
const RATINGS = ["U", "UA", "UA_7", "UA_13", "UA_16", "A", "ALL_AGES", "AGE_18_PLUS", "AGE_21_PLUS"] as const;
const FORMATS = ["F2D", "F3D", "IMAX_3D", "FOUR_DX", "FOUR_DX_SCREEN", "DOLBY_ATMOS", "LIVE"] as const;
const person = z.object({ name: z.string().trim().min(1).max(120), role: z.string().trim().max(120).default("") });

const revisionFields = z.object({
  title: z.string().trim().min(2).max(160),
  tagline: z.string().trim().max(200).nullable(),
  description: z.string().trim().max(10_000),
  languages: z.array(z.string().trim().min(2).max(40)).max(20),
  genres: z.array(z.string().trim().min(2).max(40)).max(10),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  ageRating: z.enum(RATINGS),
  durationMin: z.number().int().min(0).max(7 * 24 * 60),
  posterMediaId: z.string().nullable(),
  bannerMediaId: z.string().nullable(),
  galleryMediaIds: z.array(z.string()).max(20),
  trailerUrl: z.string().trim().url().max(300).nullable(),
  cast: z.array(person).max(100).nullable(),
  crew: z.array(person).max(100).nullable(),
  terms: z.string().trim().max(5000).nullable(),
  details: z.record(z.string(), z.unknown()).nullable(),
}).partial().strict();

const tier = z.object({
  name: z.string().trim().min(1).max(40),
  zone: z.string().trim().min(1).max(32).nullable().optional(),
  priceMinor: z.number().int().min(0).max(100_000_000),
  quantity: z.number().int().positive().max(500_000).optional(),
  maxPerOrder: z.number().int().min(1).max(20).optional(),
}).strict();
const performance = z.object({
  venueId: z.string().min(1),
  hallId: z.string().min(1).nullable().optional(),
  seatMapId: z.string().min(1).nullable().optional(),
  format: z.enum(FORMATS).optional(),
  language: z.string().trim().max(40).nullable().optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  doorsOpenAt: z.coerce.date().nullable().optional(),
  salesStartAt: z.coerce.date(),
  salesEndAt: z.coerce.date(),
  inventoryMode: z.enum(["SEATED", "GENERAL_ADMISSION"]),
  capacity: z.number().int().positive().max(500_000).optional(),
  tiers: z.array(tier).min(1).max(20),
}).strict();

async function eventFor(req: Request, id: string, perm: Perm) {
  const e = await prisma.event.findUnique({ where: { id } });
  if (!e) throw notFound("Event");
  await requireOrg(req, e.orgId, perm, "Event");
  return e;
}
async function performanceFor(req: Request, id: string, perm: Perm) {
  const p = await prisma.performance.findUnique({ where: { id }, include: { event: true } });
  if (!p) throw notFound("Performance");
  await requireOrg(req, p.event.orgId, perm, "Performance");
  return p;
}

// Mounted behind authenticate (see app.ts).
const router = Router();

router.post("/organisations/:orgId/events", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "events.edit");
  const body = parse(z.object({
    category: z.enum(CATEGORIES),
    publishAt: z.coerce.date().nullable().optional(),
    externalRef: z.string().trim().max(64).nullable().optional(),
    revision: revisionFields.extend({ title: z.string().trim().min(2).max(160) }),
  }).strict(), req.body);
  const r = await events.createEvent(param(req, "orgId"), body, actorOf(req));
  ok(res, r, 201);
});

router.get("/organisations/:orgId/events", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "events.read");
  const { limit, cursor } = page(req.query);
  const status = typeof req.query.status === "string" ? req.query.status.split(",") : undefined;
  const rows = await prisma.event.findMany({
    where: { orgId: param(req, "orgId"), ...(status ? { status: { in: status as never[] } } : {}) },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      liveRevision: { select: { title: true, posterMediaId: true } },
      revisions: { orderBy: { number: "desc" }, take: 1, select: { id: true, number: true, status: true, title: true } },
      _count: { select: { performances: true } },
    },
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { events: items }, 200, { nextCursor });
});

router.get("/events/:id", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.read");
  const e = await prisma.event.findUniqueOrThrow({
    where: { id: param(req, "id") },
    include: { liveRevision: true, performances: { include: { tiers: { orderBy: { sortOrder: "asc" } }, venue: { select: { id: true, name: true } } }, orderBy: { startsAt: "asc" } } },
  });
  const working = await events.workingRevision(prisma, e.id);
  ok(res, { event: e, workingRevision: working });
});

router.patch("/events/:id", async (req, res) => {
  const e = await eventFor(req, param(req, "id"), "events.edit");
  const body = parse(z.object({ publishAt: z.coerce.date().nullable() }).partial().strict(), req.body);
  ok(res, { event: await events.patchEvent(e, ifMatch(req), body, actorOf(req)) });
});

router.post("/events/:id/revisions", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.edit");
  ok(res, { revision: await events.startRevision(param(req, "id"), actorOf(req)) }, 201);
});

router.get("/events/:id/revisions", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.read");
  const rows = await prisma.eventRevision.findMany({
    where: { eventId: param(req, "id") }, orderBy: { number: "desc" },
    select: { id: true, number: true, status: true, title: true, materialChange: true, submittedAt: true, decidedAt: true, createdAt: true },
  });
  ok(res, { revisions: rows });
});

const revisionOf = async (eventId: string, revId: string) => {
  const rev = await prisma.eventRevision.findUnique({ where: { id: revId } });
  if (!rev || rev.eventId !== eventId) throw notFound("Revision");
  return rev;
};

router.get("/events/:id/revisions/:revId", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.read");
  ok(res, { revision: await revisionOf(param(req, "id"), param(req, "revId")) });
});

router.patch("/events/:id/revisions/:revId", async (req, res) => {
  const e = await eventFor(req, param(req, "id"), "events.edit");
  const rev = await revisionOf(e.id, param(req, "revId"));
  ok(res, { revision: await events.updateRevision(rev, parse(revisionFields, req.body), e.orgId, actorOf(req)) });
});

router.get("/events/:id/revisions/:revId/diff", async (req, res) => {
  const e = await eventFor(req, param(req, "id"), "events.read");
  const rev = await revisionOf(e.id, param(req, "revId"));
  const live = e.liveRevisionId ? await prisma.eventRevision.findUnique({ where: { id: e.liveRevisionId } }) : null;
  ok(res, diffRevisions(live, rev));
});

router.post("/events/:id/revisions/:revId/submit", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.submit");
  const r = await events.submitRevision(param(req, "id"), param(req, "revId"), actorOf(req));
  ok(res, { approvalRequestId: r.request.id, status: r.request.status, priority: r.request.priority, slaDueAt: r.request.slaDueAt, autoApproved: r.autoApproved, warnings: r.warnings.map((w) => w.code) }, 202);
});

router.post("/events/:id/revisions/:revId/withdraw", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.submit");
  await events.withdrawRevision(param(req, "id"), param(req, "revId"), actorOf(req));
  ok(res, { withdrawn: true });
});

// ---- showtimes
router.post("/events/:id/performances", async (req, res) => {
  const e = await eventFor(req, param(req, "id"), "events.edit");
  const { items } = parse(z.object({ items: z.array(performance).min(1).max(200) }).strict(), req.body);
  ok(res, { performances: await events.addPerformances(e, items, actorOf(req)) }, 201);
});

router.post("/events/:id/performances/submit", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.submit");
  const r = await events.submitPerformances(param(req, "id"), actorOf(req));
  ok(res, { approvalRequestId: r.request.id, status: r.request.status, autoApproved: r.autoApproved }, 202);
});

router.patch("/performances/:id", async (req, res) => {
  const p = await performanceFor(req, param(req, "id"), "events.edit");
  ok(res, { performance: await events.updatePerformance(p.id, p.event.orgId, parse(performance, req.body), actorOf(req)) });
});

router.delete("/performances/:id", async (req, res) => {
  const p = await performanceFor(req, param(req, "id"), "events.edit");
  await events.deletePerformance(p.id, p.event.orgId, actorOf(req));
  ok(res, { deleted: true });
});

// ---- sales and cancellation
for (const action of ["pause", "resume"] as const) {
  router.post(`/events/:id/${action}`, async (req, res) => {
    const e = await eventFor(req, param(req, "id"), "sales.pause");
    await events.setEventSales(e, action === "pause", actorOf(req));
    ok(res, { status: action === "pause" ? "SALES_PAUSED" : "PUBLISHED" });
  });
  router.post(`/performances/:id/${action}`, async (req, res) => {
    const p = await performanceFor(req, param(req, "id"), "sales.pause");
    await events.setPerformanceSales(p.id, p.event.orgId, action === "pause", actorOf(req));
    ok(res, { status: action === "pause" ? "PAUSED" : "ON_SALE" });
  });
}

router.post("/events/:id/cancel-request", async (req, res) => {
  await eventFor(req, param(req, "id"), "events.cancel");
  const { reason } = parse(z.object({ reason: z.string().trim().min(10).max(2000) }).strict(), req.body);
  const r = await events.requestCancellation(param(req, "id"), reason, actorOf(req));
  ok(res, { approvalRequestId: r.id, status: "CANCELLATION_REQUESTED" }, 202);
});

export default router;
