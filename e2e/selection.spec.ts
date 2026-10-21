import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// What is selected on the map stays lit; pointing at something else previews it lightly. A
// click on an empty part of the map or Escape clears the selection, and every level shows it at
// its own grain: zoomed out, a component is its domain and its own lines rolled up into bands.

const level = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Level of detail' })
    .getByRole('button', { name, exact: true });
const selected = (page: Page) =>
  page.getByRole('complementary', { name: 'Selection' }).getByRole('region', { name: 'Selected' });

async function reveal(page: Page, id: string) {
  await page.evaluate((target) => {
    (
      window as unknown as { __domainMapTest?: { reveal(id: string): void } }
    ).__domainMapTest?.reveal(target);
  }, id);
}

test('pointing at another component previews it and leaves the selection lit', async ({ page }) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await level(page, 'Components').click();
  const lit = page.locator('.map-arc:not(.map-arc-band).map-is-lit');
  await expect(lit.first()).toBeAttached();
  const count = await lit.count();

  await reveal(page, 'identity-service');
  await page.locator('.react-flow__node[data-id="card:identity-service"]').hover();
  await expect(page.locator('.map-arc.map-is-hint').first()).toBeAttached();
  await expect(page.locator('.map-card.map-is-hint').first()).toBeAttached();
  await expect(lit).toHaveCount(count);
  await expect(selected(page).getByRole('heading', { level: 2 })).toHaveText('Transfer service');
});

test('a click away or Escape clears the selection, and moving the map does not', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await level(page, 'Components').click();
  const region = page.locator('.react-flow__node[data-id="region:payments"]');
  const box = await region.boundingBox();
  if (!box) throw new Error('no region');

  // A drag moves the map and keeps the selection.
  await page.mouse.move(box.x + 12, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 112, box.y + 72, { steps: 6 });
  await page.mouse.up();
  await expect(selected(page)).toBeVisible();
  await expect(page).toHaveURL(/select=component/);

  // A click on the region around the cards clears it.
  await region.click({ position: { x: 12, y: 12 } });
  await expect(page).not.toHaveURL(/select=/);
  await expect(selected(page)).toHaveCount(0);

  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await expect(selected(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/select=/);
});

test('zoomed out, a selected component is its domain and its own lines in bands', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await level(page, 'Domains').click();
  await expect(page.locator('.react-flow__node[data-id="region:payments"]')).toContainText(
    'Selected: Transfer service',
  );
  // Its own bands are lit and labelled; the traffic of the whole map steps back without labels.
  const own = page.locator('.map-arc-label-band [data-edge-key^="selected:"]');
  await expect(own.first()).toBeVisible();
  const count = await own.count();
  await expect(page.locator('.map-arc-band.map-is-lit')).toHaveCount(count);
  await expect(page.locator('.map-arc-label-band')).toHaveCount(count);
  await own.first().getByRole('button').click();
  await expect(own.first().getByRole('listitem').first()).toContainText('Transfer service');

  // Zoomed in again, the component is there and still selected.
  await level(page, 'Components').click();
  await expect(
    page.locator('.map-card.map-is-active[data-component-id="transfer-service"]'),
  ).toBeAttached();
  await expect(page).toHaveURL(/select=component(:|%3A)transfer-service/);
});

test('zoomed in, a selected domain lights its cards and the lines across its border', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo&select=domain:payments');
  await level(page, 'Components').click();
  await expect(page.locator('.map-card[data-component-id="transfer-service"]')).toHaveClass(
    /map-is-lit/,
  );
  await expect(page.locator('.map-card[data-component-id="identity-service"]')).toHaveClass(
    /map-is-dim/,
  );
  const label = (source: string, target: string) =>
    page.locator('.map-arc-label').filter({
      has: page.locator(`[data-source-id="${source}"][data-target-id="${target}"]`),
    });
  await expect(label('api-gateway', 'transfer-service')).toHaveClass(/map-is-lit/);
  await expect(label('transfer-service', 'risk-service')).toHaveClass(/map-is-normal/);
});
