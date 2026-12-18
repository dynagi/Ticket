import type { Organisation, OrgRole, Prisma } from "@prisma/client";
import prisma, { type Tx } from "../../config/prisma";
import { audit, type Actor } from "../../lib/audit";
import { encrypt } from "../../lib/crypto";
import { badRequest, conflict, forbidden, invalidTransition, notFound, unprocessable } from "../../lib/errors";
import { isGstin, panOfGstin, PAN } from "../../lib/india";
import { enqueue } from "../../lib/outbox";
import { uniqueSlug } from "../../lib/slug";
import { hashToken, randomToken } from "../../lib/tokens";
import { openRequest, registerEffects, withdraw } from "../approvals/engine";
import type { Check } from "../approvals/reasons";

const EDITABLE_ALWAYS = ["displayName", "contactEmail", "contactPhone", "website", "logoMediaId", "categories"] as const;
const SENSITIVE = ["legalName", "type", "pan", "gstin", "addressLine", "cityId", "postcode"] as const;

export async function createOrganisation(userId: string, data: Omit<Prisma.OrganisationUncheckedCreateInput, "slug">, actor: Actor) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.emailVerifiedAt) throw forbidden("EMAIL_NOT_VERIFIED", "Verify your email before creating an organisation");
  return prisma.$transaction(async (tx) => {
    const org = await tx.organisation.create({
      data: { ...data, slug: uniqueSlug(data.displayName), status: "DRAFT" },
    });
    await tx.organisationMember.create({ data: { orgId: org.id, userId, role: "OWNER", status: "ACTIVE", joinedAt: new Date() } });
    await audit(tx, actor, { action: "organisation.created", subjectType: "Organisation", subjectId: org.id, orgId: org.id, after: org });
    return org;
  });
}

export async function updateOrganisation(orgId: string, version: number, patch: Partial<Organisation>, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const org = await tx.organisation.findUniqueOrThrow({ where: { id: orgId } });
    if (org.version !== version) throw conflict("VERSION_CONFLICT", "Someone else changed this; reload it", { version: org.version });
    const editable = org.status === "DRAFT" || org.status === "CHANGES_REQUESTED";
    const touched = SENSITIVE.filter((k) => k in patch && (patch as Record<string, unknown>)[k] !== (org as Record<string, unknown>)[k]);
    if (!editable && touched.length) {
      throw conflict("ORG_LOCKED", `These details are verified and locked: ${touched.join(", ")}. Contact AURA support to change them.`);
    }
    if (org.status === "PENDING_REVIEW") throw conflict("ALREADY_UNDER_REVIEW", "Withdraw the submission before editing");
    const allowed = editable ? [...EDITABLE_ALWAYS, ...SENSITIVE] : EDITABLE_ALWAYS;
    const data = Object.fromEntries(Object.entries(patch).filter(([k]) => (allowed as readonly string[]).includes(k)));
    const next = await tx.organisation.update({ where: { id: orgId }, data: { ...data, version: { increment: 1 } } });
    await audit(tx, actor, { action: "organisation.updated", subjectType: "Organisation", subjectId: orgId, orgId, before: org, after: next });
    return next;
  });
}

// ----------------------------------------------------------------- submission
export async function organisationChecks(tx: Tx, org: Organisation): Promise<Check[]> {
  const checks: Check[] = [];
  const docs = await tx.kycDocument.findMany({ where: { orgId: org.id, status: { not: "REJECTED" } } });
  const has = (t: string) => docs.some((d) => d.type === t);
  const need = ["PAN_CARD", "ADDRESS_PROOF", "OWNER_ID_PROOF"];
  if (org.type === "COMPANY" || org.type === "PARTNERSHIP" || org.type === "TRUST_OR_SOCIETY") need.push("INCORPORATION_CERTIFICATE");
  if (org.gstin) need.push("GST_CERTIFICATE");
  for (const t of need) if (!has(t)) checks.push({ code: "DOCUMENT_MISSING", field: `documents.${t}`, blocking: true, message: `Upload your ${t.replaceAll("_", " ").toLowerCase()}` });
  if (!org.pan || !PAN.test(org.pan)) checks.push({ code: "PAN_INVALID", field: "pan", blocking: true, message: "Enter a valid PAN (for example ABCDE1234F)" });
  if (org.gstin && !isGstin(org.gstin)) checks.push({ code: "GSTIN_INVALID", field: "gstin", blocking: true, message: "The GSTIN is not valid" });
  if (org.gstin && org.pan && isGstin(org.gstin) && panOfGstin(org.gstin) !== org.pan) {
    checks.push({ code: "GSTIN_PAN_MISMATCH", field: "gstin", blocking: false, weight: 30, message: "The GSTIN does not contain this PAN" });
  }
  const bank = await tx.payoutAccount.count({ where: { orgId: org.id } });
  if (!bank) checks.push({ code: "BANK_MISSING", field: "payoutAccounts", blocking: true, message: "Add the bank account for payouts" });
  const similar = await tx.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n FROM "Organisation"
    WHERE id <> ${org.id} AND status IN ('APPROVED','PENDING_REVIEW','SUSPENDED')
      AND (similarity("displayName", ${org.displayName}) > 0.8 OR (pan IS NOT NULL AND pan = ${org.pan}))`;
  if (Number(similar[0]?.n ?? 0) > 0) {
    checks.push({ code: "POSSIBLE_DUPLICATE", blocking: false, weight: 40, message: "An organisation with a very similar name or the same PAN exists" });
  }
  return checks;
}

export async function submitOrganisation(orgId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const org = await tx.organisation.findUniqueOrThrow({ where: { id: orgId } });
    if (org.status !== "DRAFT" && org.status !== "CHANGES_REQUESTED") throw invalidTransition(org.status, "submit");
    const checks = await organisationChecks(tx, org);
    const blocking = checks.filter((c) => c.blocking);
    if (blocking.length) throw unprocessable("SUBMISSION_CHECKS_FAILED", `Fix ${blocking.length} problem${blocking.length > 1 ? "s" : ""} before submitting`, blocking);
    const documents = await tx.kycDocument.findMany({ where: { orgId } });
    const accounts = await tx.payoutAccount.findMany({ where: { orgId }, select: { id: true, holderName: true, bankName: true, accountLast4: true, ifsc: true, isPrimary: true } });
    const req = await openRequest(tx, {
      subjectType: "ORGANISATION",
      subjectId: orgId,
      orgId,
      submittedById: actor.id!,
      snapshot: { organisation: org, documents, payoutAccounts: accounts },
      checks,
    });
    await tx.organisation.update({ where: { id: orgId }, data: { status: "PENDING_REVIEW", version: { increment: 1 } } });
    await audit(tx, actor, { action: "organisation.submitted", subjectType: "Organisation", subjectId: orgId, orgId });
    return { request: req, warnings: checks.filter((c) => !c.blocking) };
  });
}

export async function withdrawOrganisation(orgId: string, actor: Actor) {
  return prisma.$transaction((tx) => withdraw(tx, "ORGANISATION", orgId, actor));
}

registerEffects("ORGANISATION", {
  APPROVE: async (tx, req, { actor }) => {
    await tx.organisation.update({
      where: { id: req.subjectId },
      data: { status: "APPROVED", approvedAt: new Date(), approvedById: actor.id, version: { increment: 1 } },
    });
    await tx.kycDocument.updateMany({ where: { orgId: req.subjectId, status: "PENDING" }, data: { status: "VERIFIED", reviewedById: actor.id, reviewedAt: new Date() } });
    await tx.payoutAccount.updateMany({ where: { orgId: req.subjectId, verifiedAt: null }, data: { verifiedAt: new Date() } });
  },
  REJECT: async (tx, req) => {
    await tx.organisation.update({ where: { id: req.subjectId }, data: { status: "REJECTED", version: { increment: 1 } } });
  },
  REQUEST_CHANGES: async (tx, req) => {
    await tx.organisation.update({ where: { id: req.subjectId }, data: { status: "CHANGES_REQUESTED", version: { increment: 1 } } });
  },
  WITHDRAW: async (tx, req) => {
    await tx.organisation.update({ where: { id: req.subjectId }, data: { status: "DRAFT", version: { increment: 1 } } });
  },
});

// ----------------------------------------------------------------- KYC documents
export async function addDocument(orgId: string, input: { type: Prisma.KycDocumentCreateInput["type"]; mediaId: string; expiresOn?: Date | null }, actor: Actor) {
  const media = await prisma.media.findUnique({ where: { id: input.mediaId } });
  if (!media || media.orgId !== orgId) throw notFound("Media");
  if (!media.isPrivate) throw badRequest("MEDIA_NOT_PRIVATE", "Upload identity documents with purpose KYC");
  if (media.status !== "READY") throw badRequest("MEDIA_NOT_READY", "The file has not finished uploading");
  const org = await prisma.organisation.findUniqueOrThrow({ where: { id: orgId } });
  if (org.status === "PENDING_REVIEW") throw conflict("ALREADY_UNDER_REVIEW", "Withdraw the submission before changing documents");
  const doc = await prisma.kycDocument.create({ data: { orgId, type: input.type, mediaId: input.mediaId, expiresOn: input.expiresOn ?? null } });
  await audit(prisma, actor, { action: "kyc.added", subjectType: "KycDocument", subjectId: doc.id, orgId, after: { type: doc.type } });
  return doc;
}

export async function removeDocument(orgId: string, docId: string, actor: Actor) {
  const doc = await prisma.kycDocument.findUnique({ where: { id: docId } });
  if (!doc || doc.orgId !== orgId) throw notFound("Document");
  if (doc.status === "VERIFIED") throw conflict("DOCUMENT_VERIFIED", "A verified document cannot be removed");
  await prisma.kycDocument.delete({ where: { id: docId } });
  await audit(prisma, actor, { action: "kyc.removed", subjectType: "KycDocument", subjectId: docId, orgId });
}

// ----------------------------------------------------------------- payout accounts
export const maskAccount = (a: { id: string; holderName: string; bankName: string; accountLast4: string; ifsc: string; upiId: string | null; isPrimary: boolean; verifiedAt: Date | null; createdAt: Date }) => ({
  id: a.id, holderName: a.holderName, bankName: a.bankName, accountNumber: `XXXXXX${a.accountLast4}`,
  ifsc: a.ifsc, upiId: a.upiId, isPrimary: a.isPrimary, verified: !!a.verifiedAt, createdAt: a.createdAt,
});

export async function addPayoutAccount(orgId: string, input: { holderName: string; bankName: string; accountNumber: string; ifsc: string; upiId?: string | null }, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const org = await tx.organisation.findUniqueOrThrow({ where: { id: orgId } });
    const existing = await tx.payoutAccount.count({ where: { orgId } });
    const account = await tx.payoutAccount.create({
      data: {
        orgId,
        holderName: input.holderName,
        bankName: input.bankName,
        accountNumberEnc: encrypt(input.accountNumber),
        accountLast4: input.accountNumber.slice(-4),
        ifsc: input.ifsc,
        upiId: input.upiId ?? null,
        isPrimary: existing === 0,
      },
    });
    // Before the organisation is approved, the account is checked with it; afterwards it needs its own review.
    if (org.status === "APPROVED") {
      await openRequest(tx, {
        subjectType: "PAYOUT_ACCOUNT",
        subjectId: account.id,
        orgId,
        submittedById: actor.id!,
        snapshot: { account: maskAccount(account), legalName: org.legalName },
        checks: account.holderName.trim().toLowerCase() === org.legalName.trim().toLowerCase()
          ? []
          : [{ code: "HOLDER_NAME_DIFFERS", blocking: false, weight: 30, message: "The account holder name differs from the legal name" }],
      });
    }
    await audit(tx, actor, { action: "payout_account.added", subjectType: "PayoutAccount", subjectId: account.id, orgId, after: maskAccount(account) });
    await enqueue(tx, "org.payout_account_added", { orgId, last4: account.accountLast4 });
    return account;
  });
}

registerEffects("PAYOUT_ACCOUNT", {
  APPROVE: async (tx, req) => {
    const acc = await tx.payoutAccount.update({ where: { id: req.subjectId }, data: { verifiedAt: new Date() } });
    // A newly verified account becomes primary if none is verified yet.
    const primaryVerified = await tx.payoutAccount.findFirst({ where: { orgId: acc.orgId, isPrimary: true, verifiedAt: { not: null }, id: { not: acc.id } } });
    if (!primaryVerified) {
      await tx.payoutAccount.updateMany({ where: { orgId: acc.orgId, isPrimary: true }, data: { isPrimary: false } });
      await tx.payoutAccount.update({ where: { id: acc.id }, data: { isPrimary: true } });
    }
  },
  REJECT: async () => {},
  REQUEST_CHANGES: async () => {},
  WITHDRAW: async () => {},
});

// ----------------------------------------------------------------- members and invites
const INVITE_DAYS = 7;

export async function invite(orgId: string, inviter: { userId: string; role: OrgRole }, input: { email: string; role: OrgRole }, actor: Actor, appUrl: string) {
  if (input.role === "OWNER" && inviter.role !== "OWNER") throw forbidden("FORBIDDEN", "Only an owner can invite another owner");
  if (inviter.role === "MANAGER" && (input.role === "MANAGER" || input.role === "FINANCE")) {
    throw forbidden("FORBIDDEN", "Managers can invite editors and box-office staff");
  }
  const email = input.email.toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    const m = await prisma.organisationMember.findUnique({ where: { orgId_userId: { orgId, userId: existingUser.id } } });
    if (m?.status === "ACTIVE") throw conflict("ALREADY_MEMBER", "This person is already in the team");
  }
  const token = randomToken();
  await prisma.$transaction(async (tx) => {
    await tx.oneTimeToken.updateMany({ where: { email, purpose: "ORG_INVITE", usedAt: null, data: { path: ["orgId"], equals: orgId } }, data: { usedAt: new Date() } });
    await tx.oneTimeToken.create({
      data: {
        email, purpose: "ORG_INVITE", tokenHash: hashToken(token), userId: existingUser?.id ?? null,
        data: { orgId, role: input.role, invitedById: inviter.userId },
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      },
    });
    const org = await tx.organisation.findUniqueOrThrow({ where: { id: orgId } });
    await enqueue(tx, "member.invited", { email, orgName: org.displayName, role: input.role, link: `${appUrl}/organiser/invite?token=${token}` });
    await audit(tx, actor, { action: "member.invited", subjectType: "Organisation", subjectId: orgId, orgId, after: { email, role: input.role } });
  });
  return { email, role: input.role, expiresInDays: INVITE_DAYS, ...(process.env.NODE_ENV === "test" ? { token } : {}) };
}

export async function acceptInvite(token: string, userId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.oneTimeToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.purpose !== "ORG_INVITE" || row.usedAt || row.expiresAt < new Date()) throw badRequest("TOKEN_INVALID", "This invitation is invalid or has expired");
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.email !== row.email) throw forbidden("INVITE_EMAIL_MISMATCH", "Sign in with the email address the invitation was sent to");
    const used = await tx.oneTimeToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) throw badRequest("TOKEN_INVALID", "This invitation has already been used");
    const { orgId, role, invitedById } = row.data as { orgId: string; role: OrgRole; invitedById: string };
    const member = await tx.organisationMember.upsert({
      where: { orgId_userId: { orgId, userId } },
      create: { orgId, userId, role, status: "ACTIVE", invitedById, joinedAt: new Date() },
      update: { role, status: "ACTIVE", invitedById, joinedAt: new Date() },
    });
    if (!user.emailVerifiedAt) await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    await audit(tx, actor, { action: "member.joined", subjectType: "Organisation", subjectId: orgId, orgId, after: { userId, role } });
    return member;
  });
}

async function assertAnotherOwner(tx: Tx, orgId: string, exceptMemberId: string) {
  const owners = await tx.organisationMember.count({ where: { orgId, role: "OWNER", status: "ACTIVE", id: { not: exceptMemberId } } });
  if (!owners) throw conflict("LAST_OWNER", "An organisation must keep at least one owner");
}

export async function changeRole(orgId: string, memberId: string, role: OrgRole, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const m = await tx.organisationMember.findUnique({ where: { id: memberId } });
    if (!m || m.orgId !== orgId || m.status !== "ACTIVE") throw notFound("Member");
    if (m.role === "OWNER" && role !== "OWNER") await assertAnotherOwner(tx, orgId, memberId);
    const next = await tx.organisationMember.update({ where: { id: memberId }, data: { role } });
    await audit(tx, actor, { action: "member.role_changed", subjectType: "Organisation", subjectId: orgId, orgId, before: { userId: m.userId, role: m.role }, after: { role } });
    return next;
  });
}

export async function removeMember(orgId: string, memberId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const m = await tx.organisationMember.findUnique({ where: { id: memberId } });
    if (!m || m.orgId !== orgId || m.status === "REMOVED") throw notFound("Member");
    if (m.role === "OWNER") await assertAnotherOwner(tx, orgId, memberId);
    await tx.organisationMember.update({ where: { id: memberId }, data: { status: "REMOVED" } });
    await audit(tx, actor, { action: "member.removed", subjectType: "Organisation", subjectId: orgId, orgId, before: { userId: m.userId, role: m.role } });
  });
}
