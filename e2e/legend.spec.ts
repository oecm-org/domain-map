import { expect, test } from './guard.ts';

// A legend opens as a bubble over the drawing: nothing on the page moves, and a click elsewhere
// or Escape closes it. Escape closes only the bubble, not the selection on the map.

test('opens the legend over the map and closes it again', async ({ page }) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  const map = page.locator('.map-diagram');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  const before = await map.boundingBox();
  const legend = page.getByRole('group', { name: 'Legend' });
  const button = page.getByRole('button', { name: 'Legend', exact: true });

  await button.click();
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Message or event');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(await map.boundingBox()).toEqual(before);

  await page.keyboard.press('Escape');
  await expect(legend).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(page).toHaveURL(/select=component/);

  await button.click();
  await expect(legend).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(legend).toHaveCount(0);
});
