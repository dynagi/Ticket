import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:pw@127.0.0.1:54329/aura_test";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DB,
      DIRECT_URL: TEST_DB,
      JWT_SECRET: "test-secret-that-is-long-enough-for-hs256-signing",
      CLIENT_URL: "http://localhost:5173",
      MEDIA_DIR: process.env.TEST_MEDIA_DIR ?? path.join(os.tmpdir(), "aura-test-uploads"),
    },
  },
});
