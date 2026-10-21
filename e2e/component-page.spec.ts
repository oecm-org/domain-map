import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// A component page draws only the component's neighborhood. A click selects a card, as on the
// map of the system; a double click opens its page.

const card = (page: Page, id: string) => page.locator(`.map-card[data-component-id="${id}"]`);

test('a component page draws only its neighborhood', async ({ page }) => {
  await page.goto('/#/component/transfer-service?dataset=demo');
  await expect(card(page, 'transfer-service')).toBeVisible();
  await expect(card(page, 'api-gateway')).toBeAttached();
  await expect(card(page, 'risk-service')).toBeAttached();
  // Two hops away, so not drawn with one.
  await expect(card(page, 'identity-service')).toHaveCount(0);
  await expect(page.locator('[data-outside]')).toHaveCount(0);
});

test('a double click on a card opens its page, on a component page and on the map', async ({
  page,
}) => {
  await page.goto('/#/component/transfer-service?dataset=demo');
  await expect(card(page, 'risk-service')).toBeAttached();
  await card(page, 'risk-service').locator('.map-card-button').dblclick();
  await expect(page).toHaveURL(/#\/component\/risk-service/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Risk service');

  await page.goto('/#/?dataset=demo');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await page.evaluate(() => {
    (
      window as unknown as { __domainMapTest?: { reveal(id: string): void } }
    ).__domainMapTest?.reveal('wallet-service');
  });
  await card(page, 'wallet-service').locator('.map-card-button').dblclick();
  await expect(page).toHaveURL(/#\/component\/wallet-service/);
});
