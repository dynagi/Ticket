import type { Request, Response } from "express";
import { z } from "zod";
import { AppError, badRequest } from "./errors";

export function ok(res: Response, data: unknown, status = 200, meta?: Record<string, unknown>) {
  return res.status(status).json(meta ? { success: true, data, meta } : { success: true, data });
}

/** Validates input against a zod schema; a failure becomes 400 VALIDATION_FAILED listing every field. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw badRequest(
      "VALIDATION_FAILED",
      "Some fields are missing or invalid",
      r.error.issues.map((i) => ({ field: i.path.join("."), code: i.code, message: i.message })),
    );
  }
  return r.data;
}

/** The If-Match version a write was based on (required on updates). */
export function ifMatch(req: Request): number {
  const raw = req.header("if-match");
  const n = raw == null ? NaN : Number(raw.replace(/"/g, ""));
  if (!Number.isInteger(n) || n < 0) {
    throw new AppError(428, "PRECONDITION_REQUIRED", "Send If-Match with the version you edited");
  }
  return n;
}

export const idParam = z.string().min(1).max(64);

/** Cursor pagination: ?cursor=<id>&limit=<1..100>. */
export function page(query: Request["query"]) {
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
  const cursor = typeof query.cursor === "string" && query.cursor ? query.cursor : undefined;
  return { limit, cursor };
}

export function paged<T extends { id: string }>(rows: T[], limit: number) {
  const more = rows.length > limit;
  const items = more ? rows.slice(0, limit) : rows;
  return { items, nextCursor: more ? items[items.length - 1].id : null };
}

/** A route parameter as a plain string (Express 5 types allow arrays for wildcard routes). */
export function param(req: Request, name: string): string {
  const v = (req.params as Record<string, string | string[] | undefined>)[name];
  return Array.isArray(v) ? v.join("/") : (v ?? "");
}
