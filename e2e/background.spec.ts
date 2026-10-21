import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The map of the system, and of a domain, leaves retired and peripheral components out unless
// the reader asks for them; their own pages show them, and a deprecated one is marked.

const card = (page: Page, id: string) => page.locator(`.map-card[data-component-id="${id}"]`);

async function open(page: Page, hash: string) {
  await page.goto(hash);
  await expect(page.locator('.map-card-node').first()).toBeVisible({ timeout: 30_000 });
}

test('leaves retired and peripheral components off a domain’s map until asked', async ({
  page,
}) => {
  await open(page, '/#/?dataset=marketplace&domain=storefront');
  await expect(card(page, 'storefront-api')).toBeAttached();
  await expect(card(page, 'classic-shop')).toHaveCount(0);
  await expect(card(page, 'storefront-metrics-job')).toHaveCount(0);
  await expect(page.locator('.counts')).toContainText('2 retired or peripheral are not shown');

  // The switch draws them, marked, and the address keeps the choice.
  const toggle = page.getByRole('checkbox', { name: 'Show retired and peripheral (2)' });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page).toHaveURL(/background=shown/);
  await expect(card(page, 'classic-shop')).toHaveClass(/map-is-retired/);
  await expect(card(page, 'classic-shop')).toContainText('retired');
  await expect(card(page, 'storefront-metrics-job')).toContainText('peripheral');
  await expect(page.locator('.counts')).not.toContainText('not shown');
});

test('shows a retired component on its own page, and marks a deprecated one', async ({ page }) => {
  await page.goto('/#/component/classic-shop?dataset=marketplace');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Classic shop');
  await expect(page.locator('.label-line .badge').filter({ hasText: 'retired' })).toBeVisible();
  await expect(card(page, 'classic-shop')).toBeAttached();

  await open(page, '/#/?dataset=marketplace&domain=shipping');
  await expect(card(page, 'tracking-poll-job')).toHaveClass(/map-is-deprecated/);
  await expect(card(page, 'tracking-poll-job')).toContainText('deprecated');
});
