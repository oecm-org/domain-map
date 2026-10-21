import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// Domains can be hidden from every page: from the list behind the Domains button on the map, or
// from a domain's right-click menu, which also shows only a domain and its neighbours. A chip
// beside the perspectives says how many are hidden and shows them all again.

const card = (page: Page, id: string) => page.locator(`.map-card[data-component-id="${id}"]`);
const chip = (page: Page) => page.locator('.nav-scope-chip').filter({ hasText: 'hidden' });

/** Right-clicks a domain once the camera has stopped moving, so that the click lands on it. */
async function rightClickDomain(page: Page, id: string) {
  const region = page.locator(`.react-flow__node[data-id="region:${id}"]`);
  let last = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await region.boundingBox());
        const still = now === last && now !== 'null';
        last = now;
        return still;
      },
      { intervals: [150] },
    )
    .toBe(true);
  await region.click({ button: 'right' });
}

test('hides a domain from the list on every page, until all are shown again', async ({ page }) => {
  await page.goto('/#/?dataset=demo');
  await expect(card(page, 'transfer-service')).toBeAttached();
  const picker = page.locator('.map-domains');
  await expect(picker.locator('summary')).toHaveText('Domains 4/4');
  await picker.locator('summary').click();
  await picker.getByRole('checkbox', { name: /^Payments/ }).click();
  await expect(page).toHaveURL(/hide=payments/);
  await expect(picker.getByRole('checkbox', { name: /^Payments/ })).not.toBeChecked();
  await expect(picker.locator('summary')).toHaveText('Domains 3/4');
  await expect(card(page, 'transfer-service')).toHaveCount(0);
  await expect(card(page, 'api-gateway')).toBeAttached();
  await expect(chip(page)).toHaveText('1 domain hidden · Show all');

  // The flows follow, and the chip goes with them.
  await page
    .getByRole('navigation', { name: 'Perspective' })
    .getByRole('link', { name: /^Flows/ })
    .click();
  await expect(page).toHaveURL(/#\/flows\?.*hide=payments/);
  await chip(page).getByRole('link', { name: 'Show all' }).click();
  await expect(page).not.toHaveURL(/hide=/);
  await expect(chip(page)).toHaveCount(0);
});

test('offers a domain’s own actions on its right-click menu', async ({ page }) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  // The level buttons move the camera once the map is drawn.
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Level of detail' })
    .getByRole('button', { name: 'Domains', exact: true })
    .click();
  await rightClickDomain(page, 'accounting');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('group', { name: 'Accounting' })).toBeVisible();
  await expect(menu.getByRole('menuitem').first()).toBeFocused();

  // Only Accounting and the domains it talks with stay; the selection in Payments stays if
  // Payments is one of them, and goes otherwise.
  await menu.getByRole('menuitem', { name: 'Show only Accounting and its neighbours' }).click();
  await expect(page).toHaveURL(/hide=/);
  await expect(page).not.toHaveURL(/hide=[^&]*accounting/);
  await expect(page.locator('.react-flow__node[data-id="region:accounting"]')).toBeAttached();

  // Hiding the domain of the selection clears it.
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await rightClickDomain(page, 'payments');
  await page.getByRole('menuitem', { name: 'Hide Payments' }).click();
  await expect(page).toHaveURL(/hide=payments/);
  await expect(page).not.toHaveURL(/select=/);

  // Focus opens the domain's own page.
  await rightClickDomain(page, 'accounting');
  await page.getByRole('menuitem', { name: 'Focus on Accounting' }).click();
  await expect(page).toHaveURL(/domain=accounting/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accounting');
});
