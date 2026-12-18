import crypto from "node:crypto";

/** A random, URL-safe secret (256 bits by default). */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");

/** Tokens are stored only as their SHA-256 hash. */
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
