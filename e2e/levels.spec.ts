import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// Zooming out a little to see more components keeps them: a level gives way only further out
// than where it appeared. A reader can also keep a level whatever the zoom.

const levels = (page: Page) => page.getByRole('navigation', { name: 'Level of detail' });
const shown = (page: Page) => levels(page).getByRole('button', { pressed: true });
const keep = (page: Page) => page.getByRole('checkbox', { name: 'Keep this level' });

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

test('a kept level stays whatever the zoom, until it is let go', async ({ page }) => {
  await openMap(page);
  await keep(page).check();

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
  await expect(keep(page)).toBeChecked();
  await expect(shown(page)).toHaveText('Details');

  // Let go, the level follows the zoom again.
  await keep(page).uncheck();
  await wheelUntil(page, true, (value) => value < 0.45);
  await expect(shown(page)).toHaveText('Domains');
});
