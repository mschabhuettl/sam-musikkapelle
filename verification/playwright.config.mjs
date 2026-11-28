import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: 'member-form.spec.mjs', retries: 0,
  use: { baseURL: 'http://127.0.0.1:8765', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 375, height: 812 } } },
  ],
  webServer: { command: 'python3 -m http.server 8765 --bind 127.0.0.1 --directory ../upstream/target/member-browser/browser', url: 'http://127.0.0.1:8765', timeout: 30000 },
});
