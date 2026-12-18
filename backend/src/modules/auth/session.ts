import jwt from "jsonwebtoken";
import type { AdminRole, UserRole, UserStatus } from "@prisma/client";
import prisma from "../../config/prisma";
import { env } from "../../config/env";

export interface AccessClaims {
  sub: string;
  userId: string; // kept for the pre-v1 frontend
  role: UserRole;
  adminRole: AdminRole | null;
  tv: number;
}

export function signAccessToken(u: { id: string; role: UserRole; adminRole: AdminRole | null; tokenVersion: number }) {
  const claims: AccessClaims = { sub: u.id, userId: u.id, role: u.role, adminRole: u.adminRole, tv: u.tokenVersion };
  return jwt.sign(claims, env.JWT_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL_SEC, algorithm: "HS256" });
}

export function verifyAccessToken(token: string): AccessClaims | null {
  try {
    const d = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof d === "string" || typeof d.sub !== "string" || typeof d.tv !== "number") return null;
    return d as unknown as AccessClaims;
  } catch {
    return null;
  }
}

// The live state of a user, cached briefly so each request need not read the user row.
// Anything that changes it (logout-all, role change, suspension) calls forgetUser().
interface Live { tokenVersion: number; status: UserStatus; role: UserRole; adminRole: AdminRole | null; at: number }
const cache = new Map<string, Live>();
const TTL_MS = 60_000;

export async function liveUser(userId: string): Promise<Live | null> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true, status: true, role: true, adminRole: true },
  });
  if (!u) return null;
  const live = { ...u, at: Date.now() };
  cache.set(userId, live);
  if (cache.size > 50_000) cache.clear();
  return live;
}

export const forgetUser = (userId: string) => cache.delete(userId);
