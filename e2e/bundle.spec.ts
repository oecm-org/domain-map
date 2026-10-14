import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

/**
 * The scripts and style sheets the page requested beyond the entry, the dataset worker and the
 * flow page, which loads when a flow is opened: its own chunk and the flow logic it shares with
 * the flow diagrams.
 */
async function lazyFiles(page: Page, requested: readonly string[]): Promise<string[]> {
  const html = await (await page.request.get('/')).text();
  const initial = new Set(
    [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.(?:js|css))"/g)].map((match) => match[1]),
  );
  return requested.filter(
    (name) => !initial.has(name) && !/^(worker|FlowView|walks)-[\w-]+\.js$/.test(name),
  );
}

// Diagrams and their libraries load only when a diagram is shown (ADR 0004).
test('loads no diagram code while the lists are shown', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\.(js|css)$/.test(path)) requested.push(path.slice(path.lastIndexOf('/') + 1));
  });

  await page.goto('/#/?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/component/transfer-service?dataset=demo&graph=list&flows=list');
  await expect(page.getByRole('heading', { level: 1, name: 'Transfer service' })).toBeVisible();
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/flow/top-up?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-flow-renderer="list"]')).toBeVisible();
  expect(await lazyFiles(page, requested)).toEqual([]);

  // The same check sees a diagram load.
  await page.goto('/#/?dataset=demo&graph=c4');
  await expect(page.locator('[data-graph-renderer="c4"] .dm-diagram')).toBeVisible();
  expect((await lazyFiles(page, requested)).length).toBeGreaterThan(0);
});
