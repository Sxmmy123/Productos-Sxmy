import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5174",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: process.env.SXMY_QA_EXTERNAL
    ? undefined
    : {
        command:
          "node node_modules/vite/bin/vite.js --config tests/vite.qa.config.ts",
        url: "http://127.0.0.1:5174",
        reuseExistingServer: false,
        timeout: 60000,
      },
});
