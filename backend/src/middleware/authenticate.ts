import type { NextFunction, Request, Response } from "express";
import type { AdminRole } from "@prisma/client";
import { forbidden, unauthorized } from "../lib/errors";
import { liveUser, verifyAccessToken } from "../modules/auth/session";

async function resolve(req: Request) {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) return { error: unauthorized() };
  const claims = verifyAccessToken(header.slice(7).trim());
  if (!claims) return { error: unauthorized("TOKEN_EXPIRED", "Your session has expired") };
  const live = await liveUser(claims.sub);
  if (!live || live.status !== "ACTIVE" || live.tokenVersion !== claims.tv) {
    return { error: unauthorized("TOKEN_REVOKED", "Your session has ended; sign in again") };
  }
  // Role comes from the live row, so a demotion takes effect at once.
  req.auth = { userId: claims.sub, role: live.role, adminRole: live.adminRole, tokenVersion: live.tokenVersion };
  return {};
}

/** Requires a valid access token whose session has not been revoked. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const r = await resolve(req);
  if (r.error) return next(r.error);
  next();
}

/** Admins only; with roles given, only those admin roles (SUPER_ADMIN always passes). */
export function requireAdmin(...roles: AdminRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const a = req.auth;
    if (!a || a.role !== "ADMIN" || !a.adminRole) return next(forbidden("FORBIDDEN", "Admin access required"));
    if (roles.length && a.adminRole !== "SUPER_ADMIN" && !roles.includes(a.adminRole)) {
      return next(forbidden("FORBIDDEN", "Your admin role cannot do this"));
    }
    next();
  };
}
