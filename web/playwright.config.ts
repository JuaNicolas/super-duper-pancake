import { defineConfig, devices } from '@playwright/test';

const port = 4300;
const baseURL = `http://127.0.0.1:${port}`;
const ci = !!process.env['CI'];
const production = process.env['E2E_USE_BUILD'] === 'true';

export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 2 : 0,
  workers: ci ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: production ? 'npm run serve:dist' : `npm run start -- --host 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: !ci && !production,
    timeout: 120_000,
    env: { NG_CLI_ANALYTICS: 'false' },
  },
});
