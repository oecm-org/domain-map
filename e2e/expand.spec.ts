import { expect, test } from './guard.ts';

// "Expand all" opens every line and band of the map with its interactions, at every level;
// "Collapse all" closes them again.
test('expands and collapses every line and band of the map', async ({ page }) => {
  await page.goto('/#/?dataset=grocery&graph=map');
  const map = page.locator('[data-graph-renderer="map"]');
  await expect(map.locator('.react-flow__viewport')).toBeVisible();
  const lists = map.locator('.dm-interactions');
  for (const level of ['Domains', 'Components']) {
    await map.getByRole('button', { name: level, exact: true }).click();
    await page.getByRole('button', { name: 'Expand all interactions' }).click();
    await expect.poll(() => lists.count()).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Collapse all' }).click();
    await expect(lists).toHaveCount(0);
  }
});
