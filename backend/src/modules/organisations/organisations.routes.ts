import { Router } from "express";
import { z } from "zod";
import prisma from "../../config/prisma";
import { env } from "../../config/env";
import { actorOf } from "../../lib/audit";
import { notFound } from "../../lib/errors";
import { ifMatch, ok, page, paged, parse, param } from "../../lib/http";
import { IFSC, PAN, PHONE, PINCODE } from "../../lib/india";
import { authenticate } from "../../middleware/authenticate";
import { requireOrg } from "./policy";
import * as orgs from "./organisations.service";

const CATEGORIES = ["MOVIE", "CONCERT", "COMEDY", "THEATRE", "SPORTS", "WORKSHOP", "CONFERENCE", "FESTIVAL", "KIDS", "OTHER"] as const;
const ROLES = ["OWNER", "MANAGER", "EDITOR", "BOX_OFFICE", "FINANCE"] as const;
const upper = z.string().trim().toUpperCase();

const orgFields = {
  legalName: z.string().trim().min(2).max(200),
  displayName: z.string().trim().min(2).max(120),
  type: z.enum(["INDIVIDUAL", "PROPRIETORSHIP", "PARTNERSHIP", "COMPANY", "TRUST_OR_SOCIETY"]),
  categories: z.array(z.enum(CATEGORIES)).min(1).max(10),
  pan: upper.regex(PAN, "Enter a valid PAN").optional().nullable(),
  gstin: upper.length(15, "A GSTIN has 15 characters").optional().nullable(),
  contactEmail: z.string().trim().toLowerCase().email(),
  contactPhone: z.string().trim().regex(PHONE, "Enter a 10-digit Indian mobile number"),
  addressLine: z.string().trim().min(5).max(300),
  cityId: z.string().min(1),
  postcode: z.string().trim().regex(PINCODE, "Enter a 6-digit PIN code"),
  website: z.string().trim().url().max(300).optional().nullable(),
  logoMediaId: z.string().optional().nullable(),
};
const createBody = z.object(orgFields).strict();
const patchBody = z.object(orgFields).partial().strict();

const publicOrg = <T extends { commissionBps?: number }>(o: T) => o;

// Mounted behind authenticate (see app.ts).
const router = Router();

router.post("/organisations", async (req, res) => {
  const body = parse(createBody, req.body);
  if (!(await prisma.city.findUnique({ where: { id: body.cityId } }))) throw notFound("City");
  const org = await orgs.createOrganisation(req.auth!.userId, body, actorOf(req));
  ok(res, { organisation: org }, 201);
});

router.get("/organisations/mine", async (req, res) => {
  const rows = await prisma.organisationMember.findMany({
    where: { userId: req.auth!.userId, status: "ACTIVE" },
    include: { org: true },
    orderBy: { createdAt: "asc" },
  });
  ok(res, { organisations: rows.map((m) => ({ role: m.role, organisation: publicOrg(m.org) })) });
});

router.get("/organisations/:orgId", async (req, res) => {
  const member = await requireOrg(req, param(req, "orgId"), "org.read");
  const org = await prisma.organisation.findUniqueOrThrow({
    where: { id: param(req, "orgId") },
    include: { documents: { orderBy: { createdAt: "asc" } }, city: true },
  });
  const openReview = await prisma.approvalRequest.findFirst({
    where: { orgId: org.id, subjectType: "ORGANISATION", subjectId: org.id },
    orderBy: { submittedAt: "desc" },
    select: { id: true, status: true, round: true, submittedAt: true, decidedAt: true },
  });
  ok(res, { organisation: org, myRole: member.role, latestReview: openReview });
});

router.patch("/organisations/:orgId", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "org.edit");
  const body = parse(patchBody, req.body);
  if (body.cityId && !(await prisma.city.findUnique({ where: { id: body.cityId } }))) throw notFound("City");
  const org = await orgs.updateOrganisation(param(req, "orgId"), ifMatch(req), body, actorOf(req));
  ok(res, { organisation: org });
});

router.post("/organisations/:orgId/submit", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "org.submit");
  const r = await orgs.submitOrganisation(param(req, "orgId"), actorOf(req));
  ok(res, { approvalRequestId: r.request.id, status: r.request.status, priority: r.request.priority, slaDueAt: r.request.slaDueAt, warnings: r.warnings }, 202);
});

router.post("/organisations/:orgId/withdraw", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "org.submit");
  await orgs.withdrawOrganisation(param(req, "orgId"), actorOf(req));
  ok(res, { withdrawn: true });
});

// ---- KYC documents
const KYC_TYPES = ["PAN_CARD", "GST_CERTIFICATE", "INCORPORATION_CERTIFICATE", "OWNER_ID_PROOF", "ADDRESS_PROOF", "CANCELLED_CHEQUE", "VENUE_LICENCE", "PERFORMANCE_LICENCE", "OTHER"] as const;

router.post("/organisations/:orgId/documents", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "kyc.edit");
  const body = parse(z.object({ type: z.enum(KYC_TYPES), mediaId: z.string().min(1), expiresOn: z.coerce.date().optional().nullable() }).strict(), req.body);
  ok(res, { document: await orgs.addDocument(param(req, "orgId"), body, actorOf(req)) }, 201);
});

router.delete("/organisations/:orgId/documents/:docId", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "kyc.edit");
  await orgs.removeDocument(param(req, "orgId"), param(req, "docId"), actorOf(req));
  ok(res, { removed: true });
});

// ---- payout accounts
router.get("/organisations/:orgId/payout-accounts", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "money");
  const rows = await prisma.payoutAccount.findMany({ where: { orgId: param(req, "orgId") }, orderBy: { createdAt: "asc" } });
  ok(res, { payoutAccounts: rows.map(orgs.maskAccount) });
});

router.post("/organisations/:orgId/payout-accounts", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "money");
  const body = parse(z.object({
    holderName: z.string().trim().min(2).max(200),
    bankName: z.string().trim().min(2).max(100),
    accountNumber: z.string().trim().regex(/^\d{9,18}$/, "Enter the account number (9 to 18 digits)"),
    ifsc: upper.regex(IFSC, "Enter a valid IFSC"),
    upiId: z.string().trim().regex(/^[\w.-]{2,64}@[a-zA-Z]{2,64}$/, "Enter a valid UPI ID").optional().nullable(),
  }).strict(), req.body);
  const acc = await orgs.addPayoutAccount(param(req, "orgId"), body, actorOf(req));
  ok(res, { payoutAccount: orgs.maskAccount(acc) }, 201);
});

// ---- team
router.get("/organisations/:orgId/members", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "members.read");
  const rows = await prisma.organisationMember.findMany({
    where: { orgId: param(req, "orgId"), status: "ACTIVE" },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  ok(res, { members: rows.map((m) => ({ id: m.id, role: m.role, joinedAt: m.joinedAt, user: m.user })) });
});

router.post("/organisations/:orgId/invites", async (req, res) => {
  const me = await requireOrg(req, param(req, "orgId"), "members.invite");
  const body = parse(z.object({ email: z.string().trim().toLowerCase().email(), role: z.enum(ROLES) }).strict(), req.body);
  const appUrl = env.CLIENT_URL.split(",")[0].trim().replace(/\/$/, "");
  ok(res, { invite: await orgs.invite(param(req, "orgId"), { userId: me.userId, role: me.role }, body, actorOf(req), appUrl) }, 201);
});

router.post("/invites/:token/accept", async (req, res) => {
  const m = await orgs.acceptInvite(param(req, "token"), req.auth!.userId, actorOf(req));
  ok(res, { membership: { orgId: m.orgId, role: m.role } });
});

router.patch("/organisations/:orgId/members/:memberId", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "members.manage");
  const { role } = parse(z.object({ role: z.enum(ROLES) }).strict(), req.body);
  const m = await orgs.changeRole(param(req, "orgId"), param(req, "memberId"), role, actorOf(req));
  ok(res, { member: { id: m.id, role: m.role } });
});

router.delete("/organisations/:orgId/members/:memberId", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "members.manage");
  await orgs.removeMember(param(req, "orgId"), param(req, "memberId"), actorOf(req));
  ok(res, { removed: true });
});

// ---- the organiser's view of its reviews (internal comments and reviewer identities are never shown)
const organiserView = async (id: string) => {
  const r = await prisma.approvalRequest.findUnique({
    where: { id },
    include: {
      decisions: { orderBy: { createdAt: "asc" }, select: { decision: true, reasonCodes: true, note: true, createdAt: true } },
      comments: { where: { visibility: "ORGANISER" }, orderBy: { createdAt: "asc" }, select: { id: true, field: true, body: true, createdAt: true, authorId: true } },
    },
  });
  if (!r) return null;
  const { assignedToId: _a, riskScore: _r, autoChecks, snapshot: _s, ...rest } = r;
  const warnings = ((autoChecks as { blocking: boolean; message: string; field?: string }[] | null) ?? []).map((c) => ({ field: c.field, message: c.message }));
  return { ...rest, warnings, decisions: r.decisions.filter((d) => d.decision !== "ESCALATE") };
};

router.get("/organisations/:orgId/approvals", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "approvals.read");
  const { limit, cursor } = page(req.query);
  const rows = await prisma.approvalRequest.findMany({
    where: { orgId: param(req, "orgId") },
    orderBy: { submittedAt: "desc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, subjectType: true, subjectId: true, round: true, status: true, submittedAt: true, decidedAt: true, slaDueAt: true },
  });
  const { items, nextCursor } = paged(rows, limit);
  ok(res, { approvals: items }, 200, { nextCursor });
});

router.get("/organisations/:orgId/approvals/:id", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "approvals.read");
  const view = await organiserView(param(req, "id"));
  if (!view || view.orgId !== param(req, "orgId")) throw notFound("Approval request");
  ok(res, { approval: view });
});

router.post("/organisations/:orgId/approvals/:id/comments", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "approvals.comment");
  const r = await prisma.approvalRequest.findUnique({ where: { id: param(req, "id") } });
  if (!r || r.orgId !== param(req, "orgId")) throw notFound("Approval request");
  const body = parse(z.object({ body: z.string().trim().min(1).max(4000), field: z.string().max(100).optional() }).strict(), req.body);
  const c = await prisma.reviewComment.create({ data: { requestId: r.id, authorId: req.auth!.userId, body: body.body, field: body.field, visibility: "ORGANISER" } });
  ok(res, { comment: c }, 201);
});

export default router;
