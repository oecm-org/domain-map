import { expect, test } from './guard.ts';

// The route draws only the components of the flow, on every way through it; those off the way
// shown step back. The view menu plays it on the whole map instead.

const cards = '.route-diagram .map-card-node';

test('draws only the components of the flow and dims those off the way', async ({ page }) => {
  await page.goto('/#/flow/top-up?dataset=demo');
  await expect(page.locator(cards).first()).toBeVisible();
  // The components of every way through the top-up, and no other.
  await expect(page.locator(cards)).toHaveCount(13);
  await expect(page.locator('.map-card[data-component-id="fx-quote-service"]')).toHaveCount(0);
  await expect(page.locator('.route-diagram .map-card.map-is-dim')).toHaveCount(0);

  // A shorter way keeps the picture and dims what it does not reach.
  // The ways follow the address, so the radio is checked once the address changes.
  const rejected = page.getByRole('radio', { name: /Rejected by risk rules/ });
  await rejected.click();
  await expect(rejected).toBeChecked();
  await expect(page).toHaveURL(/route\.way=/);
  await expect(page.locator(cards)).toHaveCount(13);
  await expect(page.locator('.map-card[data-component-id="ledger-service"]')).toHaveClass(
    /map-is-dim/,
  );
  await expect(page.locator('.map-card[data-component-id="risk-service"]')).not.toHaveClass(
    /map-is-dim/,
  );

  // The view menu plays it on the whole map, on the same way, and comes back.
  await page.locator('.route-diagram').click({ button: 'right', position: { x: 40, y: 40 } });
  await page.getByRole('menuitemradio', { name: /On the whole map/ }).click();
  await expect(page).toHaveURL(/route\.scope=map/);
  await expect(page).toHaveURL(/route\.way=/);
  await expect(page.locator(cards)).toHaveCount(18);
  await expect(page.getByText('On the whole map (trial)')).toBeVisible();
  await page.getByRole('link', { name: 'Back to With only its components' }).click();
  await expect(page).not.toHaveURL(/route\.scope/);
  await expect(page.locator(cards)).toHaveCount(13);
});
