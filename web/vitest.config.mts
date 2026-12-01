import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { storybookAngularVitest } from '@storybook/angular-vite/vitest';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [
    storybookAngularVitest({ tsConfig: '.storybook/tsconfig.json', zoneless: true }),
    storybookTest({ configDir: resolve('.storybook') }),
  ],
  test: {
    name: 'storybook',
    testTimeout: 15_000,
    maxWorkers: 2,
    browser: {
      enabled: true,
      provider: playwright({ contextOptions: { reducedMotion: 'reduce', locale: 'en-US' } }),
      headless: true,
      instances: [{ browser: 'chromium' }],
    },
  },
});
