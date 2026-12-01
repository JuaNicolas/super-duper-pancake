import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './component-tests',
  outputDir: './storybook-test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{projectName}/{arg}{ext}',
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env['CI'],
  reporter: [['list'], ['html', { outputFolder: 'storybook-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:6006',
    locale: 'en-US',
    reducedMotion: 'reduce',
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: 'npm run storybook -- --ci --no-open --host 127.0.0.1',
    url: 'http://127.0.0.1:6006/iframe.html',
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
