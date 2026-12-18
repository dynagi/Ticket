import { beforeEach, describe, expect, it } from "vitest";
import { api, makeUser, prisma, readyOrganisation, resetDb } from "./helpers";

describe("concurrency", () => {
  beforeEach(resetDb);

  it("lets exactly one of several reviewers claim a request", async () => {
    const owner = await makeUser();
    const reviewers = await Promise.all(Array.from({ length: 6 }, () => makeUser({ admin: "REVIEWER" })));
    const orgId = await readyOrganisation(owner);
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    const id = s.body.data.approvalRequestId;
    const results = await Promise.all(reviewers.map((r) => api().post(`/api/v1/admin/approvals/${id}/claim`).set(r.auth)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === "ALREADY_CLAIMED")).toBe(true);
  });

  it("applies one of two simultaneous decisions", async () => {
    const owner = await makeUser();
    const reviewer = await makeUser({ admin: "REVIEWER" });
    const orgId = await readyOrganisation(owner);
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    const id = s.body.data.approvalRequestId;
    const c = await api().post(`/api/v1/admin/approvals/${id}/claim`).set(reviewer.auth);
    const v = c.body.data.approval.version;
    const [a, b] = await Promise.all([
      api().post(`/api/v1/admin/approvals/${id}/decision`).set(reviewer.auth).send({ decision: "APPROVE", version: v }),
      api().post(`/api/v1/admin/approvals/${id}/decision`).set(reviewer.auth).send({ decision: "REJECT", version: v, reasonCodes: ["OTHER"], note: "no" }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await prisma.approvalDecision.count({ where: { requestId: id } })).toBe(1);
  });

  it("allows only one open review per subject even under a race", async () => {
    const owner = await makeUser();
    const orgId = await readyOrganisation(owner);
    const results = await Promise.all(Array.from({ length: 5 }, () => api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth)));
    expect(results.filter((r) => r.status === 202)).toHaveLength(1);
    expect(await prisma.approvalRequest.count({ where: { subjectId: orgId } })).toBe(1);
  });

  it("needs two different admins for a cancellation with many tickets sold", async () => {
    const owner = await makeUser();
    const r1 = await makeUser({ admin: "REVIEWER" });
    const r2 = await makeUser({ admin: "REVIEWER" });
    const orgId = await readyOrganisation(owner);
    await prisma.organisation.update({ where: { id: orgId }, data: { status: "APPROVED" } });
    const event = await prisma.event.create({ data: { orgId, category: "CONCERT", slug: "big-show", status: "PUBLISHED", createdById: owner.id } });
    await prisma.setting.create({ data: { key: "twoPerson.cancellationTickets", value: -1 } });
    const c = await api().post(`/api/v1/events/${event.id}/cancel-request`).set(owner.auth).send({ reason: "Venue flooded; cannot go ahead." });
    expect(c.status).toBe(202);
    const id = c.body.data.approvalRequestId;
    expect((await prisma.approvalRequest.findUniqueOrThrow({ where: { id } })).needsSecondApprover).toBe(true);

    const k1 = await api().post(`/api/v1/admin/approvals/${id}/claim`).set(r1.auth);
    const d1 = await api().post(`/api/v1/admin/approvals/${id}/decision`).set(r1.auth).send({ decision: "APPROVE", version: k1.body.data.approval.version });
    expect(d1.body.data.awaitingSecondApprover).toBe(true);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe("CANCELLATION_REQUESTED");
    // The same admin cannot give the second approval.
    expect((await api().post(`/api/v1/admin/approvals/${id}/claim`).set(r1.auth)).body.error.code).toBe("AWAITING_SECOND_APPROVER");
    const k2 = await api().post(`/api/v1/admin/approvals/${id}/claim`).set(r2.auth);
    const d2 = await api().post(`/api/v1/admin/approvals/${id}/decision`).set(r2.auth).send({ decision: "APPROVE", version: k2.body.data.approval.version });
    expect(d2.body.data.awaitingSecondApprover).toBe(false);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe("CANCELLED");
  });
});
