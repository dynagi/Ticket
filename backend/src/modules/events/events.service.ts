import type { ApprovalRequest, Event, EventCategory, EventRevision, Prisma } from "@prisma/client";
import prisma, { type Tx } from "../../config/prisma";
import { audit, SYSTEM, type Actor } from "../../lib/audit";
import { badRequest, conflict, invalidTransition, notFound, unprocessable } from "../../lib/errors";
import { enqueue } from "../../lib/outbox";
import { getSetting } from "../../lib/settings";
import { uniqueSlug } from "../../lib/slug";
import { autoApprove, openRequest, registerEffects, withdraw } from "../approvals/engine";
import type { Check } from "../approvals/reasons";
import { summarise, type Layout } from "../venues/layout";
import { performanceChecks, revisionChecks } from "./checks";
import { CONTENT_FIELDS, diffRevisions } from "./diff";

type JsonFields = "cast" | "crew" | "details";
export type RevisionInput = Partial<Pick<EventRevision, Exclude<(typeof CONTENT_FIELDS)[number], JsonFields>>> & { cast?: unknown; crew?: unknown; details?: unknown };

const WORKING = ["DRAFT", "SUBMITTED", "IN_REVIEW", "CHANGES_REQUESTED"] as const;
const LIVE_STATES = ["PUBLISHED", "SALES_PAUSED", "APPROVED"];
const asJson = (v: unknown) => (v === undefined ? undefined : v === null ? (null as unknown as Prisma.InputJsonValue) : (v as Prisma.InputJsonValue));

function revisionData(input: RevisionInput) {
  const { cast, crew, details, ...rest } = input;
  return { ...rest, cast: asJson(cast), crew: asJson(crew), details: asJson(details) } as Prisma.EventRevisionUncheckedUpdateInput;
}

export const workingRevision = (tx: Tx | typeof prisma, eventId: string) =>
  tx.eventRevision.findFirst({ where: { eventId, status: { in: [...WORKING] } }, orderBy: { number: "desc" } });

// ----------------------------------------------------------------- events and revisions
export async function createEvent(orgId: string, input: { category: EventCategory; publishAt?: Date | null; externalRef?: string | null; revision: RevisionInput & { title: string } }, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.create({
      data: { orgId, category: input.category, slug: uniqueSlug(input.revision.title), publishAt: input.publishAt ?? null, externalRef: input.externalRef ?? null, createdById: actor.id! },
    });
    const { cast, crew, details, ...rest } = input.revision;
    const revision = await tx.eventRevision.create({
      data: {
        description: "", ageRating: "ALL_AGES", durationMin: 0, ...rest,
        cast: asJson(cast), crew: asJson(crew), details: asJson(details),
        eventId: event.id, number: 1, createdById: actor.id!,
      } as Prisma.EventRevisionUncheckedCreateInput,
    });
    await audit(tx, actor, { action: "event.created", subjectType: "Event", subjectId: event.id, orgId, after: { category: event.category, title: revision.title } });
    return { event, revision };
  });
}

/** Starts a new revision as a copy of the live one. */
export async function startRevision(eventId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { liveRevision: true } });
    if (!event.liveRevision) throw conflict("NOT_LIVE", "Edit the draft revision until the event is first approved");
    if (["CANCELLED", "CANCELLATION_REQUESTED", "ARCHIVED", "COMPLETED", "SUSPENDED"].includes(event.status)) throw invalidTransition(event.status, "edit");
    if (await workingRevision(tx, eventId)) throw conflict("REVISION_IN_PROGRESS", "Finish or withdraw the revision in progress first");
    const last = await tx.eventRevision.findFirstOrThrow({ where: { eventId }, orderBy: { number: "desc" } });
    const { id: _id, number: _n, status: _s, createdAt: _c, updatedAt: _u, submittedAt: _sa, decidedAt: _d, diff: _df, materialChange: _m, cast, crew, details, ...content } = event.liveRevision;
    const rev = await tx.eventRevision.create({
      data: { ...content, cast: asJson(cast), crew: asJson(crew), details: asJson(details), number: last.number + 1, status: "DRAFT", createdById: actor.id! } as Prisma.EventRevisionUncheckedCreateInput,
    });
    await audit(tx, actor, { action: "event.revision_started", subjectType: "Event", subjectId: eventId, orgId: event.orgId, after: { revision: rev.number } });
    return rev;
  });
}

export async function updateRevision(rev: EventRevision, patch: RevisionInput, orgId: string, actor: Actor) {
  if (rev.status !== "DRAFT" && rev.status !== "CHANGES_REQUESTED") throw conflict("REVISION_LOCKED", "This revision is under review or decided; start a new one");
  const next = await prisma.eventRevision.update({ where: { id: rev.id }, data: revisionData(patch) });
  await audit(prisma, actor, { action: "event.revision_edited", subjectType: "EventRevision", subjectId: rev.id, orgId, before: rev, after: next });
  return next;
}

export async function patchEvent(event: Event, version: number, patch: { publishAt?: Date | null }, actor: Actor) {
  if (event.version !== version) throw conflict("VERSION_CONFLICT", "Someone else changed this; reload it", { version: event.version });
  if (event.status === "PUBLISHED" && "publishAt" in patch) throw conflict("ALREADY_PUBLISHED", "The event is already published");
  const next = await prisma.event.update({ where: { id: event.id }, data: { ...patch, version: { increment: 1 } } });
  await audit(prisma, actor, { action: "event.updated", subjectType: "Event", subjectId: event.id, orgId: event.orgId, before: { publishAt: event.publishAt }, after: patch });
  return next;
}

const perfInclude = { tiers: { orderBy: { sortOrder: "asc" } } } as const;
const earliest = (ps: { startsAt: Date }[]) => (ps.length ? new Date(Math.min(...ps.map((p) => p.startsAt.getTime()))) : null);

/**
 * Submits a revision. For an event that was never live, its draft showtimes go with it.
 * Blocking checks reject the submission (422, every problem listed). Otherwise a review request opens,
 * unless the change is minor and the organiser trusted enough for it to be approved automatically.
 */
export async function submitRevision(eventId: string, revId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { org: true, liveRevision: true } });
    const rev = await tx.eventRevision.findUnique({ where: { id: revId } });
    if (!rev || rev.eventId !== eventId) throw notFound("Revision");
    if (rev.status !== "DRAFT" && rev.status !== "CHANGES_REQUESTED") throw invalidTransition(rev.status, "submit");
    if (["CANCELLED", "CANCELLATION_REQUESTED", "ARCHIVED", "SUSPENDED", "COMPLETED"].includes(event.status)) throw invalidTransition(event.status, "submit");

    const firstTime = !event.liveRevisionId;
    const checks: Check[] = await revisionChecks(tx, event, rev, event.org);
    const perfs = firstTime
      ? await tx.performance.findMany({ where: { eventId, status: { in: ["DRAFT", "PENDING_REVIEW"] } }, include: perfInclude, orderBy: { startsAt: "asc" } })
      : [];
    if (firstTime) checks.push(...(await performanceChecks(tx, event.orgId, perfs)));
    const blocking = checks.filter((c) => c.blocking);
    if (blocking.length) throw unprocessable("SUBMISSION_CHECKS_FAILED", `Fix ${blocking.length} problem${blocking.length > 1 ? "s" : ""} before submitting`, blocking);

    const diff = diffRevisions(event.liveRevision, rev);
    await tx.eventRevision.update({
      where: { id: revId },
      data: { status: "SUBMITTED", submittedAt: new Date(), materialChange: diff.material, diff: diff.changes as unknown as Prisma.InputJsonValue },
    });
    if (firstTime) {
      await tx.event.update({ where: { id: eventId }, data: { status: "IN_REVIEW", version: { increment: 1 } } });
      await tx.performance.updateMany({ where: { id: { in: perfs.map((p) => p.id) } }, data: { status: "PENDING_REVIEW" } });
    }
    const upcoming = firstTime ? perfs : await tx.performance.findMany({ where: { eventId, status: { in: ["SCHEDULED", "ON_SALE", "PAUSED", "SOLD_OUT"] } }, select: { startsAt: true } });
    const req = await openRequest(tx, {
      subjectType: "EVENT_REVISION",
      subjectId: revId,
      orgId: event.orgId,
      submittedById: actor.id!,
      snapshot: { event: { id: event.id, category: event.category, status: event.status, publishAt: event.publishAt }, revision: rev, liveRevisionId: event.liveRevisionId, diff: diff.changes, performances: perfs },
      checks,
      subjectStartsAt: earliest(upcoming),
    });
    await tx.eventRevision.update({ where: { id: revId }, data: { status: "IN_REVIEW" } });
    await audit(tx, actor, { action: "event.revision_submitted", subjectType: "EventRevision", subjectId: revId, orgId: event.orgId, after: { material: diff.material, requestId: req.id } });

    const risky = checks.some((c) => !c.blocking && c.code !== "NEW_ORGANISER");
    if (!firstTime && !diff.material && !risky && event.org.trustTier !== "NEW") {
      const r = await autoApprove(tx, req, "minor-edit");
      return { request: r.request, autoApproved: true, warnings: [] as Check[] };
    }
    return { request: req, autoApproved: false, warnings: checks.filter((c) => !c.blocking) };
  }, { timeout: 20_000 });
}

export async function withdrawRevision(eventId: string, revId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const rev = await tx.eventRevision.findUnique({ where: { id: revId } });
    if (!rev || rev.eventId !== eventId) throw notFound("Revision");
    await withdraw(tx, "EVENT_REVISION", revId, actor);
  });
}

async function backToDraftIfNeverLive(tx: Tx, eventId: string, eventStatus: "CHANGES_REQUESTED" | "REJECTED" | "DRAFT") {
  const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
  if (event.liveRevisionId) return;
  await tx.event.update({ where: { id: eventId }, data: { status: eventStatus, version: { increment: 1 } } });
  await tx.performance.updateMany({ where: { eventId, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } });
}

registerEffects("EVENT_REVISION", {
  APPROVE: async (tx, req) => {
    const rev = await tx.eventRevision.findUniqueOrThrow({ where: { id: req.subjectId } });
    const event = await tx.event.findUniqueOrThrow({ where: { id: rev.eventId } });
    if (event.liveRevisionId) await tx.eventRevision.update({ where: { id: event.liveRevisionId }, data: { status: "SUPERSEDED" } });
    await tx.eventRevision.update({ where: { id: rev.id }, data: { status: "APPROVED", decidedAt: new Date() } });
    const neverLive = !event.liveRevisionId;
    const publishLater = event.publishAt && event.publishAt > new Date();
    const status = neverLive ? (publishLater ? "APPROVED" : "PUBLISHED") : event.status;
    await tx.event.update({
      where: { id: event.id },
      data: {
        liveRevisionId: rev.id,
        status,
        publishedAt: status === "PUBLISHED" && !event.publishedAt ? new Date() : event.publishedAt,
        version: { increment: 1 },
      },
    });
    if (neverLive) await tx.performance.updateMany({ where: { eventId: event.id, status: "PENDING_REVIEW" }, data: { status: "SCHEDULED" } });
    await bumpCatalogue(tx);
  },
  REJECT: async (tx, req) => {
    const rev = await tx.eventRevision.update({ where: { id: req.subjectId }, data: { status: "REJECTED", decidedAt: new Date() } });
    await backToDraftIfNeverLive(tx, rev.eventId, "REJECTED");
  },
  REQUEST_CHANGES: async (tx, req) => {
    const rev = await tx.eventRevision.update({ where: { id: req.subjectId }, data: { status: "CHANGES_REQUESTED" } });
    await backToDraftIfNeverLive(tx, rev.eventId, "CHANGES_REQUESTED");
  },
  WITHDRAW: async (tx, req) => {
    const rev = await tx.eventRevision.update({ where: { id: req.subjectId }, data: { status: "DRAFT", submittedAt: null } });
    await backToDraftIfNeverLive(tx, rev.eventId, "DRAFT");
  },
});

// ----------------------------------------------------------------- performances
export interface TierInput { name: string; zone?: string | null; priceMinor: number; quantity?: number; maxPerOrder?: number }
export interface PerformanceInput {
  venueId: string; hallId?: string | null; seatMapId?: string | null; format?: Prisma.PerformanceCreateInput["format"]; language?: string | null;
  startsAt: Date; endsAt: Date; doorsOpenAt?: Date | null; salesStartAt: Date; salesEndAt: Date;
  inventoryMode: "SEATED" | "GENERAL_ADMISSION"; capacity?: number; tiers: TierInput[];
}

/** Validates the shape of a showtime and works out its capacity and tier quantities. */
async function preparePerformance(tx: Tx, orgId: string, p: PerformanceInput, field: string) {
  const err = (code: string, message: string, f = field) => unprocessable(code, message, [{ field: f, code, message }]);
  if (!(p.endsAt > p.startsAt)) throw err("DATE_INVALID", "The end must be after the start", `${field}.endsAt`);
  if (!(p.salesEndAt <= p.startsAt)) throw err("DATE_INVALID", "Sales must close by the start time", `${field}.salesEndAt`);
  if (!(p.salesStartAt < p.salesEndAt)) throw err("DATE_INVALID", "Sales must open before they close", `${field}.salesStartAt`);
  const venue = await tx.venue.findUnique({ where: { id: p.venueId } });
  if (!venue || venue.orgId !== orgId) throw err("VENUE_NOT_FOUND", "Unknown venue", `${field}.venueId`);
  if (p.hallId) {
    const hall = await tx.hall.findUnique({ where: { id: p.hallId } });
    if (!hall || hall.venueId !== venue.id) throw err("HALL_NOT_FOUND", "That hall is not in this venue", `${field}.hallId`);
    if (p.format && !hall.formats.includes(p.format)) throw err("FORMAT_NOT_IN_HALL", `This hall does not support ${p.format}`, `${field}.format`);
  }
  const names = new Set(p.tiers.map((t) => t.name.trim().toLowerCase()));
  if (names.size !== p.tiers.length) throw err("DUPLICATE_TIER", "Ticket type names must be unique", `${field}.tiers`);

  if (p.inventoryMode === "SEATED") {
    if (!p.hallId || !p.seatMapId) throw err("SEAT_MAP_REQUIRED", "Seated showtimes need a hall and its seat map", `${field}.seatMapId`);
    const map = await tx.seatMap.findUnique({ where: { id: p.seatMapId } });
    if (!map || map.hallId !== p.hallId) throw err("SEAT_MAP_NOT_FOUND", "Choose a seat map of this hall", `${field}.seatMapId`);
    const counts = new Map<string, number>();
    for (const row of (map.layout as Layout).rows) for (const s of row.seats) if (s.kind !== "BLOCKED") counts.set(s.zone, (counts.get(s.zone) ?? 0) + 1);
    const zones = p.tiers.map((t) => t.zone ?? "");
    const missing = [...counts.keys()].filter((z) => !zones.includes(z));
    const unknown = zones.filter((z) => !counts.has(z));
    if (unknown.length) throw err("ZONE_NOT_FOUND", `These zones are not in the seat map: ${unknown.join(", ")}`, `${field}.tiers`);
    if (missing.length) throw err("ZONE_WITHOUT_TIER", `Price these zones too: ${missing.join(", ")}`, `${field}.tiers`);
    if (new Set(zones).size !== zones.length) throw err("ZONE_TWICE", "Each zone can have one ticket type", `${field}.tiers`);
    const tiers = p.tiers.map((t, i) => ({ ...t, quantity: counts.get(t.zone!)!, sortOrder: i }));
    return { capacity: summarise(map.layout as Layout).totalSeats, tiers };
  }
  if (!p.capacity) throw err("CAPACITY_REQUIRED", "Enter how many people can attend", `${field}.capacity`);
  if (p.tiers.some((t) => !t.quantity)) throw err("QUANTITY_REQUIRED", "Enter how many of each ticket type", `${field}.tiers`);
  const total = p.tiers.reduce((s, t) => s + (t.quantity ?? 0), 0);
  if (total > p.capacity) throw err("TIERS_EXCEED_CAPACITY", `The ticket types add up to ${total}, more than the capacity of ${p.capacity}`, `${field}.tiers`);
  return { capacity: p.capacity, tiers: p.tiers.map((t, i) => ({ ...t, quantity: t.quantity!, sortOrder: i })) };
}

export async function addPerformances(event: Event, items: PerformanceInput[], actor: Actor) {
  if (["CANCELLED", "CANCELLATION_REQUESTED", "ARCHIVED", "COMPLETED", "SUSPENDED", "REJECTED"].includes(event.status)) throw invalidTransition(event.status, "add showtimes");
  return prisma.$transaction(async (tx) => {
    const created = [];
    for (const [i, p] of items.entries()) {
      const { capacity, tiers } = await preparePerformance(tx, event.orgId, p, `items[${i}]`);
      created.push(await tx.performance.create({
        data: {
          eventId: event.id, venueId: p.venueId, hallId: p.hallId ?? null, seatMapId: p.seatMapId ?? null,
          format: p.format ?? "LIVE", language: p.language ?? null,
          startsAt: p.startsAt, endsAt: p.endsAt, doorsOpenAt: p.doorsOpenAt ?? null, salesStartAt: p.salesStartAt, salesEndAt: p.salesEndAt,
          inventoryMode: p.inventoryMode, capacity, status: "DRAFT",
          tiers: { create: tiers.map((t) => ({ name: t.name.trim(), zone: t.zone ?? null, priceMinor: t.priceMinor, quantity: t.quantity, maxPerOrder: t.maxPerOrder ?? 10, sortOrder: t.sortOrder })) },
        },
        include: perfInclude,
      }));
    }
    await audit(tx, actor, { action: "performances.added", subjectType: "Event", subjectId: event.id, orgId: event.orgId, after: { count: created.length } });
    return created;
  });
}

export async function updatePerformance(perfId: string, orgId: string, p: PerformanceInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const perf = await tx.performance.findUniqueOrThrow({ where: { id: perfId } });
    if (perf.status !== "DRAFT") throw conflict("PERFORMANCE_LOCKED", "Only draft showtimes can be edited; pause or cancel this one instead");
    const { capacity, tiers } = await preparePerformance(tx, orgId, p, "performance");
    await tx.ticketTier.deleteMany({ where: { performanceId: perfId } });
    const next = await tx.performance.update({
      where: { id: perfId },
      data: {
        venueId: p.venueId, hallId: p.hallId ?? null, seatMapId: p.seatMapId ?? null, format: p.format ?? "LIVE", language: p.language ?? null,
        startsAt: p.startsAt, endsAt: p.endsAt, doorsOpenAt: p.doorsOpenAt ?? null, salesStartAt: p.salesStartAt, salesEndAt: p.salesEndAt,
        inventoryMode: p.inventoryMode, capacity, version: { increment: 1 },
        tiers: { create: tiers.map((t) => ({ name: t.name.trim(), zone: t.zone ?? null, priceMinor: t.priceMinor, quantity: t.quantity, maxPerOrder: t.maxPerOrder ?? 10, sortOrder: t.sortOrder })) },
      },
      include: perfInclude,
    });
    await audit(tx, actor, { action: "performance.edited", subjectType: "Performance", subjectId: perfId, orgId });
    return next;
  });
}

export async function deletePerformance(perfId: string, orgId: string, actor: Actor) {
  const perf = await prisma.performance.findUniqueOrThrow({ where: { id: perfId } });
  if (perf.status !== "DRAFT") throw conflict("PERFORMANCE_LOCKED", "Only draft showtimes can be deleted; cancel this one instead");
  await prisma.performance.delete({ where: { id: perfId } });
  await audit(prisma, actor, { action: "performance.deleted", subjectType: "Performance", subjectId: perfId, orgId });
}

/** New showtimes for a live event, reviewed as a batch (or approved automatically for trusted organisers). */
export async function submitPerformances(eventId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { org: true } });
    if (!event.liveRevisionId) throw conflict("NOT_LIVE", "Submit the event itself; its showtimes go with it");
    if (!LIVE_STATES.includes(event.status)) throw invalidTransition(event.status, "submit showtimes");
    const perfs = await tx.performance.findMany({ where: { eventId, status: "DRAFT" }, include: perfInclude, orderBy: { startsAt: "asc" } });
    if (!perfs.length) throw badRequest("NOTHING_TO_SUBMIT", "There are no draft showtimes");
    const checks = await performanceChecks(tx, event.orgId, perfs);
    const blocking = checks.filter((c) => c.blocking);
    if (blocking.length) throw unprocessable("SUBMISSION_CHECKS_FAILED", "Fix these problems before submitting", blocking);
    await tx.performance.updateMany({ where: { id: { in: perfs.map((p) => p.id) } }, data: { status: "PENDING_REVIEW" } });
    const req = await openRequest(tx, {
      subjectType: "PERFORMANCE_BATCH", subjectId: `${eventId}:${Date.now()}`, orgId: event.orgId, submittedById: actor.id!,
      snapshot: { eventId, performanceIds: perfs.map((p) => p.id), performances: perfs }, checks, subjectStartsAt: earliest(perfs),
    });
    await audit(tx, actor, { action: "performances.submitted", subjectType: "Event", subjectId: eventId, orgId: event.orgId, after: { count: perfs.length, requestId: req.id } });

    // Trusted organisers: approve automatically when every new showtime is at a venue and price
    // range this event already has approved, and inside its approved run.
    if (event.org.trustTier === "TRUSTED" && !checks.length) {
      const approved = await tx.performance.findMany({ where: { eventId, status: { in: ["SCHEDULED", "ON_SALE", "PAUSED", "SOLD_OUT", "SALES_CLOSED", "COMPLETED"] } }, include: { tiers: true } });
      if (approved.length) {
        const prices = approved.flatMap((p) => p.tiers.map((t) => t.priceMinor));
        const lo = Math.min(...prices) * 0.8, hi = Math.max(...prices) * 1.2;
        const venues = new Set(approved.map((p) => p.venueId));
        const first = Math.min(...approved.map((p) => p.startsAt.getTime())), last = Math.max(...approved.map((p) => p.startsAt.getTime()));
        const fits = perfs.every((p) => venues.has(p.venueId) && p.startsAt.getTime() >= first && p.startsAt.getTime() <= last && p.tiers.every((t) => t.priceMinor >= lo && t.priceMinor <= hi));
        if (fits) return { request: (await autoApprove(tx, req, "trusted-showtimes")).request, autoApproved: true };
      }
    }
    return { request: req, autoApproved: false };
  });
}

const batchIds = (req: ApprovalRequest) => (req.snapshot as { performanceIds: string[] }).performanceIds;
registerEffects("PERFORMANCE_BATCH", {
  APPROVE: async (tx, req) => {
    await tx.performance.updateMany({ where: { id: { in: batchIds(req) }, status: "PENDING_REVIEW" }, data: { status: "SCHEDULED" } });
    await bumpCatalogue(tx);
  },
  REJECT: async (tx, req) => { await tx.performance.updateMany({ where: { id: { in: batchIds(req) }, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } }); },
  REQUEST_CHANGES: async (tx, req) => { await tx.performance.updateMany({ where: { id: { in: batchIds(req) }, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } }); },
  WITHDRAW: async (tx, req) => { await tx.performance.updateMany({ where: { id: { in: batchIds(req) }, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } }); },
});

// ----------------------------------------------------------------- sales and cancellation
export async function setEventSales(event: Event, pause: boolean, actor: Actor) {
  const [from, to] = pause ? ["PUBLISHED", "SALES_PAUSED"] : ["SALES_PAUSED", "PUBLISHED"];
  const moved = await prisma.event.updateMany({ where: { id: event.id, status: from as Event["status"] }, data: { status: to as Event["status"], version: { increment: 1 } } });
  if (!moved.count) throw invalidTransition(event.status, pause ? "pause sales" : "resume sales");
  await audit(prisma, actor, { action: pause ? "event.sales_paused" : "event.sales_resumed", subjectType: "Event", subjectId: event.id, orgId: event.orgId });
  await bumpCatalogue(prisma);
}

export async function setPerformanceSales(perfId: string, orgId: string, pause: boolean, actor: Actor) {
  const [from, to] = pause ? ["ON_SALE", "PAUSED"] : ["PAUSED", "ON_SALE"];
  const moved = await prisma.performance.updateMany({ where: { id: perfId, status: from as "ON_SALE" }, data: { status: to as "PAUSED", version: { increment: 1 } } });
  if (!moved.count) {
    const p = await prisma.performance.findUniqueOrThrow({ where: { id: perfId } });
    throw invalidTransition(p.status, pause ? "pause sales" : "resume sales");
  }
  await audit(prisma, actor, { action: pause ? "performance.sales_paused" : "performance.sales_resumed", subjectType: "Performance", subjectId: perfId, orgId });
}

export async function requestCancellation(eventId: string, reason: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
    if (!["PUBLISHED", "SALES_PAUSED", "APPROVED"].includes(event.status)) throw invalidTransition(event.status, "request cancellation");
    const sold = await tx.ticketTier.aggregate({ _sum: { sold: true }, where: { performance: { eventId } } });
    const ticketsSold = sold._sum.sold ?? 0;
    const threshold = await getSetting("twoPerson.cancellationTickets");
    await tx.event.update({ where: { id: eventId }, data: { status: "CANCELLATION_REQUESTED", cancelReason: reason, version: { increment: 1 } } });
    const req = await openRequest(tx, {
      subjectType: "EVENT_CANCELLATION", subjectId: eventId, orgId: event.orgId, submittedById: actor.id!,
      snapshot: { previousStatus: event.status, reason, ticketsSold }, priority: "URGENT", needsSecondApprover: ticketsSold > threshold,
    });
    await audit(tx, actor, { action: "event.cancellation_requested", subjectType: "Event", subjectId: eventId, orgId: event.orgId, reason });
    await bumpCatalogue(tx);
    return req;
  });
}

const restoreAfterCancellationRequest = async (tx: Tx, req: ApprovalRequest) => {
  const prev = (req.snapshot as { previousStatus: Event["status"] }).previousStatus;
  await tx.event.update({ where: { id: req.subjectId }, data: { status: prev, cancelReason: null, version: { increment: 1 } } });
  await bumpCatalogue(tx);
};
registerEffects("EVENT_CANCELLATION", {
  APPROVE: async (tx, req, { actor }) => {
    await cancelEvent(tx, req.subjectId, (req.snapshot as { reason: string }).reason, actor);
  },
  REJECT: restoreAfterCancellationRequest,
  REQUEST_CHANGES: restoreAfterCancellationRequest,
  WITHDRAW: restoreAfterCancellationRequest,
});

/** Cancels an event and every showtime. Refunds for tickets sold are queued for the payments module. */
export async function cancelEvent(tx: Tx, eventId: string, reason: string, actor: Actor) {
  const event = await tx.event.update({ where: { id: eventId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason, version: { increment: 1 } } });
  await tx.performance.updateMany({ where: { eventId, status: { notIn: ["COMPLETED", "CANCELLED"] } }, data: { status: "CANCELLED" } });
  for (const [subjectType, path] of [["EVENT_REVISION", ["event", "id"]], ["PERFORMANCE_BATCH", ["eventId"]]] as const) {
    await tx.approvalRequest.updateMany({
      where: { status: { in: ["OPEN", "IN_REVIEW"] }, subjectType, snapshot: { path: [...path], equals: eventId } },
      data: { status: "WITHDRAWN", decidedAt: new Date() },
    });
  }
  await tx.eventRevision.updateMany({ where: { eventId, status: { in: [...WORKING] } }, data: { status: "WITHDRAWN" } });
  await enqueue(tx, "event.cancelled", { eventId, orgId: event.orgId, reason });
  await audit(tx, actor ?? SYSTEM, { action: "event.cancelled", subjectType: "Event", subjectId: eventId, orgId: event.orgId, reason });
  await bumpCatalogue(tx);
}

// ----------------------------------------------------------------- catalogue version
/** Publishing, suspending or cancelling changes what the public sees; the catalogue cache keys on this number. */
export async function bumpCatalogue(db: Tx | typeof prisma) {
  await db.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('catalogue.version', '1'::jsonb, (now() AT TIME ZONE 'UTC'))
    ON CONFLICT (key) DO UPDATE SET value = to_jsonb(COALESCE(("Setting".value)::text::bigint, 0) + 1), "updatedAt" = (now() AT TIME ZONE 'UTC')`;
}
