import { expect, test } from './guard.ts';

// On trial, the route draws only the components of the flow, on every way through it; those off
// the way shown step back. The view menu goes back to the whole map.

const cards = '.route-diagram .map-card-node';

test('draws only the components of the flow and dims those off the way', async ({ page }) => {
  await page.goto('/#/flow/top-up?dataset=demo&route.scope=flow');
  await expect(page.locator(cards).first()).toBeVisible();
  // The components of every way through the top-up, and no other.
  await expect(page.locator(cards)).toHaveCount(13);
  await expect(page.locator('.map-card[data-component-id="fx-quote-service"]')).toHaveCount(0);
  await expect(page.locator('.route-diagram .map-card.map-is-dim')).toHaveCount(0);
  await expect(page.getByText('With only its components (trial)')).toBeVisible();

  // A shorter way keeps the picture and dims what it does not reach.
  await page.getByRole('radio', { name: /Rejected by risk rules/ }).check();
  await expect(page).toHaveURL(/route\.scope=flow/);
  await expect(page).toHaveURL(/route\.way=/);
  await expect(page.locator(cards)).toHaveCount(13);
  await expect(page.locator('.map-card[data-component-id="ledger-service"]')).toHaveClass(
    /map-is-dim/,
  );
  await expect(page.locator('.map-card[data-component-id="risk-service"]')).not.toHaveClass(
    /map-is-dim/,
  );

  // The view menu draws it on the whole map again, on the same way.
  await page.locator('.route-diagram').click({ button: 'right', position: { x: 40, y: 40 } });
  await page.getByRole('menuitemradio', { name: /On the whole map/ }).click();
  await expect(page).not.toHaveURL(/route\.scope/);
  await expect(page).toHaveURL(/route\.way=/);
  await expect(page.locator(cards)).toHaveCount(18);
});
