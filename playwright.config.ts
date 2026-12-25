import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./tests/env";

const url = testDatabaseUrl();
const external = process.env.E2E_BASE_URL;
const executablePath = process.env.PW_CHROMIUM;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 12_000 },
  workers: 1,
  reporter: "list",
  globalSetup: "./tests/global-setup.ts",
  use: {
    ...devices["Pixel 7"],
    baseURL: external ?? "http://localhost:3100",
    launchOptions: executablePath ? { executablePath } : {},
    actionTimeout: 15_000,
    trace: "retain-on-failure",
  },
  webServer: external
    ? undefined
    : {
        command: "npm run start",
        url: "http://localhost:3100",
        env: {
          ...(process.env as Record<string, string>),
          PORT: "3100",
          DATABASE_URL: url,
          DATABASE_URL_UNPOOLED: "",
          SESSION_SECRET: "test-secret-test-secret-test-secret-test",
        },
        timeout: 60_000,
      },
});
