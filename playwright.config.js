const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./test/browser",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  globalTimeout: 120000,
  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:18080",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm start",
    env: { PORT: "18080" },
    url: "http://127.0.0.1:18080",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
