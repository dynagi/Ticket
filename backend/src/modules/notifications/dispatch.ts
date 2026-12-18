import type { OutboxMessage } from "@prisma/client";
import prisma from "../../config/prisma";
import { sendMail } from "./mailer";

type P = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const pretty = (t: unknown) => s(t).toLowerCase().replaceAll("_", " ");

async function orgPeople(orgId: string, roles = ["OWNER", "MANAGER"]) {
  const rows = await prisma.organisationMember.findMany({
    where: { orgId, status: "ACTIVE", role: { in: roles as never[] } },
    include: { user: { select: { id: true, email: true } } },
  });
  return rows.map((r) => r.user);
}
async function admins(roles = ["SUPER_ADMIN", "REVIEWER"]) {
  return prisma.user.findMany({ where: { role: "ADMIN", status: "ACTIVE", adminRole: { in: roles as never[] } }, select: { id: true, email: true } });
}

async function notify(users: { id: string; email: string }[], n: { kind: string; title: string; body: string; link?: string; email?: boolean }) {
  if (!users.length) return;
  await prisma.notification.createMany({ data: users.map((u) => ({ userId: u.id, kind: n.kind, title: n.title, body: n.body, link: n.link ?? null })) });
  if (n.email) for (const u of users) await sendMail({ to: u.email, subject: n.title, text: `${n.body}${n.link ? `\n\n${n.link}` : ""}` });
}

const DECIDED: Record<string, string> = { APPROVE: "approved", REJECT: "not approved", REQUEST_CHANGES: "sent back for changes" };

/** One handler per topic: who hears about it, and how. */
const handlers: Record<string, (p: P) => Promise<void>> = {
  "auth.verify_email": async (p) => sendMail({ to: s(p.email), subject: "Confirm your AURA email", text: `Hi ${s(p.name)},\n\nConfirm your email to finish setting up your account:\n${s(p.link)}\n\nThe link works for 48 hours.` }),
  "auth.reset_password": async (p) => sendMail({ to: s(p.email), subject: "Reset your AURA password", text: `Hi ${s(p.name)},\n\nReset your password here (valid for 30 minutes):\n${s(p.link)}\n\nIf you did not ask for this, ignore this email.` }),
  "auth.locked": async (p) => sendMail({ to: s(p.email), subject: "Your AURA account was locked", text: `Hi ${s(p.name)},\n\nAfter several failed sign-in attempts your account is locked for ${s(p.minutes)} minutes. If this was not you, reset your password.` }),
  "member.invited": async (p) => sendMail({ to: s(p.email), subject: `Join ${s(p.orgName)} on AURA`, text: `You have been invited to join ${s(p.orgName)} as ${pretty(p.role)}.\n\nAccept the invitation (valid for 7 days):\n${s(p.link)}` }),
  "approval.submitted": async (p) => notify(await admins(), { kind: "approval.submitted", title: `New ${pretty(p.subjectType)} to review`, body: `Priority ${pretty(p.priority)}.`, link: `/admin/approvals/${s(p.requestId)}` }),
  "approval.assigned": async (p) => {
    const u = await prisma.user.findUnique({ where: { id: s(p.userId) }, select: { id: true, email: true } });
    if (u) await notify([u], { kind: "approval.assigned", title: "A review was assigned to you", body: "Open the review queue to start.", link: `/admin/approvals/${s(p.requestId)}` });
  },
  "approval.escalated": async (p) => notify(await admins(["SUPER_ADMIN"]), { kind: "approval.escalated", title: "A review was escalated to you", body: "A reviewer asked a super admin to decide.", link: `/admin/approvals/${s(p.requestId)}`, email: true }),
  "approval.needs_second": async (p) => notify(await admins(), { kind: "approval.needs_second", title: "A second approval is needed", body: "One admin has approved; a different admin must confirm.", link: `/admin/approvals/${s(p.requestId)}` }),
  "approval.sla_warning": async (p) => {
    const u = p.assignedToId ? await prisma.user.findMany({ where: { id: s(p.assignedToId) }, select: { id: true, email: true } }) : await admins();
    await notify(u, { kind: "approval.sla_warning", title: "A review is nearly due", body: `${pretty(p.subjectType)} review is due soon.`, link: `/admin/approvals/${s(p.requestId)}` });
  },
  "approval.sla_breached": async (p) => notify(await admins(["SUPER_ADMIN"]), { kind: "approval.sla_breached", title: "A review is overdue", body: `${pretty(p.subjectType)} review (${pretty(p.priority)}) has passed its due time.`, link: `/admin/approvals/${s(p.requestId)}`, email: p.priority === "URGENT" || p.priority === "HIGH" }),
  "approval.decided": async (p) => {
    if (p.subjectType === "PAYOUT") return;
    const verdict = DECIDED[s(p.decision)] ?? pretty(p.decision);
    const reasons = Array.isArray(p.reasonCodes) && p.reasonCodes.length ? `\nReasons: ${(p.reasonCodes as string[]).map(pretty).join(", ")}` : "";
    await notify(await orgPeople(s(p.orgId)), {
      kind: "approval.decided",
      title: `Your ${pretty(p.subjectType)} was ${verdict}`,
      body: `${p.note ? s(p.note) : "No further notes."}${reasons}`,
      link: `/organiser/${s(p.orgId)}/approvals/${s(p.requestId)}`,
      email: true,
    });
  },
  "approval.comment": async (p) => notify(await orgPeople(s(p.orgId)), { kind: "approval.comment", title: "A reviewer left a comment", body: "Open the review to read and reply.", link: `/organiser/${s(p.orgId)}/approvals/${s(p.requestId)}` }),
  "event.cancelled": async (p) => notify(await orgPeople(s(p.orgId)), { kind: "event.cancelled", title: "Your event was cancelled", body: `Reason: ${s(p.reason)}. Ticket holders will be refunded.`, email: true }),
  "event.suspended": async (p) => notify(await orgPeople(s(p.orgId)), { kind: "event.suspended", title: "Your event was suspended", body: `Reason: ${s(p.reason)}. Contact AURA support to resolve it.`, email: true }),
  "org.suspended": async (p) => notify(await orgPeople(s(p.orgId), ["OWNER", "MANAGER", "FINANCE"]), { kind: "org.suspended", title: "Your organisation was suspended", body: `Reason: ${s(p.reason)}. Sales and payouts are on hold.`, email: true }),
  "org.payout_account_added": async (p) => notify(await orgPeople(s(p.orgId), ["OWNER", "FINANCE"]), { kind: "security", title: "A bank account was added", body: `An account ending ${s(p.last4)} was added for payouts. If this was not your team, contact AURA support now.`, email: true }),
};

/**
 * Timestamps are stored as UTC without a zone (Prisma's convention), so SQL compares against UTC "now".
 * Claims a batch of due messages (rows locked with SKIP LOCKED, so several workers never take
 * the same one), delivers them, and backs off exponentially on failure. After 8 attempts a message is DEAD.
 */
export async function dispatchOutbox(batch = 25) {
  const claimed = await prisma.$queryRaw<OutboxMessage[]>`
    UPDATE "OutboxMessage" SET "nextAttemptAt" = (now() AT TIME ZONE 'UTC') + interval '5 minutes', attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM "OutboxMessage"
      WHERE status IN ('PENDING','FAILED') AND "nextAttemptAt" <= (now() AT TIME ZONE 'UTC')
      ORDER BY "createdAt" LIMIT ${batch} FOR UPDATE SKIP LOCKED)
    RETURNING *`;
  for (const m of claimed) {
    try {
      const h = handlers[m.topic];
      if (h) await h(m.payload as P);
      await prisma.outboxMessage.update({ where: { id: m.id }, data: { status: "SENT", lastError: null } });
    } catch (e) {
      const dead = m.attempts >= 8;
      await prisma.outboxMessage.update({
        where: { id: m.id },
        data: { status: dead ? "DEAD" : "FAILED", lastError: String((e as Error).message).slice(0, 500), nextAttemptAt: new Date(Date.now() + 2 ** m.attempts * 30_000) },
      });
      if (dead) console.error(`[outbox] message ${m.id} (${m.topic}) is DEAD: ${(e as Error).message}`);
    }
  }
  return claimed.length;
}
