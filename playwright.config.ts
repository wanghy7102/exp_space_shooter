import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  forbidOnly: true,
  // Limit concurrency so Chromium main-thread stalls do not stretch real-time key-tap or clock-pause windows.
  workers: 2,
  snapshotPathTemplate: "{testDir}/visual/{arg}{ext}",
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 960, height: 800 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run preview -- --host 127.0.0.1 --strictPort",
      port: 4173,
    },
    {
      command:
        "npm run dev -- --mode browser-test --host 127.0.0.1 --port 4174 --strictPort",
      port: 4174,
    },
  ],
});
