/** An error the API reports to the caller as { success:false, error:{ code, message, details } }. */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string, details?: unknown) => new AppError(400, code, message, details);
export const unauthorized = (code = "AUTH_REQUIRED", message = "Sign in to continue") => new AppError(401, code, message);
export const forbidden = (code = "FORBIDDEN", message = "You do not have access to this") => new AppError(403, code, message);
export const notFound = (what = "Resource") => new AppError(404, "NOT_FOUND", `${what} not found`);
export const conflict = (code: string, message: string, details?: unknown) => new AppError(409, code, message, details);
export const unprocessable = (code: string, message: string, details?: unknown) => new AppError(422, code, message, details);

export const invalidTransition = (from: string, action: string) =>
  conflict("INVALID_TRANSITION", `Cannot ${action} while the status is ${from}`);

export function assert(cond: unknown, err: AppError): asserts cond {
  if (!cond) throw err;
}
