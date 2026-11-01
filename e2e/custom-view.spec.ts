import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The map can be narrowed by hand to some domains, systems and components. The address keeps
// what was picked, so that a link shows the same map.

const card = (page: Page, id: string) => page.locator(`.map-card[data-component-id="${id}"]`);

test('picks what the map shows, keeps it in the address and shows everything again', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo');
  await expect(page.locator('.map-card-node').first()).toBeAttached();
  await page.getByRole('button', { name: 'Choose what to show' }).click();
  const picker = page.getByRole('group', { name: 'Choose what the map shows' });
  await picker.getByRole('searchbox').fill('money');
  // The address changes first, then the box follows it.
  await picker.getByRole('checkbox', { name: /Money movement/ }).click();
  await expect(picker.getByRole('checkbox', { name: /Money movement/ })).toBeChecked();
  await expect(page).toHaveURL(/show=money-movement/);
  await picker.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Components', exact: true }).click();
  await expect(card(page, 'transfer-service')).toBeVisible();
  await expect(card(page, 'api-gateway')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Your view' })).toContainText('1 system');
  const inspector = page.getByRole('complementary', { name: 'Selection' });
  await expect(inspector.getByRole('region', { name: 'Your view' })).toContainText(
    'Money movement',
  );

  // What it talks with stands around it, drawn as surroundings.
  await page.getByRole('button', { name: 'Edit' }).click();
  await picker.getByRole('checkbox', { name: 'Also show what they talk with' }).click();
  await expect(page).toHaveURL(/around=1/);
  await expect(card(page, 'api-gateway')).toHaveAttribute('data-outside', '');

  await page.getByRole('button', { name: 'Show everything' }).click();
  await expect(page).not.toHaveURL(/show=/);
  await expect(card(page, 'api-gateway')).toBeAttached();
  await expect(card(page, 'api-gateway')).not.toHaveAttribute('data-outside', '');
});

test('a link with a scope opens the same map, and the inspector adds to it', async ({ page }) => {
  await page.goto('/#/?dataset=demo&show=ledger');
  await page.getByRole('button', { name: 'Components', exact: true }).click();
  await expect(card(page, 'ledger-service')).toBeVisible();
  await expect(card(page, 'wallet-service')).toHaveCount(0);

  await page.goto('/#/?dataset=demo&select=component%3Awallet-service');
  const inspector = page.getByRole('complementary', { name: 'Selection' });
  await inspector.getByRole('button', { name: 'Show only Wallet service' }).click();
  await expect(page).toHaveURL(/show=wallet-service/);
  await page.goto('/#/?dataset=demo&show=wallet-service&select=component%3Atransfer-service');
  await inspector.getByRole('button', { name: 'Add Transfer service to your view' }).click();
  await expect(page).toHaveURL(/show=wallet-service%2Ctransfer-service/);
});
