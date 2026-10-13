import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

/** The scripts the page requested beyond the entry and the dataset worker. */
async function lazyScripts(page: Page, requested: readonly string[]): Promise<string[]> {
  const html = await (await page.request.get('/')).text();
  const initial = new Set(
    [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.js)"/g)].map((match) => match[1]),
  );
  return requested.filter((name) => !initial.has(name) && !name.startsWith('worker-'));
}

// Diagrams and their libraries load only when a diagram is shown (ADR 0004).
test('loads no diagram code while the lists are shown', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.js')) requested.push(path.slice(path.lastIndexOf('/') + 1));
  });

  await page.goto('/#/?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/component/transfer-service?dataset=demo&graph=list&flows=list');
  await expect(page.getByRole('heading', { level: 1, name: 'Transfer service' })).toBeVisible();
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/flow/top-up?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-flow-renderer="list"]')).toBeVisible();
  expect(await lazyScripts(page, requested)).toEqual([]);

  // The same check sees a diagram load.
  await page.goto('/#/?dataset=demo&graph=c4');
  await expect(page.locator('[data-graph-renderer="c4"] .dm-diagram')).toBeVisible();
  expect((await lazyScripts(page, requested)).length).toBeGreaterThan(0);
});
