import { expect, test } from './guard.ts';

const HUB = '/#/home?dataset=demo';

test.describe('@navigation journeys', () => {
  test('opens the demo on the home page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Explore the demo' }).click();
    await expect(page).toHaveURL(/#\/home\?dataset=demo/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Multi-currency wallet (demo)',
    );
    for (const name of ['Architecture', 'Flows', 'Data', 'Contracts', 'Deployment'])
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  });

  test('lights up where a component leads when it is pointed at', async ({ page }) => {
    await page.goto(HUB);
    const board = page.locator('.hub-board');
    await board.getByRole('link', { name: 'Transfer service', exact: true }).hover();
    await expect(board.getByRole('link', { name: 'Add money from a card' })).toHaveClass(/is-lit/);
    await expect(board.getByRole('link', { name: 'Batch VM' })).toHaveClass(/is-dim/);
    await expect.poll(() => board.locator('.hub-lines path').count()).toBeGreaterThan(3);
  });

  test('leads from the home page to a component and back', async ({ page }) => {
    await page.goto(HUB);
    await page
      .locator('.hub-board')
      .getByRole('link', { name: 'Transfer service', exact: true })
      .click();
    await expect(page).toHaveURL(/#\/component\/transfer-service/);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
    await expect(crumbs.getByRole('link')).toHaveText(['Home', 'Architecture', 'Payments']);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Transfer service');
    await crumbs.getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL(/#\/home/);
  });

  test('shows the current page in the tree and opens others from it', async ({ page }) => {
    await page.goto('/#/component/transfer-service?dataset=demo');
    const tree = page.getByRole('tree', { name: 'Pages' });
    await expect(tree.getByRole('treeitem', { name: 'Transfer service' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(tree.getByRole('treeitem', { name: 'Payments' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const flows = tree.getByRole('treeitem', { name: 'Flows', exact: true });
    await flows.focus();
    await page.keyboard.press('ArrowRight');
    await tree.getByRole('treeitem', { name: 'Add money from a card' }).click();
    await expect(page).toHaveURL(/#\/flow\/top-up/);
    await expect(tree.getByRole('treeitem', { name: 'Add money from a card' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('folds the tree away and keeps it folded', async ({ page }) => {
    await page.goto('/#/flows?dataset=demo');
    await page.getByRole('button', { name: 'Hide the pages' }).click();
    await expect(page.getByRole('navigation', { name: 'All pages' })).toBeHidden();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'All pages' })).toBeHidden();
    await page.getByRole('button', { name: 'Show the pages' }).click();
    await expect(page.getByRole('navigation', { name: 'All pages' })).toBeVisible();
  });

  test('jumps to any page with Ctrl+K', async ({ page }) => {
    await page.goto('/#/component/transfer-service?dataset=demo');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transfer service');
    await page.keyboard.press('Control+K');
    const palette = page.getByRole('dialog', { name: 'Jump to a page' });
    await expect(palette).toBeVisible();
    // With nothing typed it lists where the current page leads.
    await expect(palette.getByRole('option', { name: /Payment provider/ }).first()).toBeVisible();
    await palette.getByRole('combobox').fill('wallet database');
    await expect(palette.getByRole('option').first()).toContainText('Wallet database');
    await page.keyboard.press('Enter');
    await expect(palette).toBeHidden();
    await expect(page).toHaveURL(/#\/(component\/wallet-db|data\/wallet-store)/);
  });

  test('closes the palette with Escape and gives the focus back', async ({ page }) => {
    await page.goto('/#/flows?dataset=demo');
    const trigger = page.getByRole('button', { name: /Jump to/ });
    await trigger.click();
    const palette = page.getByRole('dialog', { name: 'Jump to a page' });
    await expect(palette.getByRole('combobox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('keeps the address of the architecture overview', async ({ page }) => {
    await page.goto('/#/?dataset=demo');
    await expect(page.getByText(/known interactions/)).toBeVisible();
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
    await expect(crumbs.getByRole('link')).toHaveText(['Home']);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Architecture');
  });
});
