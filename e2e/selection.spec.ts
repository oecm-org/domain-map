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

/** Opens the map and waits until it is drawn: the level buttons move the camera only then. */
async function open(page: Page, hash: string) {
  await page.goto(hash);
  await expect(page.locator('.map-card-node').first()).toBeVisible();
}

/**
 * A point on the map, in view, on the inside of a region or the pane around them, away from the
 * cards, labels and controls.
 */
async function emptySpot(page: Page): Promise<{ x: number; y: number }> {
  const point = await page.locator('.map-diagram').evaluate((element) => {
    const box = element.getBoundingClientRect();
    const bottom = Math.min(box.bottom, window.innerHeight);
    for (let y = box.top + 40; y < bottom - 40; y += 16)
      for (let x = box.left + 60; x < box.right - 60; x += 16) {
        const hit = document.elementFromPoint(x, y);
        if (!hit || !element.contains(hit)) continue;
        if (hit.closest('button, a, .map-card-node, .map-arc-label, .react-flow__panel')) continue;
        if (hit.closest('.map-region') || hit.classList.contains('react-flow__pane'))
          return { x, y };
      }
    return undefined;
  });
  if (!point) throw new Error('no empty spot on the map');
  return point;
}

async function reveal(page: Page, id: string) {
  await page.evaluate((target) => {
    (
      window as unknown as { __domainMapTest?: { reveal(id: string): void } }
    ).__domainMapTest?.reveal(target);
  }, id);
}

test('pointing at another component previews it and leaves the selection lit', async ({ page }) => {
  await open(page, '/#/?dataset=demo&select=component:transfer-service');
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
  await open(page, '/#/?dataset=demo&select=component:transfer-service');
  await level(page, 'Components').click();

  // A drag moves the map and keeps the selection.
  const start = await emptySpot(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y + 60, { steps: 6 });
  await page.mouse.up();
  await expect(selected(page)).toBeVisible();
  await expect(page).toHaveURL(/select=component/);

  // A click on an empty part of the map, such as a region around its cards, clears it.
  const away = await emptySpot(page);
  await page.mouse.click(away.x, away.y);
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
  await open(page, '/#/?dataset=demo&select=component:transfer-service');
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

test('a click selects a domain where it is; a double click or the inspector zooms to it', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  const zoom = () =>
    page
      .locator('.react-flow__viewport')
      .evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);
  // Out to the domains, as a level chosen leaves the camera where it is.
  const zoomOut = async () => {
    const box = await page.locator('.react-flow').boundingBox();
    if (!box) throw new Error('no map');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let turn = 0; turn < 60 && (await zoom()) >= 0.45; turn += 1) {
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(40);
    }
    await level(page, 'Domains').click();
  };
  await zoomOut();
  // The zoom once the camera has stopped moving.
  const settled = async () => {
    let last = Number.NaN;
    await expect
      .poll(
        async () => {
          const now = await zoom();
          const still = Math.abs(now - last) < 1e-4;
          last = now;
          return still;
        },
        { intervals: [150] },
      )
      .toBe(true);
    return last;
  };
  const before = await settled();
  const payments = page.locator('.react-flow__node[data-id="region:payments"]').getByRole('button');

  // A click selects it and lights its bands, and the map stays where it is.
  await payments.first().click();
  await expect(page).toHaveURL(/select=domain(:|%3A)payments/);
  await expect(page.locator('.map-arc-band.map-is-lit').first()).toBeAttached();
  expect(await zoom()).toBeCloseTo(before, 3);

  // The inspector zooms to it.
  await page
    .getByRole('complementary', { name: 'Selection' })
    .getByRole('button', { name: 'Zoom to Payments' })
    .click();
  await expect.poll(zoom).toBeGreaterThan(before + 0.2);

  // So does a double click, from the domains again.
  await zoomOut();
  const out = await settled();
  await payments.first().dblclick();
  await expect.poll(zoom).toBeGreaterThan(out + 0.2);
  await expect(page).toHaveURL(/select=domain(:|%3A)payments/);
  // The domains level was kept; zooming to a domain keeps the components level instead.
  await expect(
    page.getByRole('navigation', { name: 'Level of detail' }).locator('[aria-current="true"]'),
  ).toHaveText('Components');
});

test('zoomed in, a selected domain keeps only its ring; zoomed out, its bands are back', async ({
  page,
}) => {
  await open(page, '/#/?dataset=demo&select=domain:payments');
  await level(page, 'Components').click();
  await expect(
    page.locator('.react-flow__node[data-id="region:payments"] .map-region'),
  ).toHaveClass(/map-region-selected/);
  // No line of its components stands out, and no card steps back.
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await expect(page.locator('.map-arc.map-is-lit')).toHaveCount(0);
  await expect(page.locator('.map-card.map-is-dim')).toHaveCount(0);

  await level(page, 'Domains').click();
  await expect(page.locator('.map-arc-band.map-is-lit').first()).toBeAttached();
  await expect(page).toHaveURL(/select=domain(:|%3A)payments/);
});
