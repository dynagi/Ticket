import prisma from "../config/prisma";
import { JOBS } from "./jobs";

/**
 * Takes a lease on a job in the Setting table. Only the process holding an unexpired lease runs it,
 * so any number of API or worker instances can run the scheduler safely.
 */
async function lease(name: string, ms: number, holder: string) {
  const rows = await prisma.$queryRaw<{ key: string }[]>`
    INSERT INTO "Setting" (key, value, "updatedAt")
    VALUES (${`job.${name}`}, jsonb_build_object('holder', ${holder}::text, 'until', (now() + ${ms} * interval '1 millisecond')::text), (now() AT TIME ZONE 'UTC'))
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = (now() AT TIME ZONE 'UTC')
    WHERE ("Setting".value->>'until')::timestamptz < now() OR "Setting".value->>'holder' = ${holder}
    RETURNING key`;
  return rows.length === 1;
}

export function startJobs(holder = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`) {
  const timers: NodeJS.Timeout[] = [];
  let stopping = false;
  for (const job of JOBS) {
    let running = false;
    const tick = async () => {
      if (running || stopping) return;
      running = true;
      try {
        if (await lease(job.name, Math.max(job.everyMs * 2, 30_000), holder)) await job.run();
      } catch (e) {
        console.error(`[job ${job.name}]`, (e as Error).message);
      } finally {
        running = false;
      }
    };
    timers.push(setInterval(tick, job.everyMs));
    setTimeout(tick, 1_000 + Math.random() * 2_000);
  }
  return () => {
    stopping = true;
    timers.forEach(clearInterval);
  };
}
