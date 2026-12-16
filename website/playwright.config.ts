import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const rootDir = __dirname;
const devScript = path.join(rootDir, "scripts", "dev.mjs");

export default defineConfig({
  testDir: path.join(rootDir, "tests", "e2e"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `/usr/local/bin/node "${devScript}" --hostname 127.0.0.1 --port 3100`,
    cwd: rootDir,
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
    env: {
      ...process.env,
      PATH: `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH ?? ""}`,
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "pglite://.data/pglite-e2e",
      LOCAL_STORAGE_PATH: process.env.E2E_STORAGE_PATH ?? ".data/storage-e2e",
      TANGO_DEMO_MODE: "true",
    },
  },
});
