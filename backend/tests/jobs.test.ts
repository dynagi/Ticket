import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, makeUser, prisma, readyOrganisation, resetDb } from "./helpers";
import { approvalsSla } from "../src/jobs/jobs";
import { dispatchOutbox } from "../src/modules/notifications/dispatch";
import * as mailer from "../src/modules/notifications/mailer";

const HOUR = 3_600_000;

describe("background jobs", () => {
  beforeEach(resetDb);

  async function openRequest() {
    const owner = await makeUser();
    await makeUser({ admin: "SUPER_ADMIN" });
    const orgId = await readyOrganisation(owner);
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    return s.body.data.approvalRequestId as string;
  }

  it("warns at 75% of the review window and escalates once when overdue", async () => {
    const id = await openRequest();
    await prisma.approvalRequest.update({ where: { id }, data: { submittedAt: new Date(Date.now() - 20 * HOUR), slaDueAt: new Date(Date.now() + 4 * HOUR) } });
    await approvalsSla();
    expect((await prisma.approvalRequest.findUniqueOrThrow({ where: { id } })).slaWarnedAt).not.toBeNull();
    expect(await prisma.outboxMessage.count({ where: { topic: "approval.sla_warning" } })).toBe(1);

    await prisma.approvalRequest.update({ where: { id }, data: { slaDueAt: new Date(Date.now() - 1000) } });
    await approvalsSla();
    await approvalsSla();
    expect(await prisma.outboxMessage.count({ where: { topic: "approval.sla_breached" } })).toBe(1);
  });

  it("raises a LOW request to NORMAL instead of escalating", async () => {
    const id = await openRequest();
    await prisma.approvalRequest.update({ where: { id }, data: { priority: "LOW", slaDueAt: new Date(Date.now() - 1000) } });
    await approvalsSla();
    const r = await prisma.approvalRequest.findUniqueOrThrow({ where: { id } });
    expect(r.priority).toBe("NORMAL");
    expect(r.slaDueAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("releases a claim nobody has worked on", async () => {
    const id = await openRequest();
    const reviewer = await makeUser({ admin: "REVIEWER" });
    await api().post(`/api/v1/admin/approvals/${id}/claim`).set(reviewer.auth);
    await prisma.approvalRequest.update({ where: { id }, data: { claimedAt: new Date(Date.now() - 3 * HOUR) } });
    await approvalsSla();
    expect(await prisma.approvalRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "OPEN", assignedToId: null });
  });

  it("retries failed deliveries with backoff, then gives up", async () => {
    await prisma.outboxMessage.create({ data: { topic: "auth.verify_email", payload: { email: "x@example.test", name: "X", link: "http://l" } } });
    const spy = vi.spyOn(mailer, "sendMail").mockRejectedValue(new Error("provider down"));
    await dispatchOutbox();
    let m = await prisma.outboxMessage.findFirstOrThrow();
    expect(m).toMatchObject({ status: "FAILED", attempts: 1, lastError: "provider down" });
    expect(m.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    // Not due yet: not retried.
    expect(await dispatchOutbox()).toBe(0);
    await prisma.outboxMessage.update({ where: { id: m.id }, data: { attempts: 8, nextAttemptAt: new Date(0) } });
    await dispatchOutbox();
    m = await prisma.outboxMessage.findFirstOrThrow();
    expect(m.status).toBe("DEAD");
    spy.mockRestore();
  });
});
