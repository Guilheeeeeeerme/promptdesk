import { defineConfig } from '@playwright/test';

export default defineConfig({
  workers: 1,
  retries: 0,
  timeout: 75_000,
  reporter: 'list',
  use: {
    channel: process.env.PD_CHROMIUM === '1' ? undefined : 'chrome',
    actionTimeout: 8_000,
    trace: 'off',
    video: 'off',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 960 } } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
