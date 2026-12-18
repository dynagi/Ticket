import type { OrgRole, OrganisationMember } from "@prisma/client";
import type { Request } from "express";
import prisma from "../../config/prisma";
import { forbidden, notFound } from "../../lib/errors";

/** The organiser permission matrix (architecture document, section 4.3). */
export const PERMS = {
  "org.read": ["OWNER", "MANAGER", "EDITOR", "BOX_OFFICE", "FINANCE"],
  "org.edit": ["OWNER", "MANAGER"],
  "org.submit": ["OWNER"],
  "members.read": ["OWNER", "MANAGER", "EDITOR", "BOX_OFFICE", "FINANCE"],
  "members.invite": ["OWNER", "MANAGER"],
  "members.manage": ["OWNER"],
  "places.edit": ["OWNER", "MANAGER", "EDITOR"],
  "places.submit": ["OWNER", "MANAGER"],
  "events.read": ["OWNER", "MANAGER", "EDITOR", "BOX_OFFICE", "FINANCE"],
  "events.edit": ["OWNER", "MANAGER", "EDITOR"],
  "events.submit": ["OWNER", "MANAGER"],
  "sales.pause": ["OWNER", "MANAGER"],
  "events.cancel": ["OWNER"],
  "kyc.edit": ["OWNER"],
  "money": ["OWNER", "FINANCE"],
  "approvals.read": ["OWNER", "MANAGER", "EDITOR", "BOX_OFFICE", "FINANCE"],
  "approvals.comment": ["OWNER", "MANAGER"],
  "media.upload": ["OWNER", "MANAGER", "EDITOR"],
} as const satisfies Record<string, readonly OrgRole[]>;

export type Perm = keyof typeof PERMS;

export const allows = (role: OrgRole, perm: Perm) => (PERMS[perm] as readonly OrgRole[]).includes(role);

/**
 * Loads the caller's ACTIVE membership in an organisation and checks a permission.
 * Membership is read fresh on every request, so removing someone takes effect at once.
 * A non-member gets 404 (the resource "does not exist" for them), a member without the
 * permission gets 403.
 */
export async function requireOrg(req: Request, orgId: string, perm: Perm, what = "Organisation"): Promise<OrganisationMember> {
  const member = await prisma.organisationMember.findUnique({ where: { orgId_userId: { orgId, userId: req.auth!.userId } } });
  if (!member || member.status !== "ACTIVE") throw notFound(what);
  if (!allows(member.role, perm)) throw forbidden("FORBIDDEN", "Your role in this organisation cannot do this");
  return member;
}
