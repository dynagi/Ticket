import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/errors";
import { isProd } from "../config/env";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: `No route for ${req.method} ${req.path}`, requestId: req.requestId },
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let e: AppError;
  if (err instanceof AppError) e = err;
  else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    e = new AppError(409, "ALREADY_EXISTS", "That already exists", { fields: err.meta?.target });
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    e = new AppError(404, "NOT_FOUND", "Resource not found");
  } else if (isConstraint(err, "perf_no_overlap")) {
    e = new AppError(409, "OVERLAP", "Another performance uses this hall at that time");
  } else if (isConstraint(err, "one_open_request")) {
    e = new AppError(409, "ALREADY_UNDER_REVIEW", "This is already waiting for review");
  } else if (isConstraint(err, "one_working_revision")) {
    e = new AppError(409, "REVISION_IN_PROGRESS", "Finish or withdraw the revision in progress first");
  } else if ((err as { type?: string })?.type === "entity.parse.failed") {
    e = new AppError(400, "INVALID_JSON", "The request body is not valid JSON");
  } else if ((err as { type?: string })?.type === "entity.too.large") {
    e = new AppError(413, "TOO_LARGE", "The request body is too large");
  } else {
    console.error(`[${req.requestId}]`, err);
    e = new AppError(500, "INTERNAL", isProd ? "Something went wrong" : String((err as Error)?.message ?? err));
  }
  res.status(e.status).json({
    success: false,
    // `message` at the top level keeps the pre-v1 frontend's error display working.
    message: e.message,
    error: { code: e.code, message: e.message, details: e.details, requestId: req.requestId },
  });
}

function isConstraint(err: unknown, name: string) {
  const text = String((err as Error)?.message ?? "") + JSON.stringify((err as { meta?: unknown })?.meta ?? {});
  return text.includes(name);
}
