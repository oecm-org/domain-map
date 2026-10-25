import { expect, test } from './guard.ts';

// A component's coverage chip leads to its row in the inventory; resting on it opens what its
// description rests on, a fact a line: the source with its version and commit, when it was read,
// and the versions that run.

test('the coverage of a component shows its versions and leads to the inventory', async ({
  page,
}) => {
  await page.goto('/#/component/wallet-service?dataset=demo');
  const header = page.locator('.view-header');
  const coverage = header.getByRole('link', { name: 'covered', exact: true });
  const card = page.getByRole('tooltip', { name: 'How well Wallet service is known' });
  // Once the page stands still: a pointer that something moves away closes the card again.
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await expect(async () => {
    await coverage.hover();
    await expect(card).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(card).toContainText('wallet-platform');
  await expect(card).toContainText('Version3.8.0');
  await expect(card).toContainText('Commit7c1e5aa');
  await expect(card).toContainText('Staging 3.9.0');
  // Its version and commit link to the repository, so it stays open under the pointer.
  await expect(card.getByRole('link', { name: '3.8.0' })).toHaveAttribute(
    'href',
    'https://gitlab.example.com/wallet/wallet-platform/-/tree/3.8.0',
  );
  await card.hover();
  await expect(card).toBeVisible();
  await expect(header.getByText('may be out of date')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Where it runs' })).toContainText('3.9.0');

  await coverage.click();
  await expect(page).toHaveURL(/#\/inventory\?.*q=wallet-service/);
  const rows = page.locator('.inventory-table tbody tr');
  await expect(rows).toHaveCount(1);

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
