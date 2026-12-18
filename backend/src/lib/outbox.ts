import { Prisma } from "@prisma/client";
import type { Db } from "../config/prisma";

/**
 * Queues a message for the worker to deliver (email, in-app notification).
 * Written in the business transaction, so nothing is sent for a change that rolls back.
 */
export async function enqueue(db: Db, topic: string, payload: Record<string, unknown>) {
  await db.outboxMessage.create({ data: { topic, payload: payload as Prisma.InputJsonValue } });
}
