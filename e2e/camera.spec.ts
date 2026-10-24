import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

/** Where the map's camera stands, as its viewport transform. */
const viewport = (page: Page) =>
  page
    .locator('[data-graph-renderer="map"] .react-flow__viewport')
    .evaluate((element) => (element as HTMLElement).style.transform);

/** Waits until the camera stops moving, and says where it stands. */
async function settled(page: Page): Promise<string> {
  let last = '';
  await expect
    .poll(async () => {
      const now = await viewport(page);
      const still = now === last;
      last = now;
      return still;
    })
    .toBe(true);
  return last;
}

test('Back finds the map where it was left', async ({ page }) => {
  await page.goto('/#/home?dataset=demo');
  const map = page.locator('[data-graph-renderer="map"]');
  await expect(map.locator('.react-flow__viewport')).toBeVisible();
  const start = await settled(page);
  const box = await map.boundingBox();
  if (!box) throw new Error('no map');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -200);
  const moved = await settled(page);
  expect(moved).not.toBe(start);

  await page
    .getByRole('navigation', { name: 'All pages' })
    .getByRole('treeitem', { name: /^Flows/ })
    .click();
  await expect(page).toHaveURL(/#\/flows/);
  await page.goBack();
  await expect(map.locator('.react-flow__viewport')).toBeVisible();
  await expect.poll(() => viewport(page)).toBe(moved);
});
