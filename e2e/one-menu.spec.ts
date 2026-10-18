import { expect, test } from './guard.ts';

// The sections are listed once: in the tree of pages beside every page, the home page too, and
// in the top bar only when the tree is hidden.
test('lists the sections in one menu at a time', async ({ page }) => {
  const top = page.getByRole('navigation', { name: 'Views' });
  const tree = page.getByRole('navigation', { name: 'All pages' });
  await page.goto('/#/home?dataset=demo');
  await expect(tree).toBeVisible();
  await expect(tree.getByRole('link', { name: 'Glossary' })).toBeVisible();
  await expect(top).toHaveCount(0);

  await tree.getByRole('treeitem', { name: 'Flows', exact: true }).click();
  await expect(page).toHaveURL(/#\/flows/);
  await expect(top).toHaveCount(0);

  await page.getByRole('button', { name: 'Hide the pages' }).click();
  await expect(tree).toHaveCount(0);
  await expect(top.getByRole('link', { name: 'Flows' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Show the pages' }).click();
  await expect(top).toHaveCount(0);
});
