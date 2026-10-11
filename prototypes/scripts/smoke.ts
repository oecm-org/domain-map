#!/usr/bin/env node
// Opens every built prototype in Chromium, in the light and the dark theme: it must render
// without console errors and without requests outside the page. Screenshots for review go
// to prototypes/dist/screens.
// Usage: npm run proto:smoke [-- --only <name>]
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import type { AddressInfo } from 'node:net';

const { values } = parseArgs({ options: { only: { type: 'string' } } });
const dist = resolve(import.meta.dirname, '..', 'dist');
const screens = join(dist, 'screens');
mkdirSync(screens, { recursive: true });

const pages = readdirSync(dist)
  .filter((file) => file.endsWith('.html'))
  .map((file) => file.slice(0, -'.html'.length))
  .filter((name) => !values.only || values.only === name);

// Like the web host the pages are published on: inline code runs, nothing else loads.
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
].join('; ');
const server = createServer((request, response) => {
  const name = (request.url ?? '/').split('?')[0]?.replace(/^\//, '') ?? '';
  const file = join(dist, name);
  if (!/^[\w-]+\.html$/.test(name) || !existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': POLICY,
  });
  response.end(readFileSync(file));
});
await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const browser = await chromium.launch();
let failures = 0;

for (const name of pages) {
  for (const colorScheme of ['light', 'dark'] as const) {
    const context = await browser.newContext({
      colorScheme,
      viewport: { width: 1440, height: 900 },
    });
    const outside: string[] = [];
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) {
        return route.continue();
      }
      outside.push(url);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(`${origin}/${name}.html`);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(screens, `${name}-${colorScheme}.png`) });
    const problems = [...errors, ...outside.map((url) => `request outside the page: ${url}`)];
    console.log(`${problems.length === 0 ? 'ok  ' : 'FAIL'} ${name} (${colorScheme})`);
    for (const problem of problems) console.log(`     ${problem.slice(0, 300)}`);
    if (problems.length > 0) failures++;
    await context.close();
  }
}

await browser.close();
server.close();
if (!existsSync(screens)) mkdirSync(screens);
process.exitCode = failures > 0 ? 1 : 0;
