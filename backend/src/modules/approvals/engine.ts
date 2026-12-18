import type { AdminRole, ApprovalRequest, Decision, Priority, SubjectType } from "@prisma/client";
import { Prisma } from "@prisma/client";
import prisma, { type Tx } from "../../config/prisma";
import { audit, AUTO_APPROVER_ID, type Actor } from "../../lib/audit";
import { conflict, forbidden, notFound, unprocessable, AppError } from "../../lib/errors";
import { enqueue } from "../../lib/outbox";
import { getSetting } from "../../lib/settings";
import type { Check } from "./reasons";

// ---------------------------------------------------------------------------
// Effects: what approving, rejecting or sending back does to each kind of subject.
// Each module registers its own, so the engine knows nothing about events or venues.
// ---------------------------------------------------------------------------
export type Outcome = "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "WITHDRAW" | "EXPIRE";
export interface EffectCtx { actor: Actor; note?: string | null }
type Effect = (tx: Tx, req: ApprovalRequest, ctx: EffectCtx) => Promise<void>;
const effects = new Map<SubjectType, Partial<Record<Outcome, Effect>>>();

export function registerEffects(type: SubjectType, handlers: Partial<Record<Outcome, Effect>>) {
  effects.set(type, { ...effects.get(type), ...handlers });
}

async function applyEffect(tx: Tx, req: ApprovalRequest, outcome: Outcome, ctx: EffectCtx) {
  const fn = effects.get(req.subjectType)?.[outcome];
  if (!fn) throw new AppError(501, "NOT_IMPLEMENTED", `No ${outcome} handling for ${req.subjectType} yet`);
  await fn(tx, req, ctx);
}

/** Which admin roles may decide each subject type (SUPER_ADMIN always may). */
const DECIDERS: Record<SubjectType, AdminRole[]> = {
  ORGANISATION: ["REVIEWER"],
  VENUE: ["REVIEWER"],
  SEAT_MAP: ["REVIEWER"],
  EVENT_REVISION: ["REVIEWER"],
  PERFORMANCE_BATCH: ["REVIEWER"],
  EVENT_CANCELLATION: ["REVIEWER"],
  COUPON: ["REVIEWER"],
  PAYOUT_ACCOUNT: ["FINANCE"],
  PAYOUT: ["FINANCE"],
};

export function canDecide(adminRole: AdminRole | null, type: SubjectType) {
  return adminRole === "SUPER_ADMIN" || (!!adminRole && DECIDERS[type].includes(adminRole));
}

// ---------------------------------------------------------------------------
// Opening a request
// ---------------------------------------------------------------------------
export function riskOf(checks: Check[]) {
  return checks.filter((c) => !c.blocking).reduce((s, c) => s + (c.weight ?? 10), 0);
}

export async function openRequest(
  tx: Tx,
  input: {
    subjectType: SubjectType;
    subjectId: string;
    orgId: string;
    submittedById: string;
    snapshot: unknown;
    checks?: Check[];
    subjectStartsAt?: Date | null;
    priority?: Priority;
    needsSecondApprover?: boolean;
    extraRisk?: number;
  },
) {
  const checks = input.checks ?? [];
  const riskScore = riskOf(checks) + (input.extraRisk ?? 0);
  const high = await getSetting("approvals.highRiskScore");
  let priority: Priority = input.priority ?? (riskScore >= high ? "HIGH" : "NORMAL");
  const soon = input.subjectStartsAt && input.subjectStartsAt.getTime() - Date.now() < 72 * 3_600_000;
  if (soon && (priority === "LOW" || priority === "NORMAL")) priority = "HIGH";
  const hours = (await getSetting("approvals.slaHours"))[priority];
  const round = (await tx.approvalRequest.count({ where: { subjectType: input.subjectType, subjectId: input.subjectId } })) + 1;

  const req = await tx.approvalRequest.create({
    data: {
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      orgId: input.orgId,
      round,
      priority,
      riskScore,
      autoChecks: checks as unknown as Prisma.InputJsonValue,
      snapshot: input.snapshot as Prisma.InputJsonValue,
      submittedById: input.submittedById,
      slaDueAt: new Date(Date.now() + hours * 3_600_000),
      subjectStartsAt: input.subjectStartsAt ?? null,
      needsSecondApprover: input.needsSecondApprover ?? false,
    },
  });
  await enqueue(tx, "approval.submitted", { requestId: req.id, subjectType: req.subjectType, orgId: req.orgId, priority });
  return req;
}

// ---------------------------------------------------------------------------
// Reviewer actions
// ---------------------------------------------------------------------------
async function lock(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<ApprovalRequest[]>`SELECT * FROM "ApprovalRequest" WHERE id = ${id} FOR UPDATE`;
  if (!rows[0]) throw notFound("Approval request");
  return rows[0];
}

async function assertNoConflictOfInterest(tx: Tx, req: ApprovalRequest, reviewerId: string) {
  if (reviewerId === AUTO_APPROVER_ID) return;
  if (req.submittedById === reviewerId) throw forbidden("CONFLICT_OF_INTEREST", "You cannot review your own submission");
  const member = await tx.organisationMember.findFirst({ where: { orgId: req.orgId, userId: reviewerId, status: { not: "REMOVED" } } });
  if (member) throw forbidden("CONFLICT_OF_INTEREST", "You cannot review a request from an organisation you belong to");
}

async function lastDecision(tx: Tx, req: ApprovalRequest) {
  return tx.approvalDecision.findFirst({
    where: { requestId: req.id, createdAt: { gte: req.submittedAt } },
    orderBy: { createdAt: "desc" },
  });
}

export async function claim(id: string, actor: Actor & { adminRole: AdminRole | null }) {
  return prisma.$transaction(async (tx) => {
    const req = await lock(tx, id);
    if (!canDecide(actor.adminRole, req.subjectType)) throw forbidden("FORBIDDEN", "Your admin role cannot review this");
    await assertNoConflictOfInterest(tx, req, actor.id!);
    const claimable = req.status === "OPEN" || (req.status === "IN_REVIEW" && !req.assignedToId);
    if (!claimable) {
      if (req.assignedToId === actor.id) return req;
      throw conflict("ALREADY_CLAIMED", "Someone else is reviewing this");
    }
    const last = await lastDecision(tx, req);
    if (last?.decision === "ESCALATE" && actor.adminRole !== "SUPER_ADMIN") {
      throw forbidden("ESCALATED", "This was escalated; a super admin must take it");
    }
    if (req.needsSecondApprover && last?.decision === "APPROVE" && last.reviewerId === actor.id) {
      throw conflict("AWAITING_SECOND_APPROVER", "A different admin must give the second approval");
    }
    const next = await tx.approvalRequest.update({
      where: { id },
      data: { status: "IN_REVIEW", assignedToId: actor.id, claimedAt: new Date(), version: { increment: 1 } },
    });
    await audit(tx, actor, { action: "approval.claimed", subjectType: "ApprovalRequest", subjectId: id, orgId: req.orgId });
    return next;
  });
}

export async function release(id: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const req = await lock(tx, id);
    if (req.status !== "IN_REVIEW" || req.assignedToId !== actor.id) throw conflict("NOT_CLAIMED", "You are not reviewing this");
    const last = await lastDecision(tx, req);
    const awaitingSecond = req.needsSecondApprover && last?.decision === "APPROVE";
    const next = await tx.approvalRequest.update({
      where: { id },
      data: { status: awaitingSecond ? "IN_REVIEW" : "OPEN", assignedToId: null, claimedAt: null, version: { increment: 1 } },
    });
    await audit(tx, actor, { action: "approval.released", subjectType: "ApprovalRequest", subjectId: id, orgId: req.orgId });
    return next;
  });
}

export async function assign(id: string, toUserId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const req = await lock(tx, id);
    if (!["OPEN", "IN_REVIEW"].includes(req.status)) throw conflict("INVALID_TRANSITION", "This request is closed");
    const to = await tx.user.findUnique({ where: { id: toUserId } });
    if (!to || to.role !== "ADMIN" || to.status !== "ACTIVE" || !canDecide(to.adminRole, req.subjectType)) {
      throw unprocessable("INVALID_ASSIGNEE", "That admin cannot review this kind of request");
    }
    await assertNoConflictOfInterest(tx, req, toUserId);
    const next = await tx.approvalRequest.update({
      where: { id },
      data: { status: "IN_REVIEW", assignedToId: toUserId, claimedAt: new Date(), version: { increment: 1 } },
    });
    await audit(tx, actor, { action: "approval.assigned", subjectType: "ApprovalRequest", subjectId: id, orgId: req.orgId, after: { assignedToId: toUserId } });
    await enqueue(tx, "approval.assigned", { requestId: id, userId: toUserId });
    return next;
  });
}

export interface DecisionInput {
  decision: Decision;
  reasonCodes: string[];
  note?: string | null;
  checklist?: Record<string, boolean> | null;
  version: number;
}

const FINAL: Record<"APPROVE" | "REJECT" | "REQUEST_CHANGES", "APPROVED" | "REJECTED" | "CHANGES_REQUESTED"> = {
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  REQUEST_CHANGES: "CHANGES_REQUESTED",
};

/**
 * Records a reviewer's decision and applies its effect, all in one transaction:
 * the decision row, the subject's new state, the audit row and the notification.
 */
export async function decide(id: string, actor: Actor & { adminRole: AdminRole | null }, input: DecisionInput, existingTx?: Tx) {
  const run = async (tx: Tx) => {
    const req = await lock(tx, id);
    if (!canDecide(actor.adminRole, req.subjectType)) throw forbidden("FORBIDDEN", "Your admin role cannot decide this");
    if (req.status !== "IN_REVIEW" || req.assignedToId !== actor.id) throw conflict("NOT_CLAIMED", "Claim the request before deciding");
    if (req.version !== input.version) throw conflict("VERSION_CONFLICT", "This request changed since you opened it; reload it", { version: req.version });
    await assertNoConflictOfInterest(tx, req, actor.id!);
    if ((input.decision === "REJECT" || input.decision === "REQUEST_CHANGES") && (!input.reasonCodes.length || !input.note?.trim())) {
      throw unprocessable("REASON_REQUIRED", "Give at least one reason code and a note the organiser will see");
    }

    await tx.approvalDecision.create({
      data: {
        requestId: id,
        reviewerId: actor.id!,
        decision: input.decision,
        reasonCodes: input.reasonCodes,
        note: input.note ?? null,
        checklist: (input.checklist ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    if (input.decision === "ESCALATE") {
      const next = await tx.approvalRequest.update({
        where: { id },
        data: { status: "OPEN", priority: "URGENT", assignedToId: null, claimedAt: null, version: { increment: 1 } },
      });
      await audit(tx, actor, { action: "approval.escalated", subjectType: "ApprovalRequest", subjectId: id, orgId: req.orgId, reason: input.note });
      await enqueue(tx, "approval.escalated", { requestId: id });
      return { request: next, awaitingSecondApprover: false };
    }

    if (input.decision === "APPROVE" && req.needsSecondApprover) {
      const earlier = await tx.approvalDecision.findFirst({
        where: { requestId: id, decision: "APPROVE", reviewerId: { not: actor.id! }, createdAt: { gte: req.submittedAt } },
      });
      if (!earlier) {
        const next = await tx.approvalRequest.update({
          where: { id },
          data: { assignedToId: null, claimedAt: null, version: { increment: 1 } },
        });
        await audit(tx, actor, { action: "approval.first_approval", subjectType: "ApprovalRequest", subjectId: id, orgId: req.orgId });
        await enqueue(tx, "approval.needs_second", { requestId: id });
        return { request: next, awaitingSecondApprover: true };
      }
    }

    await applyEffect(tx, req, input.decision, { actor, note: input.note });
    const next = await tx.approvalRequest.update({
      where: { id },
      data: { status: FINAL[input.decision], decidedAt: new Date(), version: { increment: 1 } },
    });
    await audit(tx, actor, {
      action: `approval.${input.decision.toLowerCase()}`,
      subjectType: req.subjectType,
      subjectId: req.subjectId,
      orgId: req.orgId,
      reason: input.note,
      after: { requestId: id, reasonCodes: input.reasonCodes },
    });
    await enqueue(tx, "approval.decided", {
      requestId: id, subjectType: req.subjectType, subjectId: req.subjectId, orgId: req.orgId,
      decision: input.decision, reasonCodes: input.reasonCodes, note: input.note ?? null,
    });
    return { request: next, awaitingSecondApprover: false };
  };
  return existingTx ? run(existingTx) : prisma.$transaction(run, { timeout: 15_000 });
}

/** The organiser takes a submission back before it is decided. */
export async function withdraw(tx: Tx, subjectType: SubjectType, subjectId: string, actor: Actor) {
  const open = await tx.approvalRequest.findFirst({ where: { subjectType, subjectId, status: { in: ["OPEN", "IN_REVIEW"] } } });
  if (!open) throw conflict("NOT_UNDER_REVIEW", "There is no open review to withdraw");
  const req = await lock(tx, open.id);
  await applyEffect(tx, req, "WITHDRAW", { actor });
  await tx.approvalRequest.update({ where: { id: req.id }, data: { status: "WITHDRAWN", decidedAt: new Date(), version: { increment: 1 } } });
  await audit(tx, actor, { action: "approval.withdrawn", subjectType, subjectId, orgId: req.orgId });
}

/** Automatic approval under an explicit rule, recorded as a decision by the system reviewer. */
export async function autoApprove(tx: Tx, req: ApprovalRequest, rule: string) {
  const system = { id: AUTO_APPROVER_ID, role: "SYSTEM", adminRole: "SUPER_ADMIN" as AdminRole };
  await tx.approvalRequest.update({ where: { id: req.id }, data: { status: "IN_REVIEW", assignedToId: AUTO_APPROVER_ID, claimedAt: new Date() } });
  const fresh = await tx.approvalRequest.findUniqueOrThrow({ where: { id: req.id } });
  return decide(req.id, system, { decision: "APPROVE", reasonCodes: [], note: `Approved automatically (rule ${rule})`, checklist: { [rule]: true }, version: fresh.version }, tx);
}

export const isOpen = (status: string) => status === "OPEN" || status === "IN_REVIEW";
export { FINAL as FINAL_STATUS };
