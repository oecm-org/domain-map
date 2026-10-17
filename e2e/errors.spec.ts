import { expect, test } from './guard.ts';

// A part of the viewer that cannot be loaded, as after a new version was published while the
// tab was open, must not leave the window blank.
test('says so when a page cannot be loaded, and keeps the frame', async ({ page }) => {
  await page.goto('/#/flows?dataset=demo');
  await expect(page.getByRole('heading', { level: 1, name: 'Flows' })).toBeVisible();
  // The files of the data page are gone, as they are after a new build replaced them.
  await page.route(/\/assets\/DataView-[^/]+\.js$/, (route) => route.abort('failed'));
  const reloaded = page.waitForEvent('load');
  await page
    .getByRole('navigation', { name: 'All pages' })
    .getByRole('treeitem', { name: 'Data', exact: true })
    .click();
  // The page reloads once to get the new version; the part is still missing here.
  await reloaded;
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('This page could not be shown');
  await expect(alert).toContainText('A newer version of the viewer was published');
  await expect(page.getByRole('link', { name: 'DomainMap' })).toBeVisible();

  // Once the part can be loaded again, going to the page shows it.
  await page.unroute(/\/assets\/DataView-[^/]+\.js$/);
  await alert.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Data' })).toBeVisible();
});
