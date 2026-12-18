import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import type { Request } from "express";
import { isTest } from "../config/env";

const limiter = (windowMs: number, limit: number, key?: (req: Request) => string) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest && process.env.RATE_LIMIT_IN_TESTS !== "on",
    keyGenerator: key,
    handler: (req, res, _next, options) => {
      res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests; try again shortly", requestId: req.requestId },
      });
      void options;
    },
  });

const ipAndEmail = (req: Request) =>
  `${ipKeyGenerator(req.ip ?? "")}|${String(req.body?.email ?? "").toLowerCase().slice(0, 200)}`;

export const loginLimiter = limiter(60_000, 5, ipAndEmail);
export const signupLimiter = limiter(60_000, 3);
export const apiLimiter = limiter(60_000, 300);
