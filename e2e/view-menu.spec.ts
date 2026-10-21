import { expect, test } from './guard.ts';
import { drawing, openViewMenu, viewEntry } from './views.ts';

// The views kept for trying them on real data are switched from a menu that opens with a right
// click on the drawing; the page itself shows no switch (ADR 0004).
const FLOW = '/#/flow/top-up?dataset=demo';

test.describe('the view menu', () => {
  test('shows no switch and no note on the default view', async ({ page }) => {
    await page.goto(FLOW);
    await expect(drawing(page, 'flows')).toBeVisible();
    await expect(page.getByRole('navigation', { name: /show/i })).toHaveCount(0);
    await expect(page.getByText(/Trial view/)).toHaveCount(0);
  });

  test('switches the view from a right click and back to the default', async ({ page }) => {
    await page.goto(FLOW);
    const menu = await openViewMenu(page, 'flows');
    await expect(menu).toHaveAccessibleName('Show flow as');
    await expect(viewEntry(menu, 'Route')).toHaveAttribute('aria-checked', 'true');
    await expect(viewEntry(menu, 'Route')).toBeFocused();
    await viewEntry(menu, 'Sequence').click();
    await expect(page).toHaveURL(/flows=sequence/);
    await expect(menu).toHaveCount(0);
    await expect(page.getByText(/Trial view: Sequence\./)).toBeVisible();

    const again = await openViewMenu(page, 'flows');
    await expect(viewEntry(again, 'Sequence')).toHaveAttribute('aria-checked', 'true');
    await viewEntry(again, 'Route').click();
    await expect(page).not.toHaveURL(/flows=/);
    await expect(page.getByText(/Trial view/)).toHaveCount(0);
  });

  test('leads back to the default view from a drawing made of links', async ({ page }) => {
    await page.goto(`${FLOW}&flows=list`);
    await expect(page.getByText('Trial view: List.')).toBeVisible();
    await page.getByRole('link', { name: /^Back to / }).click();
    await expect(page).not.toHaveURL(/flows=/);
    await expect(page.getByText(/Trial view/)).toHaveCount(0);
  });

  test('moves through the views with the keyboard and closes with Escape', async ({ page }) => {
    await page.goto(FLOW);
    const menu = await openViewMenu(page, 'flows');
    await page.keyboard.press('ArrowDown');
    await expect(viewEntry(menu, 'Swimlane')).toBeFocused();
    // End reaches the last entry, the route's own choice below the views.
    await page.keyboard.press('End');
    await expect(menu.getByRole('menuitemradio').last()).toBeFocused();
    await expect(menu.getByRole('menuitemradio').last()).toHaveText(/With only its components/);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page).not.toHaveURL(/flows=/);
  });

  test('closes when the reader clicks elsewhere', async ({ page }) => {
    await page.goto(FLOW);
    const menu = await openViewMenu(page, 'flows');
    await page.getByRole('heading', { level: 1 }).click();
    await expect(menu).toHaveCount(0);
  });

  test("leaves the browser's own menu on links and with Shift", async ({ page }) => {
    await page.goto(`${FLOW}&flows=list`);
    const link = drawing(page, 'flows').getByRole('link').first();
    await link.click({ button: 'right' });
    await expect(page.getByRole('menu')).toHaveCount(0);
    const box = await drawing(page, 'flows').boundingBox();
    if (!box) throw new Error('the drawing has no box');
    await page.keyboard.down('Shift');
    await page.mouse.click(box.x + box.width - 4, box.y + 4, { button: 'right' });
    await page.keyboard.up('Shift');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('offers the map its own arrangement below the views, kept in the address', async ({
    page,
  }) => {
    await page.goto('/#/?dataset=demo');
    const menu = await openViewMenu(page, 'graph');
    const arrangements = menu.getByRole('group', { name: 'Arrange each domain' });
    await expect(arrangements.getByRole('menuitemradio', { name: /^Mixed/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await arrangements.getByRole('menuitemradio', { name: 'In a grid' }).click();
    await expect(page).toHaveURL(/map\.layout=grid/);
    await expect(page.getByText('Arrange each domain: In a grid (trial).')).toBeVisible();
    await page.getByRole('link', { name: 'Back to Mixed' }).click();
    await expect(page).not.toHaveURL(/map\.layout/);
    await expect(page.getByText(/\(trial\)/)).toHaveCount(0);
  });

  test('offers the views on every kind of page', async ({ page }) => {
    for (const [address, param] of [
      ['/#/?dataset=demo', 'graph'],
      ['/#/component/wallet-service?dataset=demo', 'graph'],
      ['/#/data?dataset=demo', 'data'],
      ['/#/contracts?dataset=demo', 'contracts'],
      ['/#/deployment?dataset=demo', 'deployment'],
    ] as const) {
      await page.goto(address);
      const menu = await openViewMenu(page, param);
      expect(await menu.getByRole('menuitemradio').count(), address).toBeGreaterThan(1);
      await page.keyboard.press('Escape');
    }
  });
});
