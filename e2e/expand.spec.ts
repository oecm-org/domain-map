import { expect, test } from './guard.ts';

// On the map one label is open at a time, until it is closed or another opens; pointing only
// lights lines. The other views keep Expand all and Collapse all.
test('opens one label of the map at a time, wherever the pointer goes', async ({ page }) => {
  await page.goto('/#/?dataset=grocery&graph=map&select=component:catalog-service');
  const map = page.locator('[data-graph-renderer="map"]');
  await expect(map.locator('.react-flow__viewport')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Expand all interactions' })).toHaveCount(0);
  await map.getByRole('button', { name: 'Components', exact: true }).click();
  const lists = map.locator('.dm-interactions');

  const fromGateway = map.getByRole('button', { name: /from API gateway to Catalog service/ });
  const toDatabase = map.getByRole('button', { name: /from Catalog service to Catalog database/ });
  await fromGateway.click();
  await expect(lists).toHaveCount(1);
  // It stays open when the pointer leaves.
  await page.mouse.move(5, 5);
  await expect(lists).toHaveCount(1);
  // Another one opens in its place.
  await toDatabase.click();
  await expect(lists).toHaveCount(1);
  await expect(toDatabase).toHaveAttribute('aria-expanded', 'true');
  await expect(fromGateway).toHaveAttribute('aria-expanded', 'false');
  // A second click closes it.
  await toDatabase.click();
  await expect(lists).toHaveCount(0);
});

test('keeps Expand all and Collapse all in views that list interactions under lines', async ({
  page,
}) => {
  await page.goto('/#/?dataset=grocery&graph=c4');
  await expect(page.getByRole('button', { name: 'Expand all interactions' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Collapse all' })).toBeVisible();
});
