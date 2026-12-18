import type { Request } from "express";
import { Prisma } from "@prisma/client";
import type { Db } from "../config/prisma";

export interface Actor {
  id: string | null;
  role: string;
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export const SYSTEM: Actor = { id: null, role: "SYSTEM" };
export const AUTO_APPROVER_ID = "system-auto-approver";

export function actorOf(req: Request): Actor {
  const a = req.auth;
  return {
    id: a?.userId ?? null,
    role: a ? (a.adminRole ?? a.role) : "ANONYMOUS",
    ip: req.ip,
    userAgent: req.header("user-agent")?.slice(0, 300),
    requestId: req.requestId,
  };
}

const SECRET = /password|token|secret|accountNumber|mfa/i;
function redact(v: unknown): unknown {
  if (v == null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(redact);
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET.test(k) ? "[redacted]" : redact(x)]));
}

/** Writes one append-only audit row. Call it inside the same transaction as the change. */
export async function audit(
  db: Db,
  actor: Actor,
  e: { action: string; subjectType: string; subjectId: string; orgId?: string | null; before?: unknown; after?: unknown; reason?: string | null },
) {
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      actorRole: actor.role,
      orgId: e.orgId ?? null,
      action: e.action,
      subjectType: e.subjectType,
      subjectId: e.subjectId,
      before: e.before === undefined ? Prisma.JsonNull : (redact(e.before) as Prisma.InputJsonValue),
      after: e.after === undefined ? Prisma.JsonNull : (redact(e.after) as Prisma.InputJsonValue),
      reason: e.reason ?? null,
      ip: actor.ip,
      userAgent: actor.userAgent,
      requestId: actor.requestId,
    },
  });
}
