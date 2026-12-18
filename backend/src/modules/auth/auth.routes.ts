import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { env, isProd } from "../../config/env";
import { ok, parse } from "../../lib/http";
import { actorOf } from "../../lib/audit";
import { authenticate } from "../../middleware/authenticate";
import { loginLimiter, signupLimiter } from "../../middleware/rateLimit";
import * as auth from "./auth.service";

export const REFRESH_COOKIE = "aura_rt";

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.header("user-agent") ?? undefined });

export function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProd || env.COOKIE_SAMESITE === "none",
    sameSite: env.COOKIE_SAMESITE,
    path: "/api",
    maxAge: env.REFRESH_TOKEN_DAYS * 86_400_000,
  });
}
const clearRefreshCookie = (res: Response) => res.clearCookie(REFRESH_COOKIE, { path: "/api" });

const email = z.string().trim().toLowerCase().email("Enter a valid email").max(200);
export const registerBody = z.object({ name: z.string().trim().min(2).max(100), email, password: z.string().min(1).max(200) });
export const loginBody = z.object({ email, password: z.string().min(1).max(200) });

const router = Router();

router.post("/register", signupLimiter, async (req, res) => {
  const r = await auth.register(parse(registerBody, req.body), meta(req));
  setRefreshCookie(res, r.refreshToken);
  ok(res, { user: auth.publicUser(r.user), accessToken: r.accessToken }, 201);
});

router.post("/login", loginLimiter, async (req, res) => {
  const r = await auth.login(parse(loginBody, req.body), meta(req));
  setRefreshCookie(res, r.refreshToken);
  ok(res, { user: auth.publicUser(r.user), accessToken: r.accessToken });
});

router.post("/refresh", async (req, res) => {
  try {
    const r = await auth.refresh(req.cookies?.[REFRESH_COOKIE], meta(req));
    setRefreshCookie(res, r.refreshToken);
    ok(res, { user: auth.publicUser(r.user), accessToken: r.accessToken });
  } catch (e) {
    clearRefreshCookie(res);
    throw e;
  }
});

router.post("/logout", async (req, res) => {
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  ok(res, { loggedOut: true });
});

router.post("/logout-all", authenticate, async (req, res) => {
  await auth.revokeAllSessions(req.auth!.userId);
  clearRefreshCookie(res);
  ok(res, { loggedOut: true });
});

router.post("/verify-email", async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10) }), req.body);
  const user = await auth.verifyEmail(token);
  ok(res, { user: auth.publicUser(user) });
});

router.post("/resend-verification", authenticate, async (req, res) => {
  await auth.resendVerification(req.auth!.userId);
  ok(res, { sent: true }, 202);
});

router.post("/password/forgot", signupLimiter, async (req, res) => {
  await auth.forgotPassword(parse(z.object({ email }), req.body).email);
  ok(res, { sent: true }, 202);
});

router.post("/password/reset", signupLimiter, async (req, res) => {
  const b = parse(z.object({ token: z.string().min(10), password: z.string().min(1).max(200) }), req.body);
  await auth.resetPassword(b.token, b.password, actorOf(req));
  clearRefreshCookie(res);
  ok(res, { reset: true });
});

router.get("/me", authenticate, async (req, res) => {
  ok(res, { user: await auth.me(req.auth!.userId) });
});

export default router;
