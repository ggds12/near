import { defineConfig } from "@playwright/test";
// Shared CI machines can stall for seconds. Tests still get a single try.
const slow = process.env.CI ? 3 : 1;
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 16000 * slow,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:5185",
    actionTimeout: 4000 * slow,
  },
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 5185 --strictPort --bypass-lock",
    env: { NEAR_TEST: "1" },
    url: "http://127.0.0.1:5185",
    reuseExistingServer: false,
  },
});
