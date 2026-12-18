import request from "supertest";
import type { AdminRole } from "@prisma/client";
import prisma from "../src/config/prisma";
import { createApp } from "../src/app";
import { signAccessToken } from "../src/modules/auth/session";
import { hashPassword } from "../src/utils/password";
import { dispatchOutbox } from "../src/modules/notifications/dispatch";

export const app = createApp();
export const api = () => request(app);

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('_prisma_migrations', 'City')`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  await prisma.user.create({
    data: { id: "system-auto-approver", name: "AURA auto-approver", email: "auto-approver@system.aura.invalid", passwordHash: "!", role: "ADMIN", adminRole: "REVIEWER", status: "SUSPENDED" },
  });
}

let n = 0;
const PASSWORD = "correct-horse-battery-9";
let pwHash: string | null = null;

export async function makeUser(opts: { admin?: AdminRole; verified?: boolean; name?: string } = {}) {
  pwHash ??= await hashPassword(PASSWORD);
  n++;
  const user = await prisma.user.create({
    data: {
      name: opts.name ?? `User ${n}`,
      email: `user${n}-${Date.now()}@example.test`,
      passwordHash: pwHash,
      role: opts.admin ? "ADMIN" : "USER",
      adminRole: opts.admin ?? null,
      emailVerifiedAt: opts.verified === false ? null : new Date(),
    },
  });
  return { ...user, password: PASSWORD, token: signAccessToken(user), auth: { Authorization: `Bearer ${signAccessToken(user)}` } };
}
export type TestUser = Awaited<ReturnType<typeof makeUser>>;

/** A PNG header of the given size: enough for type sniffing and size reading. */
export function png(width: number, height: number) {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
export const pdf = () => Buffer.from("%PDF-1.4\n% test document\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

export async function upload(user: TestUser, orgId: string, purpose: string, data: Buffer, mime: string) {
  const r = await api().post("/api/v1/media/uploads").set(user.auth).send({ purpose, orgId, mime, bytes: data.length });
  if (r.status !== 201) throw new Error(`upload intent failed: ${r.status} ${JSON.stringify(r.body)}`);
  const put = await api().put(r.body.data.upload.url).set(user.auth).set("Content-Type", mime).send(data);
  if (put.status !== 200) throw new Error(`upload failed: ${put.status} ${JSON.stringify(put.body)}`);
  return r.body.data.mediaId as string;
}

export const orgBody = (over: Record<string, unknown> = {}) => ({
  legalName: "Skyline Live Entertainment Private Limited",
  displayName: `Skyline Live ${++n}`,
  type: "COMPANY",
  categories: ["CONCERT", "MOVIE"],
  pan: "ABCDE1234F",
  contactEmail: "team@skyline.example",
  contactPhone: "9876543210",
  addressLine: "12 Marine Drive, Churchgate",
  cityId: "mumbai",
  postcode: "400020",
  ...over,
});

/** Creates an organisation with its documents and bank account, ready to submit. */
export async function readyOrganisation(owner: TestUser, over: Record<string, unknown> = {}) {
  const r = await api().post("/api/v1/organisations").set(owner.auth).send(orgBody(over));
  if (r.status !== 201) throw new Error(`create org failed: ${JSON.stringify(r.body)}`);
  const orgId = r.body.data.organisation.id as string;
  for (const type of ["PAN_CARD", "ADDRESS_PROOF", "OWNER_ID_PROOF", "INCORPORATION_CERTIFICATE", "VENUE_LICENCE"]) {
    const mediaId = await upload(owner, orgId, "KYC", pdf(), "application/pdf");
    const d = await api().post(`/api/v1/organisations/${orgId}/documents`).set(owner.auth).send({ type, mediaId });
    if (d.status !== 201) throw new Error(`doc failed: ${JSON.stringify(d.body)}`);
  }
  const b = await api().post(`/api/v1/organisations/${orgId}/payout-accounts`).set(owner.auth)
    .send({ holderName: "Skyline Live Entertainment Private Limited", bankName: "HDFC Bank", accountNumber: "50100123456789", ifsc: "HDFC0000123" });
  if (b.status !== 201) throw new Error(`bank failed: ${JSON.stringify(b.body)}`);
  return orgId;
}

/** Claims and decides a request as an admin. */
export async function decide(admin: TestUser, requestId: string, decision: string, extra: Record<string, unknown> = {}) {
  const c = await api().post(`/api/v1/admin/approvals/${requestId}/claim`).set(admin.auth);
  if (c.status !== 200) throw new Error(`claim failed: ${c.status} ${JSON.stringify(c.body)}`);
  return api().post(`/api/v1/admin/approvals/${requestId}/decision`).set(admin.auth)
    .send({ decision, version: c.body.data.approval.version, reasonCodes: [], ...extra });
}

/** An approved organisation (submitted and approved by a reviewer). */
export async function approvedOrganisation(owner: TestUser, reviewer: TestUser, over: Record<string, unknown> = {}) {
  const orgId = await readyOrganisation(owner, over);
  const s = await api().post(`/api/v1/organisations/${orgId}/submit`).set(owner.auth);
  if (s.status !== 202) throw new Error(`submit failed: ${JSON.stringify(s.body)}`);
  const d = await decide(reviewer, s.body.data.approvalRequestId, "APPROVE");
  if (d.status !== 200) throw new Error(`approve failed: ${JSON.stringify(d.body)}`);
  return orgId;
}

export const deliver = async () => { while ((await dispatchOutbox(100)) > 0) { /* drain */ } };
export { prisma };
