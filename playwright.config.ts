import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 16000,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:5185",
    actionTimeout: 4000,
  },
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 5185 --strictPort --bypass-lock",
    env: { NEAR_TEST: "1" },
    url: "http://127.0.0.1:5185",
    reuseExistingServer: false,
  },
});
