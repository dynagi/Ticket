import { execSync } from "node:child_process";

// Recreates the local test database from the migrations once per run.
export default function setup() {
  execSync("node scripts/test-db.mjs", { stdio: "pipe" });
}
