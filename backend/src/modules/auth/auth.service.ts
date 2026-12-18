import type { User } from "@prisma/client";
import prisma from "../../config/prisma";
import { env } from "../../config/env";
import { AppError, badRequest, conflict, unauthorized } from "../../lib/errors";
import { hashToken, randomToken } from "../../lib/tokens";
import { audit, type Actor } from "../../lib/audit";
import { enqueue } from "../../lib/outbox";
import { comparePassword, hashPassword } from "../../utils/password";
import { forgetUser, signAccessToken } from "./session";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const VERIFY_HOURS = 48;
const RESET_MINUTES = 30;
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= hashPassword("not-a-real-password"));

export interface Meta { ip?: string; userAgent?: string }

export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  adminRole: u.adminRole,
  emailVerified: !!u.emailVerifiedAt,
  createdAt: u.createdAt,
});

const appLink = (path: string) => `${env.CLIENT_URL.split(",")[0].trim().replace(/\/$/, "")}${path}`;

async function issueSession(user: User, meta: Meta, family = randomToken(12)) {
  const refreshToken = randomToken();
  const row = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      family,
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86_400_000),
      userAgent: meta.userAgent?.slice(0, 300),
      ip: meta.ip,
    },
  });
  return { accessToken: signAccessToken(user), refreshToken, refreshId: row.id };
}

async function createOneTimeToken(user: User, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD", minutes: number) {
  const token = randomToken();
  await prisma.oneTimeToken.create({
    data: { userId: user.id, email: user.email, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + minutes * 60_000) },
  });
  return token;
}

async function consumeOneTimeToken(token: string, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD") {
  const row = await prisma.oneTimeToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt < new Date() || !row.userId) {
    throw badRequest("TOKEN_INVALID", "This link is invalid or has expired");
  }
  // Conditional update: a token can be used once, even by two requests at the same moment.
  const used = await prisma.oneTimeToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count !== 1) throw badRequest("TOKEN_INVALID", "This link is invalid or has expired");
  return row;
}

export function checkPasswordStrength(password: string, email?: string) {
  const common = ["password", "123456", "qwerty", "letmein", "welcome", "iloveyou", "admin", "aura"];
  const lower = password.toLowerCase();
  if (password.length < 10) throw badRequest("WEAK_PASSWORD", "Use at least 10 characters");
  const local = email?.split("@")[0].toLowerCase() ?? "";
  if (common.some((w) => lower.includes(w)) || (local.length >= 4 && lower.includes(local))) {
    throw badRequest("WEAK_PASSWORD", "That password is too easy to guess");
  }
}

export async function register(input: { name: string; email: string; password: string }, meta: Meta) {
  const email = input.email.trim().toLowerCase();
  checkPasswordStrength(input.password, email);
  if (await prisma.user.findUnique({ where: { email } })) {
    throw conflict("EMAIL_TAKEN", "An account with this email already exists");
  }
  const user = await prisma.user.create({
    data: { name: input.name.trim(), email, passwordHash: await hashPassword(input.password), role: "USER" },
  });
  const token = await createOneTimeToken(user, "VERIFY_EMAIL", VERIFY_HOURS * 60);
  await enqueue(prisma, "auth.verify_email", { userId: user.id, email, name: user.name, link: appLink(`/verify-email?token=${token}`) });
  await audit(prisma, { id: user.id, role: "USER", ...meta }, { action: "user.registered", subjectType: "User", subjectId: user.id });
  return { user, ...(await issueSession(user, meta)) };
}

export async function login(input: { email: string; password: string }, meta: Meta) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await comparePassword(input.password, await dummy()); // same timing whether or not the account exists
    throw unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    throw new AppError(429, "ACCOUNT_LOCKED", `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
  const good = await comparePassword(input.password, user.passwordHash);
  if (!good) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED;
    await prisma.user.update({
      where: { id: user.id },
      data: lock ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { failedLogins: failed },
    });
    if (lock) {
      await enqueue(prisma, "auth.locked", { userId: user.id, email: user.email, name: user.name, minutes: LOCK_MINUTES });
      await audit(prisma, { id: null, role: "ANONYMOUS", ...meta }, { action: "user.locked", subjectType: "User", subjectId: user.id });
    }
    throw unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
  }
  if (user.status !== "ACTIVE") throw new AppError(403, "ACCOUNT_SUSPENDED", "This account is not active. Contact support.");
  const fresh = await prisma.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  return { user: fresh, ...(await issueSession(fresh, meta)) };
}

/** Rotates a refresh token. Presenting one that was already rotated revokes the whole family. */
export async function refresh(raw: string | undefined, meta: Meta) {
  if (!raw) throw unauthorized("REFRESH_MISSING", "Sign in to continue");
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) }, include: { user: true } });
  if (!row) throw unauthorized("REFRESH_INVALID", "Sign in to continue");
  if (row.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { family: row.family, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(prisma, { id: row.userId, role: row.user.role, ...meta }, {
      action: "session.refresh_reused", subjectType: "User", subjectId: row.userId,
    });
    throw unauthorized("REFRESH_REUSED", "Your session has ended; sign in again");
  }
  if (row.expiresAt < new Date() || row.user.status !== "ACTIVE") throw unauthorized("REFRESH_EXPIRED", "Sign in to continue");
  const next = await issueSession(row.user, meta, row.family);
  const swapped = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date(), replacedBy: next.refreshId },
  });
  if (swapped.count !== 1) {
    // Another request rotated it first: treat as reuse.
    await prisma.refreshToken.updateMany({ where: { family: row.family, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized("REFRESH_REUSED", "Your session has ended; sign in again");
  }
  return { user: row.user, ...next };
}

export async function logout(raw: string | undefined) {
  if (!raw) return;
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) } });
  if (row) await prisma.refreshToken.updateMany({ where: { family: row.family, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Ends every session of a user at once (access tokens die with the token version). */
export async function revokeAllSessions(userId: string) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  forgetUser(userId);
}

export async function verifyEmail(token: string) {
  const row = await consumeOneTimeToken(token, "VERIFY_EMAIL");
  const user = await prisma.user.update({ where: { id: row.userId! }, data: { emailVerifiedAt: new Date() } });
  return user;
}

export async function resendVerification(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.emailVerifiedAt) return;
  const recent = await prisma.oneTimeToken.count({
    where: { userId, purpose: "VERIFY_EMAIL", createdAt: { gt: new Date(Date.now() - 60_000) } },
  });
  if (recent) throw new AppError(429, "RATE_LIMITED", "Wait a minute before asking for another email");
  const token = await createOneTimeToken(user, "VERIFY_EMAIL", VERIFY_HOURS * 60);
  await enqueue(prisma, "auth.verify_email", { userId, email: user.email, name: user.name, link: appLink(`/verify-email?token=${token}`) });
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || user.status !== "ACTIVE") return; // same answer either way
  const token = await createOneTimeToken(user, "RESET_PASSWORD", RESET_MINUTES);
  await enqueue(prisma, "auth.reset_password", { userId: user.id, email: user.email, name: user.name, link: appLink(`/reset-password?token=${token}`) });
}

export async function resetPassword(token: string, password: string, actor: Actor) {
  const row = await consumeOneTimeToken(token, "RESET_PASSWORD");
  checkPasswordStrength(password, row.email);
  await prisma.user.update({
    where: { id: row.userId! },
    data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() },
  });
  await revokeAllSessions(row.userId!);
  await audit(prisma, { ...actor, id: row.userId }, { action: "user.password_reset", subjectType: "User", subjectId: row.userId! });
}

export async function me(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        include: { org: { select: { id: true, slug: true, displayName: true, status: true } } },
      },
    },
  });
  return {
    ...publicUser(user),
    memberships: user.memberships.map((m) => ({ orgId: m.orgId, role: m.role, org: m.org })),
  };
}
