#!/usr/bin/env node
// Walks through the main views of a built prototype and takes a screenshot of each, for
// reviewing the drawings. The steps are clicks on visible text.
// Usage: node scripts/tour.ts <name> <step>... where a step is "click:<text>",
// "dblclick:<text>", "node:<text>" or "dblnode:<text>" (a drawn node with that text),
// "key:<key>", "zoom:<wheel delta>", "hash:<location hash>", "url" (prints the address) or
// "shot:<file name>".
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [name, ...steps] = process.argv.slice(2);
if (!name) throw new Error('Name a prototype, for example "c4".');
const dist = resolve(import.meta.dirname, '..', 'dist');
const screens = join(dist, 'screens');
mkdirSync(screens, { recursive: true });

const server = createServer((_, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(readFileSync(join(dist, `${name}.html`)));
});
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (error) => console.log(`error: ${String(error)}`));
await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
await page.waitForTimeout(1200);

for (const step of steps) {
  const [action, ...rest] = step.split(':');
  const value = rest.join(':');
  if (action === 'shot') {
    // A name ending in .jpg makes a smaller picture, for embedding in a page.
    await page.screenshot(
      value.endsWith('.jpg')
        ? { path: join(screens, value), type: 'jpeg', quality: 72 }
        : { path: join(screens, `${value}.png`) },
    );
  } else if (action === 'click' || action === 'dblclick') {
    const target = page.getByText(value, { exact: true }).first();
    if (action === 'click') await target.click();
    else await target.dblclick();
    await page.waitForTimeout(1000);
  } else if (action === 'node' || action === 'dblnode') {
    const node = page.locator('[data-node], .react-flow__node', { hasText: value }).first();
    // A drawn circle is the reliable spot to press; the middle of a node with its label may be empty.
    const circle = node.locator('circle').first();
    const target = (await circle.count()) > 0 ? circle : node;
    if (action === 'node') await target.click();
    else await target.dblclick();
    await page.waitForTimeout(1000);
  } else if (action === 'url') {
    console.log(page.url());
  } else if (action === 'hash') {
    await page.evaluate((hash) => {
      location.hash = hash;
    }, value);
    await page.waitForTimeout(1500);
  } else if (action === 'key') {
    await page.keyboard.press(value);
    await page.waitForTimeout(600);
  } else if (action === 'zoom') {
    await page.mouse.move(560, 470);
    await page.mouse.wheel(0, Number(value));
    await page.waitForTimeout(900);
  }
}

await browser.close();
server.close();
