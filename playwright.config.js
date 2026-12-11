// Tests automatiques de Tetrazz (npm test), lancés aussi par GitHub à chaque envoi sur main.
// - projet « site » : le site servi tel quel par tests/helpers/static-server.js, avec un faux Supabase ;
// - projet « worker » : le vrai Worker lancé par `wrangler dev`, devant un faux Supabase REST.
import { defineConfig, devices } from '@playwright/test';

const SITE = 'http://127.0.0.1:8788', WORKER = 'http://127.0.0.1:8790';

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 820 },
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'site', testIgnore: /worker\.spec/, use: { baseURL: SITE } },
    { name: 'worker', testMatch: /worker\.spec/, use: { baseURL: WORKER } },
  ],
  webServer: [
    { command: 'node tests/helpers/static-server.js 8788', url: SITE + '/robots.txt', reuseExistingServer: !process.env.CI },
    { command: 'node tests/helpers/mock-rest.js 8791', port: 8791, reuseExistingServer: !process.env.CI },
    {
      command: 'npx wrangler dev --port 8790 --ip 127.0.0.1 --log-level warn',
      url: WORKER + '/robots.txt',
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { SUPABASE_URL: 'http://127.0.0.1:8791', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', WRANGLER_SEND_METRICS: 'false' },
    },
  ],
});
