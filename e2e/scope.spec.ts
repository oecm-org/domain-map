import { expect, test } from './guard.ts';

// The scope in view and its perspectives stand beside the breadcrumbs; the filters fold away.
test('a component page keeps its domain as the scope of the perspectives', async ({ page }) => {
  await page.goto('/#/component/transfer-service?dataset=demo');
  const perspectives = page.getByRole('navigation', { name: 'Perspective' });
  await expect(page.getByText('In Payments')).toBeVisible();
  await expect(perspectives.getByRole('link', { name: 'Map' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(perspectives.getByRole('link', { name: /^Flows/ })).toContainText('3');

  await perspectives.getByRole('link', { name: /^Flows/ }).click();
  await expect(page).toHaveURL(/#\/flows\?.*domain=payments/);
  await expect(page.getByRole('status')).toContainText('Filtered: 3 of 5 flows');
  await expect(perspectives.getByRole('link', { name: /^Flows/ })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await page.getByRole('link', { name: 'The whole system instead of Payments' }).click();
  await expect(page).not.toHaveURL(/domain=/);
  await expect(perspectives.getByRole('link', { name: /^Flows/ })).toContainText('5');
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
