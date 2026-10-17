import { expect, test } from './guard.ts';

// The sections are listed once: in the tree of pages where it is shown, and in the top bar on
// the home page and when the tree is hidden.
test('lists the sections in one menu at a time', async ({ page }) => {
  const top = page.getByRole('navigation', { name: 'Views' });
  const tree = page.getByRole('navigation', { name: 'All pages' });
  await page.goto('/#/home?dataset=demo');
  await expect(top).toBeVisible();
  await expect(top.getByRole('link', { name: 'Glossary' })).toBeVisible();

  await top.getByRole('link', { name: 'Flows' }).click();
  await expect(tree).toBeVisible();
  await expect(top).toHaveCount(0);

  await page.getByRole('button', { name: 'Hide the pages' }).click();
  await expect(tree).toHaveCount(0);
  await expect(top.getByRole('link', { name: 'Flows' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Show the pages' }).click();
  await expect(top).toHaveCount(0);
});
