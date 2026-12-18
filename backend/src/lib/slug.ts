import crypto from "node:crypto";

export function slugify(text: string, max = 60) {
  const base = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, max)
    .replace(/^-+|-+$/g, "");
  return base || "item";
}

/** A slug with a short random suffix, for tables where slugs must be unique. */
export const uniqueSlug = (text: string) => `${slugify(text, 50)}-${crypto.randomBytes(3).toString("hex")}`;
