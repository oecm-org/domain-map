import { expect, test } from './guard.ts';

// The side list of the contracts goes by path too: every operation of every document by its
// place, as trees of paths, procedures and channels. A path lists everything under it, from
// every document that has it, with who serves each operation and how many components use it.

test('lists everything under a path, from every document', async ({ page }) => {
  await page.goto('/#/contracts?dataset=demo');
  const nav = page.getByRole('navigation', { name: 'Documents and operations' });
  await nav.getByRole('button', { name: 'Paths', exact: true }).click();
  await expect(page).toHaveURL(/reference\.nav=paths/);
  await expect(nav.getByRole('tree', { name: 'HTTP paths' })).toBeVisible();
  await expect(nav.getByRole('tree', { name: 'gRPC methods' })).toBeVisible();

  await nav.getByRole('button', { name: 'quotes', exact: true }).click();
  await expect(page).toHaveURL(/reference\.path=http%3A%2Fquotes/);
  const table = page.getByRole('table', { name: 'Operations under /quotes' });
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table).toContainText('Wallet public API');
  await expect(table).toContainText('Exchange quote service API');

  // The branch opened with it, and an operation opens in its document.
  await nav.getByRole('link', { name: /Issue a quote/ }).click();
  await expect(page).toHaveURL(/#\/contract\/fx-api/);
  await expect(page).toHaveURL(/reference\.nav=paths/);

  // Back to the documents, the list is as it was.
  await nav.getByRole('button', { name: 'Documents', exact: true }).click();
  await expect(page).not.toHaveURL(/reference\.nav/);
  await expect(nav.getByRole('link', { name: /Exchange quote service API/ })).toBeVisible();
});
