import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against demo mode: the real screens, answered by the pretend backend in src/demo.
// All of its data lives in the browser tab, so every test starts from the same samples and tests can
// run side by side. Row-level security and real payments are covered by vitest.backend.config.ts.
//
// Port 4190, not the 4180 of `npm run demo`, so both can be open at once.
const PORT = 4190;

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-PH',
    timezoneId: 'Asia/Manila',
    serviceWorkers: 'block',
    contextOptions: { reducedMotion: 'reduce' },
    // Longer than any screen takes, short enough that a missing button fails quickly.
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx vite --mode demo --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
