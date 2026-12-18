// The original /api/auth routes, kept with their original response shapes
// ({ success, message, token, user }) for the current frontend. New code uses /api/v1/auth.
import { Router } from "express";
import { parse } from "../lib/http";
import { authenticate } from "../middleware/authenticate";
import { loginLimiter, signupLimiter } from "../middleware/rateLimit";
import * as auth from "../modules/auth/auth.service";
import { loginBody, registerBody, setRefreshCookie } from "../modules/auth/auth.routes";

const router = Router();
const meta = (req: { ip?: string; header(n: string): string | undefined }) => ({ ip: req.ip, userAgent: req.header("user-agent") });

router.post("/register", signupLimiter, async (req, res) => {
  const r = await auth.register(parse(registerBody, req.body), meta(req));
  setRefreshCookie(res, r.refreshToken);
  res.status(201).json({ success: true, message: "Account created successfully", token: r.accessToken, user: auth.publicUser(r.user) });
});

router.post("/login", loginLimiter, async (req, res) => {
  const r = await auth.login(parse(loginBody, req.body), meta(req));
  setRefreshCookie(res, r.refreshToken);
  res.json({ success: true, message: "Login successful", token: r.accessToken, user: auth.publicUser(r.user) });
});

router.get("/me", authenticate, async (req, res) => {
  res.json({ success: true, user: await auth.me(req.auth!.userId) });
});

export default router;
