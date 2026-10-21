import { expect, test } from './guard.ts';

// The inventory lists every component with what the dataset knows about it. The filters of the
// top bar narrow it and take it to the map; a search and the lifecycle and contract filters work
// on the page only; a column's header sorts by it.

test('lists every component, narrowed by the filters and sorted by a column', async ({ page }) => {
  await page.goto('/#/inventory?dataset=demo');
  const rows = page.locator('.inventory-table tbody tr');
  await expect(rows).toHaveCount(18);
  await expect(page.getByRole('status')).toHaveText(/^18 components\./);

  // A filter of the top bar narrows it, and the map shows the same.
  await page.getByRole('group', { name: 'Filters' }).getByLabel('Domain').selectOption('payments');
  await expect(rows).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Show them on the map' })).toHaveAttribute(
    'href',
    /^#\/\?.*domain=payments/,
  );

  // The page's own filters work here.
  await page
    .getByRole('group', { name: 'Narrow the inventory' })
    .getByLabel('Contracts')
    .selectOption('missing');
  await expect(page).toHaveURL(/contract=missing/);
  const missing = await rows.count();
  expect(missing).toBeGreaterThan(0);
  expect(missing).toBeLessThan(5);
  for (const row of await rows.all()) await expect(row).toContainText('without a contract');
  await page
    .getByRole('group', { name: 'Narrow the inventory' })
    .getByLabel('Contracts')
    .selectOption('');

  // The search finds by name, ID, alias and technology.
  await page.getByRole('searchbox', { name: 'Search' }).fill('transfer');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-component-id', 'transfer-service');
  await page.getByRole('searchbox', { name: 'Search' }).fill('');

  // A header sorts by its column, and again the other way.
  const header = page.getByRole('columnheader', { name: /^Component/ });
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  const names = await rows.locator('td:first-child a').allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  const reversed = await rows.locator('td:first-child a').allTextContents();
  expect(reversed).toEqual([...names].reverse());
});

test('is reached from the tree of pages', async ({ page }) => {
  await page.goto('/#/home?dataset=demo');
  await page
    .getByRole('navigation', { name: 'All pages' })
    .getByRole('link', { name: 'Inventory' })
    .click();
  await expect(page).toHaveURL(/#\/inventory/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventory');
});
