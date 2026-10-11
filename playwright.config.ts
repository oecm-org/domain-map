import { defineConfig, devices } from '@playwright/test';

// npm run eval picks a free port, so that a server left over from another checkout is
// never tested by mistake.
const PORT = Number(process.env['DOMAINMAP_E2E_PORT'] ?? 4174);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  // The viewer must be built first: npm run test:e2e does both.
  webServer: {
    command: `node packages/viewer/serve.ts --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env['CI'],
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
