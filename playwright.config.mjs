import { defineConfig, devices } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';
const baseURL = `${origin}/Reviz-ISTQB-IA-web/`;
const dedicatedSuites = ['**/layout.spec.mjs', '**/accessibility.spec.mjs'];

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.REVIZ_CHROMIUM_PATH },
  },
  projects: [
    { name: 'Bureau', testIgnore: dedicatedSuites, use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'Mobile', testIgnore: dedicatedSuites, use: { ...devices['Pixel 7'] } },
    { name: 'Affichage', testMatch: '**/layout.spec.mjs', use: { browserName: 'chromium' } },
    { name: 'Accessibilité', testMatch: '**/accessibility.spec.mjs', use: { browserName: 'chromium', viewport: { width: 1280, height: 900 } } },
  ],
  webServer: {
    command: 'npm run start',
    url: baseURL,
    timeout: 30_000,
  },
});
