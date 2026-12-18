import prisma from "../config/prisma";
import { audit, SYSTEM } from "../lib/audit";
import { enqueue } from "../lib/outbox";

/** A request whose event has already started can no longer be approved: it expires and the subject goes back to draft. */
export async function withdrawForExpiry(requestId: string) {
  await prisma.$transaction(async (tx) => {
    const r = await tx.approvalRequest.findUnique({ where: { id: requestId } });
    if (!r || (r.status !== "OPEN" && r.status !== "IN_REVIEW")) return;
    if (r.subjectType === "EVENT_REVISION") {
      const rev = await tx.eventRevision.update({ where: { id: r.subjectId }, data: { status: "DRAFT" } });
      const event = await tx.event.findUniqueOrThrow({ where: { id: rev.eventId } });
      if (!event.liveRevisionId) {
        await tx.event.update({ where: { id: event.id }, data: { status: "DRAFT" } });
        await tx.performance.updateMany({ where: { eventId: event.id, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } });
      }
    } else if (r.subjectType === "PERFORMANCE_BATCH") {
      const ids = (r.snapshot as { performanceIds: string[] }).performanceIds;
      await tx.performance.updateMany({ where: { id: { in: ids }, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } });
    }
    await tx.approvalRequest.update({ where: { id: r.id }, data: { status: "EXPIRED", decidedAt: new Date() } });
    await audit(tx, SYSTEM, { action: "approval.expired", subjectType: r.subjectType, subjectId: r.subjectId, orgId: r.orgId });
    await enqueue(tx, "approval.decided", { requestId: r.id, subjectType: r.subjectType, orgId: r.orgId, decision: "EXPIRED", note: "The event date passed before the review finished." });
  });
}
