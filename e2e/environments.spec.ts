import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The environment is a point of view in the top bar: all of them, or one, without what does not
// exist there. A component, an interaction or a step says where it exists when that is not
// everywhere; a flow in one environment shows only the steps that happen there.

const environment = (page: Page) => page.getByRole('banner').getByLabel('Environment');

test('the top bar narrows every page to one environment', async ({ page }) => {
  await page.goto('/#/component/payment-provider?dataset=demo');
  await expect(
    page.locator('.view-header .badge', { hasText: 'only in Production' }),
  ).toBeVisible();

  await page.goto('/#/inventory?dataset=demo');
  const rows = page.locator('.inventory-table tbody tr');
  await expect(rows).toHaveCount(18);
  const provider = page.locator('tr[data-component-id="payment-provider"]');
  await expect(provider).toContainText('only in Production');

  // The inventory lists the components that some environments do without.
  await page
    .getByRole('group', { name: 'Narrow the inventory' })
    .getByLabel('Environments')
    .selectOption('partial');
  await expect(rows).toHaveCount(2);
  await page
    .getByRole('group', { name: 'Narrow the inventory' })
    .getByLabel('Environments')
    .selectOption('');

  // One environment leaves out what it does not have, and the choice stays in the address.
  await environment(page).selectOption('staging');
  await expect(page).toHaveURL(/env=staging/);
  await expect(rows).toHaveCount(17);
  await expect(provider).toHaveCount(0);
  await expect(page.locator('tr[data-component-id="payment-sandbox"]')).toHaveCount(1);
  await expect(page.locator('.env-switch-active')).toBeVisible();

  await environment(page).selectOption('');
  await expect(page).not.toHaveURL(/env=/);
  await expect(rows).toHaveCount(18);
});

test('a flow shows the steps that happen in the environment chosen', async ({ page }) => {
  const step = (key: string) => page.locator(`[data-step-key="${key}"]`);
  await page.goto('/#/flow/top-up?dataset=demo&flows=list');
  // Every environment: both ways of charging, each saying where it happens.
  await expect(step('charge-sandbox')).toContainText('only in Staging');
  await expect(step('charge-card')).toContainText('only in Production');

  await environment(page).selectOption('production');
  await expect(step('charge-card')).toBeVisible();
  await expect(step('charge-sandbox')).toHaveCount(0);

  await environment(page).selectOption('staging');
  await expect(step('charge-sandbox')).toBeVisible();
  await expect(step('charge-card')).toHaveCount(0);

  // The details of a step say where it happens.
  const details = page.getByRole('region', { name: 'Step' });
  await page.goto('/#/flow/top-up/step/charge-sandbox?dataset=demo');
  await expect(details).toContainText('Happens only in Staging.');
  await page.goto('/#/flow/top-up/step/store-pending?dataset=demo&env=staging');
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page).toHaveURL(/\/step\/charge-sandbox/);
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page).not.toHaveURL(/\/step\/charge-card/);
});

test('a flow that does not exist in the environment is left out, and says so', async ({ page }) => {
  const main = page.getByRole('main');
  await page.goto('/#/flows?dataset=demo&env=staging');
  await expect(main.getByRole('link', { name: 'Add money from a card' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Refund a top-up' })).toHaveCount(0);

  await page.goto('/#/flow/refund?dataset=demo&env=staging');
  await expect(main.getByRole('status')).toContainText(
    'This flow does not exist in Staging; it is shown as it runs where it does.',
  );
  await environment(page).selectOption('production');
  await expect(main.getByText('This flow does not exist in')).toHaveCount(0);
});
