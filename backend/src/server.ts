import { env } from "./config/env";
import prisma from "./config/prisma";
import { createApp } from "./app";
import { startJobs } from "./jobs/runner";

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`AURA backend running at http://localhost:${env.PORT}`);
});

// In development the API also runs the background jobs, so one process is enough.
// In production run `npm run worker` separately and leave RUN_JOBS unset.
const runJobs = process.env.RUN_JOBS === "on" || (env.NODE_ENV === "development" && process.env.RUN_JOBS !== "off");
const stopJobs = runJobs ? startJobs() : () => {};

const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down`);
  stopJobs();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
