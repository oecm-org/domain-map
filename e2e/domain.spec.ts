import { expect, test } from './guard.ts';

// A domain's page sums the domain up above its map: a newcomer's anchor for one part of a system.
test('a domain page says what the domain holds and how it connects', async ({ page }) => {
  await page.goto('/#/?dataset=demo&domain=payments');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payments');
  const summary = page.locator('details', { hasText: 'What Payments holds and how it connects' });
  await expect(summary.getByRole('region', { name: 'Components' })).toContainText(
    'Transfer service',
  );
  await expect(summary.getByRole('region', { name: 'Used by' })).toContainText(
    'Customer experience',
  );
  await expect(summary.getByRole('region', { name: 'Flows it takes part in' })).toContainText(
    'Add money from a card',
  );

  await summary
    .getByRole('region', { name: 'Used by' })
    .getByRole('link', { name: 'Customer experience' })
    .click();
  await expect(page).toHaveURL(/domain=customer-experience/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Customer experience');
});

test('the whole architecture keeps the dataset title and no domain summary', async ({ page }) => {
  await page.goto('/#/?dataset=demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Multi-currency wallet (demo)');
  await expect(page.getByText(/holds and how it connects/)).toHaveCount(0);
});
