import "./config/env";
import prisma from "./config/prisma";
import { startJobs } from "./jobs/runner";
// Approval effects register themselves when their modules load; the jobs need them.
import "./modules/organisations/organisations.service";
import "./modules/venues/venues.service";
import "./modules/events/events.service";

const stop = startJobs();
console.log("AURA worker running background jobs");

const shutdown = async () => {
  stop();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
