import { defineConfig } from "@playwright/test";
import { randomUUID } from "crypto";
const dir = (process.env.E2E_DIR ??= ".local/browser-" + randomUUID());
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 110000,
  workers: 1,
  reporter: "list",
  use: {
    actionTimeout: 12000,
    baseURL: "http://127.0.0.1:5182",
    channel: process.platform === "win32" ? "chrome" : undefined,
    trace: "retain-on-failure",
  },
  globalSetup: "./tests/browser/server.cjs",
  expect: { timeout: 12000 },
});
