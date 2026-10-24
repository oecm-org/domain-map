import { expect, test } from './guard.ts';

// A component's coverage says on hover what its description rests on, with the version and the
// commit read, and leads to its row in the inventory. When another version runs somewhere, the
// description may be out of date, and both say so.

test('the coverage of a component shows its versions and leads to the inventory', async ({
  page,
}) => {
  await page.goto('/#/component/wallet-service?dataset=demo');
  const header = page.locator('.view-header');
  const coverage = header.getByRole('link', { name: 'covered', exact: true });
  await expect(coverage).toHaveAttribute('title', /wallet-platform 3\.8\.0 at 7c1e5aa/);
  await expect(coverage).toHaveAttribute('title', /Staging runs 3\.9\.0/);
  await expect(header.getByText('may be out of date')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Where it runs' })).toContainText('3.9.0');

  await coverage.click();
  await expect(page).toHaveURL(/#\/inventory\?.*q=wallet-service/);
  const rows = page.locator('.inventory-table tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('May be out of date: 3.9.0 in Staging runs');

  // The sources link their version and commit to the repository.
  const sources = page.getByRole('region', { name: 'Sources' });
  await expect(sources.getByRole('link', { name: '3.8.0' })).toHaveAttribute(
    'href',
    'https://gitlab.example.com/wallet/wallet-platform/-/tree/3.8.0',
  );
  await expect(sources.getByRole('link', { name: '7c1e5aa' }).first()).toHaveAttribute(
    'href',
    'https://gitlab.example.com/wallet/wallet-platform/-/commit/7c1e5aa',
  );
});
