import { expect, test } from './guard.ts';

// A domain named by the filter shows as a chip beside the breadcrumbs, and the sections of the
// tree count within it; the filters fold away.
test('a domain in the filter is said beside the breadcrumbs and counted in the tree', async ({
  page,
}) => {
  await page.goto('/#/?dataset=demo&domain=payments');
  const tree = page.getByRole('navigation', { name: 'All pages' });
  const flows = tree.getByRole('treeitem', { name: /^Flows/ });
  await expect(page.getByText('In Payments')).toBeVisible();
  await expect(flows.locator('.nav-count')).toHaveText('3');

  await flows.click();
  await expect(page).toHaveURL(/#\/flows\?.*domain=payments/);
  await expect(page.getByRole('status')).toContainText('Filtered: 3 of 5 flows');

  await page.getByRole('link', { name: 'The whole system instead of Payments' }).click();
  await expect(page).not.toHaveURL(/domain=/);
  await expect(flows.locator('.nav-count')).toHaveText('5');

  // A component page names no domain in the filter, so no chip stands there.
  await page.goto('/#/component/transfer-service?dataset=demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transfer service');
  await expect(page.getByText('In Payments')).toHaveCount(0);
});

test('the filters fold away, and stay open while one is set', async ({ page }) => {
  const filters = page.getByRole('group', { name: 'Filters' });
  const toggle = page.getByRole('button', { name: /^Filters/ });
  await page.goto('/#/flows?dataset=demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flows');
  await expect(filters).toHaveCount(0);
  await toggle.click();
  await expect(filters).toBeVisible();
  await filters.getByLabel('Domain').selectOption('accounting');
  await expect(toggle).toContainText('1');

  await page.goto('/#/data?dataset=demo&protocol=http');
  await expect(filters).toBeVisible();
  await toggle.click();
  await expect(filters).toHaveCount(0);
});
