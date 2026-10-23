import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// A card of the map says in its corner where its component runs, as its deployments record it:
// in the cloud or on-premise. Outside systems and components without a place say nothing.

const tag = (page: Page, id: string) =>
  page.locator(`.map-card[data-component-id="${id}"] .map-card-place`);

test('a card says whether its component runs in the cloud or on-premise', async ({ page }) => {
  await page.goto('/#/component/ledger-service?dataset=demo');
  await expect(tag(page, 'ledger-service')).toHaveText('On-premise');
  await expect(tag(page, 'ledger-service')).toHaveAttribute('title', 'Runs on-premise');

  await page.goto('/#/component/transfer-service?dataset=demo');
  await expect(tag(page, 'transfer-service')).toHaveText('Cloud');
  await expect(page.locator('.map-card[data-component-id="payment-provider"]')).toBeAttached();
  await expect(tag(page, 'payment-provider')).toHaveCount(0);

  await page.getByRole('button', { name: 'Legend' }).click();
  await expect(page.locator('.map-legend')).toContainText('Where it runs, as deployed');
});
