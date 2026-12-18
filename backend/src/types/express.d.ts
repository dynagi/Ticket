import type { AdminRole, UserRole } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      auth?: { userId: string; role: UserRole; adminRole: AdminRole | null; tokenVersion: number };
    }
  }
}

export {};
