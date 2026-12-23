import { expect, test } from './guard.ts';

// A system is a frame around its components on the map. Its name selects it, the inspector
// previews it, and its page lists its components and how it talks with the rest.

test('a system is a frame on the map that selects it and opens its page', async ({ page }) => {
  await page.goto('/#/?dataset=demo');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await page.getByRole('button', { name: 'Components', exact: true }).click();
  const frame = page.locator('.map-system[data-system-id="ledger"]');
  await expect(frame).toBeVisible();

  await frame.getByRole('button', { name: 'Ledger' }).click();
  await expect(page).toHaveURL(/select=system%3Aledger/);
  // Its frame stands out, and it draws no lines of its own.
  await expect(frame).toHaveClass(/map-system-selected/);
  await expect(page.locator('.map-arc.map-is-lit')).toHaveCount(0);
  const inspector = page.getByRole('complementary', { name: 'Selection' });
  await expect(inspector).toContainText('Selected · System');
  await expect(inspector.getByRole('link', { name: 'Ledger service' })).toBeVisible();

  await inspector.getByRole('link', { name: 'Open Ledger', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ledger' })).toBeVisible();
  // Its page draws its neighbourhood, its components in its frame, as a component's page does.
  const neighborhood = page.getByRole('region', { name: 'Neighborhood' });
  await expect(neighborhood.locator('.map-system[data-system-id="ledger"]')).toBeVisible();
  await expect(
    neighborhood.locator('.map-card[data-component-id="ledger-postings"]'),
  ).toBeAttached();
  await expect(page.getByRole('complementary', { name: 'Selection' })).toContainText('This system');
  const parts = page.getByRole('region', { name: 'Components', exact: true });
  for (const name of ['Ledger service', 'Reconciliation job', 'Ledger database'])
    await expect(parts.getByRole('link', { name, exact: true })).toBeVisible();
  // How it talks with the rest names the part each interaction belongs to.
  await expect(page.getByRole('region', { name: 'Depends on' })).toContainText(
    'from Reconciliation job',
  );
});

test('a system page draws the lines of one component at a time', async ({ page }) => {
  await page.goto('/#/system/money-movement?dataset=demo');
  const neighborhood = page.getByRole('region', { name: 'Neighborhood' });
  const wallet = neighborhood.locator('.map-card[data-component-id="wallet-service"]');
  await expect(wallet).toBeVisible();
  // With nothing selected it draws no lines: those of all its components would cover it.
  await expect(neighborhood.locator('.map-arc')).toHaveCount(0);
  await expect(neighborhood).toContainText('The lines are drawn for one component at a time');

  await wallet.locator('.map-card-button').click();
  await expect(page).toHaveURL(/select=component%3Awallet-service/);
  const lines = neighborhood.locator('.map-edge[data-source-id]');
  await expect(lines.first()).toBeAttached();
  for (const line of await lines.all()) {
    const ends = [
      await line.getAttribute('data-source-id'),
      await line.getAttribute('data-target-id'),
    ];
    expect(ends).toContain('wallet-service');
  }
});

test('the tree of pages and search know a system', async ({ page }) => {
  await page.goto('/#/component/transfer-service?dataset=demo');
  const tree = page.getByRole('tree', { name: 'Pages' });
  await expect(tree.getByRole('treeitem', { name: /^Money movement/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Breadcrumbs' })).toContainText(
    'Money movement',
  );

  await page.getByRole('button', { name: /Search or jump to/ }).click();
  await page
    .getByRole('dialog', { name: 'Search or jump to' })
    .getByRole('combobox')
    .fill('ledger');
  await page.getByRole('option', { name: /^Ledger System/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ledger' })).toBeVisible();
});
