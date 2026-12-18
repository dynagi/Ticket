import type { Layout } from "../modules/venues/layout";
import prisma from "../config/prisma";
import { getSetting } from "../lib/settings";
import { withdrawForExpiry } from "./expire";
import { audit, SYSTEM } from "../lib/audit";
import { dispatchOutbox } from "../modules/notifications/dispatch";
import { bumpCatalogue } from "../modules/events/events.service";

/** Reminders at 75% of the time allowed, escalation when overdue, stale claims released, dead requests expired. */
export async function approvalsSla() {
  const now = new Date();
  const open = await prisma.approvalRequest.findMany({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } });
  const claimMinutes = await getSetting("approvals.claimMinutes");
  const hours = await getSetting("approvals.slaHours");
  for (const r of open) {
    if (r.subjectStartsAt && r.subjectStartsAt <= now && r.subjectType !== "EVENT_CANCELLATION") {
      await expire(r.id);
      continue;
    }
    const total = r.slaDueAt.getTime() - r.submittedAt.getTime();
    if (!r.slaWarnedAt && now.getTime() >= r.submittedAt.getTime() + total * 0.75 && now < r.slaDueAt) {
      await prisma.$transaction([
        prisma.approvalRequest.update({ where: { id: r.id }, data: { slaWarnedAt: now } }),
        prisma.outboxMessage.create({ data: { topic: "approval.sla_warning", payload: { requestId: r.id, subjectType: r.subjectType, assignedToId: r.assignedToId } } }),
      ]);
    }
    if (!r.slaBreachedAt && now >= r.slaDueAt) {
      // A LOW request that runs out is raised to NORMAL with a fresh window; others escalate.
      const raise = r.priority === "LOW";
      await prisma.$transaction([
        prisma.approvalRequest.update({
          where: { id: r.id },
          data: raise ? { priority: "NORMAL", slaDueAt: new Date(now.getTime() + hours.NORMAL * 3_600_000), slaWarnedAt: null } : { slaBreachedAt: now },
        }),
        ...(raise ? [] : [prisma.outboxMessage.create({ data: { topic: "approval.sla_breached", payload: { requestId: r.id, subjectType: r.subjectType, priority: r.priority } } })]),
      ]);
    }
    if (r.status === "IN_REVIEW" && r.assignedToId && r.claimedAt && now.getTime() - r.claimedAt.getTime() > claimMinutes * 60_000) {
      const activity = await prisma.reviewComment.count({ where: { requestId: r.id, authorId: r.assignedToId, createdAt: { gt: new Date(now.getTime() - claimMinutes * 60_000) } } });
      if (!activity) {
        await prisma.approvalRequest.updateMany({ where: { id: r.id, assignedToId: r.assignedToId, status: "IN_REVIEW" }, data: { status: "OPEN", assignedToId: null, claimedAt: null, version: { increment: 1 } } });
      }
    }
  }
}

const expire = withdrawForExpiry;

/** APPROVED events whose publish time has come go live. */
export async function publishDue() {
  const due = await prisma.event.findMany({ where: { status: "APPROVED", publishAt: { lte: new Date() }, liveRevisionId: { not: null } }, select: { id: true, orgId: true } });
  for (const e of due) {
    const moved = await prisma.event.updateMany({ where: { id: e.id, status: "APPROVED" }, data: { status: "PUBLISHED", publishedAt: new Date(), version: { increment: 1 } } });
    if (moved.count) await audit(prisma, SYSTEM, { action: "event.published", subjectType: "Event", subjectId: e.id, orgId: e.orgId });
  }
  if (due.length) await bumpCatalogue(prisma);
  return due.length;
}

/** Opens sales (creating a seat row per sellable seat), closes them, and marks showtimes completed. */
export async function performanceSales() {
  const now = new Date();
  const opening = await prisma.performance.findMany({
    where: { status: "SCHEDULED", salesStartAt: { lte: now }, salesEndAt: { gt: now }, event: { status: "PUBLISHED" } },
    include: { tiers: true, seatMap: true },
  });
  for (const p of opening) {
    await prisma.$transaction(async (tx) => {
      const moved = await tx.performance.updateMany({ where: { id: p.id, status: "SCHEDULED" }, data: { status: "ON_SALE" } });
      if (!moved.count) return;
      if (p.inventoryMode === "SEATED" && p.seatMap) {
        const tierByZone = new Map(p.tiers.map((t) => [t.zone, t.id]));
        const seats = (p.seatMap.layout as Layout).rows.flatMap((row) =>
          row.seats.filter((s) => s.kind !== "BLOCKED" && tierByZone.has(s.zone)).map((s) => ({ performanceId: p.id, seatKey: s.key, label: `${row.label}${s.label}`, tierId: tierByZone.get(s.zone)! })));
        await tx.performanceSeat.createMany({ data: seats, skipDuplicates: true });
      }
    });
  }
  const closed = await prisma.performance.updateMany({ where: { status: { in: ["ON_SALE", "SOLD_OUT", "PAUSED"] }, salesEndAt: { lte: now } }, data: { status: "SALES_CLOSED" } });
  const completed = await prisma.performance.updateMany({ where: { status: { in: ["SALES_CLOSED", "SCHEDULED"] }, endsAt: { lte: now } }, data: { status: "COMPLETED" } });
  // An event completes when its last showtime has.
  const finished = await prisma.event.findMany({
    where: { status: { in: ["PUBLISHED", "SALES_PAUSED"] }, performances: { some: {}, every: { status: { in: ["COMPLETED", "CANCELLED"] } } } },
    select: { id: true },
  });
  if (finished.length) await prisma.event.updateMany({ where: { id: { in: finished.map((e) => e.id) } }, data: { status: "COMPLETED" } });
  if (opening.length || closed.count || finished.length) await bumpCatalogue(prisma);
  return { opened: opening.length, closed: closed.count, completed: completed.count };
}

/** Removes used or expired one-time and refresh tokens, and media never attached. */
export async function cleanup() {
  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  await prisma.oneTimeToken.deleteMany({ where: { OR: [{ expiresAt: { lt: monthAgo } }, { usedAt: { lt: monthAgo } }] } });
  await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: monthAgo } } });
  await prisma.outboxMessage.deleteMany({ where: { status: "SENT", createdAt: { lt: monthAgo } } });
  await prisma.media.updateMany({ where: { status: "UPLOADING", createdAt: { lt: new Date(now.getTime() - 86_400_000) } }, data: { status: "REJECTED" } });
}

export const JOBS = [
  { name: "outbox.dispatch", everyMs: 5_000, run: dispatchOutbox },
  { name: "events.publish", everyMs: 60_000, run: publishDue },
  { name: "performances.sales", everyMs: 60_000, run: performanceSales },
  { name: "approvals.sla", everyMs: 5 * 60_000, run: approvalsSla },
  { name: "cleanup", everyMs: 24 * 3_600_000, run: cleanup },
] as const;

