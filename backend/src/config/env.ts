import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// backend/.env first, then the repository's root .env for anything not set.
dotenv.config({ quiet: true });
dotenv.config({ path: path.resolve(process.cwd(), "../.env"), quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(15 * 60),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
  DATA_ENCRYPTION_KEY: z.string().optional(),
  MEDIA_DIR: z.string().default("uploads"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_REQUESTS: z.enum(["on", "off"]).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";

if (isProd && !env.DATA_ENCRYPTION_KEY) {
  throw new Error("DATA_ENCRYPTION_KEY is required in production");
}

/** The browser origins allowed to call the API (comma-separated CLIENT_URL). */
export const allowedOrigins = env.CLIENT_URL.split(",").map((s) => s.trim()).filter(Boolean);
