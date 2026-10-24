import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// Zooming out a little to see more components keeps them: a level gives way only further out
// than where it appeared. A level chosen is kept whatever the zoom, until Auto is chosen again.

const levels = (page: Page) => page.getByRole('navigation', { name: 'Level of detail' });
/** The level the map shows. */
const shown = (page: Page) => levels(page).locator('[aria-current="true"]');
const auto = (page: Page) => levels(page).getByRole('button', { name: 'Auto' });

/** The zoom of the map, read from its viewport. */
function zoom(page: Page): Promise<number> {
  return page
    .locator('.react-flow__viewport')
    .evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);
}

/** Turns the wheel over the map, a little at a time, until the zoom is where it should be. */
async function wheelUntil(page: Page, out: boolean, done: (zoom: number) => boolean) {
  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('no map');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let turn = 0; turn < 60; turn += 1) {
    if (done(await zoom(page))) return;
    await page.mouse.wheel(0, out ? 40 : -40);
    await page.waitForTimeout(40);
  }
  throw new Error(`the zoom did not get there (${await zoom(page)})`);
}

async function openMap(page: Page) {
  await page.goto('/#/?dataset=demo');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await expect(shown(page)).toHaveText('Components');
  // Auto follows the zoom, and the level shown is marked without being chosen.
  await expect(auto(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(shown(page)).toHaveAttribute('aria-pressed', 'false');
}

test('a level stays while zooming out a little and gives way further out', async ({ page }) => {
  await openMap(page);

  await wheelUntil(page, true, (value) => value < 0.58 && value > 0.5);
  await expect(shown(page)).toHaveText('Components');
  await expect(page.locator('.map-card-node').first()).toBeVisible();

  await wheelUntil(page, true, (value) => value < 0.47);
  await expect(shown(page)).toHaveText('Domains');

  // Back in, the components come where they always did, not before.
  await wheelUntil(page, false, (value) => value > 0.5 && value < 0.6);
  await expect(shown(page)).toHaveText('Domains');
  await wheelUntil(page, false, (value) => value >= 0.63);
  await expect(shown(page)).toHaveText('Components');
});

test('choosing a level leaves the camera where it is, unless the cards are too small', async ({
  page,
}) => {
  await openMap(page);
  // Zoomed in on the components, choosing their level keeps the view as it is.
  await wheelUntil(page, false, (value) => value > 1);
  const transform = () =>
    page
      .locator('.react-flow__viewport')
      .evaluate((element) => (element as HTMLElement).style.transform);
  const before = await transform();
  await levels(page).getByRole('button', { name: 'Components' }).click();
  await expect(shown(page)).toHaveText('Components');
  await page.waitForTimeout(600);
  expect(await transform()).toBe(before);

  // Zoomed far out, the details come with the zoom that makes them readable.
  await wheelUntil(page, true, (value) => value < 0.4);
  await levels(page).getByRole('button', { name: 'Details' }).click();
  await expect.poll(() => zoom(page)).toBeGreaterThan(1);
});

test('a chosen level stays whatever the zoom, until Auto is chosen', async ({ page }) => {
  await openMap(page);
  await levels(page).getByRole('button', { name: 'Components' }).click();
  await expect(levels(page).getByRole('button', { name: 'Components' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(auto(page)).toHaveAttribute('aria-pressed', 'false');

  await wheelUntil(page, true, (value) => value < 0.35);
  await expect(shown(page)).toHaveText('Components');
  await expect(page.locator('.map-card-node').first()).toBeVisible();

  // Another level is kept from its button on.
  await levels(page).getByRole('button', { name: 'Details' }).click();
  await expect(shown(page)).toHaveText('Details');
  await wheelUntil(page, true, (value) => value < 0.7);
  await expect(shown(page)).toHaveText('Details');

  // The choice lasts in this tab, also on the next visit of the map.
  await page.reload();
  await expect(levels(page).getByRole('button', { name: 'Details' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(shown(page)).toHaveText('Details');

  // With Auto, the level follows the zoom again.
  await auto(page).click();
  await expect(auto(page)).toHaveAttribute('aria-pressed', 'true');
  await wheelUntil(page, true, (value) => value < 0.45);
  await expect(shown(page)).toHaveText('Domains');
});
