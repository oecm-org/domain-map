import { defineConfig, devices } from '@playwright/test';

// npm run likec4:check sets DOMAINMAP_LIKEC4: the server then also serves the demo's LikeC4 page
// under /likec4/ (ADR 0005), on a port of its own, so that a server without it is never reused.
const LIKEC4 = Boolean(process.env['DOMAINMAP_LIKEC4']);

// DOMAINMAP_E2E_PORT picks another port, so that a server left over from another checkout is
// never tested by mistake.
const PORT = Number(process.env['DOMAINMAP_E2E_PORT'] ?? (LIKEC4 ? 4175 : 4174));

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
    command: `node packages/viewer/serve.ts --port ${PORT}${LIKEC4 ? ' --likec4 generated/likec4' : ''}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env['CI'],
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
