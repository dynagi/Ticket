import { beforeEach, describe, expect, it } from "vitest";
import { api, decide, deliver, makeUser, orgBody, prisma, readyOrganisation, resetDb, upload, pdf, png } from "./helpers";
import { decrypt } from "../src/lib/crypto";

describe("organiser onboarding and approval", () => {
  beforeEach(resetDb);

  it("needs a verified email to create an organisation", async () => {
    const u = await makeUser({ verified: false });
    const r = await api().post("/api/v1/organisations").set(u.auth).send(orgBody());
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("lists every blocking problem on submit", async () => {
    const owner = await makeUser();
    const r = await api().post("/api/v1/organisations").set(owner.auth).send(orgBody());
    const orgId = r.body.data.organisation.id;
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    expect(s.status).toBe(422);
    expect(s.body.error.code).toBe("SUBMISSION_CHECKS_FAILED");
    const fields = s.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["documents.PAN_CARD", "documents.INCORPORATION_CERTIFICATE", "payoutAccounts"]));
  });

  it("goes through changes requested, resubmission and approval", async () => {
    const owner = await makeUser();
    const reviewer = await makeUser({ admin: "REVIEWER" });
    const orgId = await readyOrganisation(owner);

    // The account number is stored encrypted and shown masked.
    const acc = await prisma.payoutAccount.findFirstOrThrow({ where: { orgId } });
    expect(acc.accountNumberEnc).not.toContain("50100123456789");
    expect(decrypt(acc.accountNumberEnc)).toBe("50100123456789");
    const list = await api().get(`/api/v1/organisations/${orgId}/payout-accounts`).set(owner.auth);
    expect(list.body.data.payoutAccounts[0].accountNumber).toBe("XXXXXX6789");

    const s1 = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    expect(s1.status).toBe(202);
    const req1 = s1.body.data.approvalRequestId;

    // Locked while under review; a second submission is refused.
    expect((await api().patch(`/api/v1/organisations/${orgId}`).set(owner.auth).set("If-Match", "1").send({ website: "https://skyline.example" })).body.error.code).toBe("ALREADY_UNDER_REVIEW");
    expect((await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth)).status).toBe(409);

    // The queue shows it; a decision needs reasons and a note.
    const q = await api().get("/api/v1/admin/approvals").set(reviewer.auth);
    expect(q.body.data.approvals.map((a: { id: string }) => a.id)).toContain(req1);
    const noReason = await decide(reviewer, req1, "REQUEST_CHANGES");
    expect(noReason.body.error.code).toBe("REASON_REQUIRED");

    await api().post(`/api/v1/admin/approvals/${req1}/comments`).set(reviewer.auth).send({ body: "Looked up MCA record", visibility: "INTERNAL" });
    await api().post(`/api/v1/admin/approvals/${req1}/comments`).set(reviewer.auth).send({ body: "Address proof is blurred", field: "documents.ADDRESS_PROOF" });
    const fresh = await prisma.approvalRequest.findUniqueOrThrow({ where: { id: req1 } });
    const back = await api().post(`/api/v1/admin/approvals/${req1}/decision`).set(reviewer.auth)
      .send({ decision: "REQUEST_CHANGES", reasonCodes: ["INCOMPLETE_INFORMATION"], note: "Upload a clearer address proof.", version: fresh.version });
    expect(back.status).toBe(200);
    expect((await prisma.organisation.findUniqueOrThrow({ where: { id: orgId } })).status).toBe("CHANGES_REQUESTED");

    // The organiser sees reasons and organiser comments, never internal notes or who reviewed.
    const view = await api().get(`/api/v1/organisations/${orgId}/approvals/${req1}`).set(owner.auth);
    expect(view.status).toBe(200);
    expect(view.body.data.approval.decisions[0]).toMatchObject({ decision: "REQUEST_CHANGES", reasonCodes: ["INCOMPLETE_INFORMATION"], note: "Upload a clearer address proof." });
    expect(view.body.data.approval.decisions[0].reviewerId).toBeUndefined();
    expect(view.body.data.approval.comments.map((c: { body: string }) => c.body)).toEqual(["Address proof is blurred"]);
    expect(JSON.stringify(view.body)).not.toContain("MCA record");

    // The organiser is told, by email and in the app.
    await deliver();
    const notes = await api().get("/api/v1/me/notifications").set(owner.auth);
    expect(notes.body.data.notifications.some((n: { title: string }) => n.title.includes("sent back for changes"))).toBe(true);

    // Edit, resubmit (round 2), approve.
    const org = await prisma.organisation.findUniqueOrThrow({ where: { id: orgId } });
    expect((await api().patch(`/api/v1/organisations/${orgId}`).set(owner.auth).set("If-Match", String(org.version)).send({ addressLine: "14 Marine Drive, Churchgate" })).status).toBe(200);
    const s2 = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    expect(s2.status).toBe(202);
    const r2 = await prisma.approvalRequest.findUniqueOrThrow({ where: { id: s2.body.data.approvalRequestId } });
    expect(r2.round).toBe(2);
    expect((await decide(reviewer, r2.id, "APPROVE")).status).toBe(200);
    const approved = await prisma.organisation.findUniqueOrThrow({ where: { id: orgId }, include: { documents: true, payoutAccounts: true } });
    expect(approved.status).toBe("APPROVED");
    expect(approved.documents.every((d) => d.status === "VERIFIED")).toBe(true);
    expect(approved.payoutAccounts[0].verifiedAt).not.toBeNull();

    // Verified details are now locked.
    const locked = await api().patch(`/api/v1/organisations/${orgId}`).set(owner.auth).set("If-Match", String(approved.version)).send({ pan: "ZZZZZ9999Z" });
    expect(locked.body.error.code).toBe("ORG_LOCKED");
    expect(await prisma.auditLog.count({ where: { orgId, action: { startsWith: "approval." } } })).toBeGreaterThanOrEqual(4);
  });

  it("stops reviewers deciding for their own organisation, and stale decisions", async () => {
    const owner = await makeUser();
    const insider = await makeUser({ admin: "REVIEWER" });
    const reviewer = await makeUser({ admin: "REVIEWER" });
    const orgId = await readyOrganisation(owner);
    const inv = await api().post(`/api/v1/organisations/${orgId}/invites`).set(owner.auth).send({ email: insider.email, role: "EDITOR" });
    await api().post(`/api/v1/invites/${inv.body.data.invite.token}/accept`).set(insider.auth);
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    const id = s.body.data.approvalRequestId;

    const mine = await api().post(`/api/v1/admin/approvals/${id}/claim`).set(insider.auth);
    expect(mine.status).toBe(403);
    expect(mine.body.error.code).toBe("CONFLICT_OF_INTEREST");

    const c = await api().post(`/api/v1/admin/approvals/${id}/claim`).set(reviewer.auth);
    const stale = await api().post(`/api/v1/admin/approvals/${id}/decision`).set(reviewer.auth).send({ decision: "APPROVE", version: c.body.data.approval.version - 1 });
    expect(stale.body.error.code).toBe("VERSION_CONFLICT");
  });

  it("finance admins cannot approve listings; support cannot see the queue", async () => {
    const owner = await makeUser();
    const finance = await makeUser({ admin: "FINANCE" });
    const support = await makeUser({ admin: "SUPPORT" });
    const orgId = await readyOrganisation(owner);
    const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
    expect((await api().post(`/api/v1/admin/approvals/${s.body.data.approvalRequestId}/claim`).set(finance.auth)).status).toBe(403);
    expect((await api().get("/api/v1/admin/approvals").set(support.auth)).status).toBe(403);
    expect((await api().get("/api/v1/admin/approvals").set(owner.auth)).status).toBe(403);
  });

  it("manages the team with roles, protects the last owner, and revokes access at once", async () => {
    const owner = await makeUser();
    const manager = await makeUser();
    const editor = await makeUser();
    const orgId = await readyOrganisation(owner);

    const i1 = await api().post(`/api/v1/organisations/${orgId}/invites`).set(owner.auth).send({ email: manager.email, role: "MANAGER" });
    expect(i1.status).toBe(201);
    // The invitation only works for the address it was sent to.
    expect((await api().post(`/api/v1/invites/${i1.body.data.invite.token}/accept`).set(editor.auth)).body.error.code).toBe("INVITE_EMAIL_MISMATCH");
    expect((await api().post(`/api/v1/invites/${i1.body.data.invite.token}/accept`).set(manager.auth)).status).toBe(200);

    // Managers invite editors but not finance; only owners manage roles.
    expect((await api().post(`/api/v1/organisations/${orgId}/invites`).set(manager.auth).send({ email: "x@example.test", role: "FINANCE" })).status).toBe(403);
    const i2 = await api().post(`/api/v1/organisations/${orgId}/invites`).set(manager.auth).send({ email: editor.email, role: "EDITOR" });
    await api().post(`/api/v1/invites/${i2.body.data.invite.token}/accept`).set(editor.auth);
    const members = (await api().get(`/api/v1/organisations/${orgId}/members`).set(editor.auth)).body.data.members;
    expect(members).toHaveLength(3);
    const ownerMember = members.find((m: { user: { id: string } }) => m.user.id === owner.id);
    const editorMember = members.find((m: { user: { id: string } }) => m.user.id === editor.id);
    expect((await api().delete(`/api/v1/organisations/${orgId}/members/${editorMember.id}`).set(manager.auth)).status).toBe(403);

    // Editors cannot submit or see money.
    expect((await api().post(`/api/v1/organisations/${orgId}/submit`).set(editor.auth)).status).toBe(403);
    expect((await api().get(`/api/v1/organisations/${orgId}/payout-accounts`).set(editor.auth)).status).toBe(403);

    expect((await api().patch(`/api/v1/organisations/${orgId}/members/${ownerMember.id}`).set(owner.auth).send({ role: "MANAGER" })).body.error.code).toBe("LAST_OWNER");

    expect((await api().delete(`/api/v1/organisations/${orgId}/members/${editorMember.id}`).set(owner.auth)).status).toBe(200);
    // Removed: the organisation no longer exists for them.
    expect((await api().get(`/api/v1/organisations/${orgId}`).set(editor.auth)).status).toBe(404);
  });

  it("hides other organisations behind 404 and guards private files", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const support = await makeUser({ admin: "SUPPORT" });
    const orgA = await readyOrganisation(a);
    expect((await api().get(`/api/v1/organisations/${orgA}`).set(b.auth)).status).toBe(404);
    expect((await api().get(`/api/v1/organisations/${orgA}/payout-accounts`).set(b.auth)).status).toBe(404);

    const doc = await prisma.kycDocument.findFirstOrThrow({ where: { orgId: orgA } });
    const url = `/api/v1/media/${doc.mediaId}/content`;
    expect((await api().get(url)).status).toBe(404);
    expect((await api().get(url).set(b.auth)).status).toBe(404);
    expect((await api().get(url).set(a.auth)).status).toBe(200);
    // Admin views are allowed and audit-logged.
    expect((await api().get(url).set(support.auth)).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: "kyc.viewed", subjectId: doc.mediaId } })).toBe(1);
  });

  it("rejects uploads whose content does not match their type", async () => {
    const owner = await makeUser();
    const r = await api().post("/api/v1/organisations").set(owner.auth).send(orgBody());
    const orgId = r.body.data.organisation.id;
    await expect(upload(owner, orgId, "POSTER", pdf(), "image/png")).rejects.toThrow(/CONTENT_MISMATCH/);
    const id = await upload(owner, orgId, "POSTER", png(800, 1200), "image/png");
    const m = await api().get(`/api/v1/media/${id}`);
    expect(m.body.data.media).toMatchObject({ width: 800, height: 1200, status: "READY" });
  });
});
