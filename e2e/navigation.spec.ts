import { expect, test } from './guard.ts';

const HOME = '/#/home?dataset=demo';

test.describe('@navigation journeys', () => {
  test('opens the demo on the home page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Multi-currency wallet' }).click();
    await expect(page).toHaveURL(/#\/home\?dataset=demo/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Multi-currency wallet (demo)',
    );
    // The home page is the map of the system, with the sections in the tree beside it, each
    // with how many it holds.
    await expect(page.locator('[data-graph-renderer]')).toBeVisible();
    const tree = page.getByRole('navigation', { name: 'All pages' });
    for (const name of ['Architecture', 'Flows', 'Data', 'Contracts', 'Deployment'])
      await expect(tree.getByRole('treeitem', { name: new RegExp(`^${name}`) })).toBeVisible();
    await expect(tree.getByRole('treeitem', { name: /^Flows/ }).locator('.nav-count')).toHaveText(
      '5',
    );
  });

  test('offers the demos from the simplest and opens each one', async ({ page }) => {
    await page.goto('/');
    const demos = page.getByRole('region', { name: 'Or explore a demo' });
    await expect(demos.getByRole('button')).toHaveText([
      'Town library',
      'Online grocery',
      'Multi-currency wallet',
      'Online marketplace',
    ]);
    await demos.getByRole('button', { name: 'Town library' }).click();
    await expect(page).toHaveURL(/dataset=library/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Town library (demo)');
    await expect(page.getByText(/3 components, 5 known interactions/)).toBeVisible();
  });

  test('opens another demo when the address names it', async ({ page }) => {
    await page.goto('/#/home?dataset=library');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Town library (demo)');
    await page.goto('/#/home?dataset=grocery');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Online grocery (demo)');
    await expect(page.getByText(/13 components, 17 known interactions/)).toBeVisible();
  });

  test('selects a domain on the home map, then focuses on it', async ({ page }) => {
    await page.goto(HOME);
    const inspector = page.getByRole('complementary', { name: 'Selection' });
    await expect(inspector).toContainText('The whole system');
    await page
      .locator('[data-graph-renderer="map"]')
      .getByRole('button', { name: 'Payments', exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/select=domain%3Apayments/);
    await expect(inspector).toContainText('Selected · Domain');
    await inspector.getByRole('link', { name: 'Focus on Payments →' }).click();
    await expect(page).toHaveURL(/domain=payments/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payments');
  });

  test('leads from the home page to a component and back to the selection', async ({ page }) => {
    await page.goto(`${HOME}&select=component:transfer-service`);
    const inspector = page.getByRole('complementary', { name: 'Selection' });
    await inspector.getByRole('link', { name: 'Open Transfer service →' }).click();
    await expect(page).toHaveURL(/#\/component\/transfer-service/);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
    await expect(crumbs.getByRole('link')).toHaveText([
      'Home',
      'Architecture',
      'Payments',
      'Money movement',
    ]);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Transfer service');
    await crumbs.getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL(/#\/home/);
    // Back finds the map with the component still selected.
    await page.goBack();
    await page.goBack();
    await expect(page).toHaveURL(/select=component(:|%3A)transfer-service/);
    await expect(inspector).toContainText('Transfer service');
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
    const flows = tree.getByRole('treeitem', { name: /^Flows \d+$/ });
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
    const palette = page.getByRole('dialog', { name: 'Search or jump to' });
    await expect(palette).toBeVisible();
    // With nothing typed it lists where the current page leads.
    await expect(palette.getByRole('option', { name: /Payment provider/ }).first()).toBeVisible();
    await palette.getByRole('combobox').fill('wallet database');
    await expect(palette.getByRole('option').first()).toContainText('Wallet database');
    await page.keyboard.press('Enter');
    await expect(palette).toBeHidden();
    await expect(page).toHaveURL(/#\/(component\/wallet-db|data\/wallet-store)/);
  });

  test('finds an API operation by its name or its path, with where it belongs', async ({
    page,
  }) => {
    await page.goto('/#/home?dataset=demo');
    await page.getByRole('button', { name: /Search or jump to/ }).click();
    const palette = page.getByRole('dialog', { name: 'Search or jump to' });
    await palette.getByRole('combobox').fill('createCharge');
    const first = palette.getByRole('option').first();
    await expect(first).toContainText('POST /charges');
    await expect(first).toContainText('Operation in Payment provider API');
    await palette.getByRole('combobox').fill('post charges');
    await expect(palette.getByRole('option').first()).toContainText('POST /charges');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { level: 1, name: 'POST /charges (createCharge)' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^Back to / })).toBeVisible();
  });

  test('selects a neighbor on a component page, and shows where a pair meets in flows', async ({
    page,
  }) => {
    await page.goto(
      '/#/component/transfer-service?dataset=demo&select=pair:transfer-service:payment-provider',
    );
    const inspector = page.getByRole('complementary', { name: 'Selection' });
    await expect(inspector).toContainText('Selected · Interactions');
    await expect(inspector.getByRole('region', { name: 'About Transfer service' })).toContainText(
      'Flows it takes part in',
    );
    await inspector.getByRole('link', { name: 'Open what passes between them →' }).click();
    await expect(page).toHaveURL(/#\/pair\/transfer-service\/payment-provider/);
    const where = page.getByRole('region', { name: 'Where this happens' });
    await expect(where).toContainText('Charge card · phase Payment initiation');
    await where.getByRole('link', { name: 'Add money from a card' }).click();
    await expect(page).toHaveURL(/#\/flow\/top-up\/step\/charge-card/);
  });

  test('says which domain a component found by search is in', async ({ page }) => {
    await page.goto('/#/home?dataset=demo');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Control+K');
    const palette = page.getByRole('dialog', { name: 'Search or jump to' });
    await palette.getByRole('combobox').fill('transfer service');
    await expect(palette.getByRole('option').first()).toContainText('in Payments');
  });

  test('closes the palette with Escape and gives the focus back', async ({ page }) => {
    await page.goto('/#/flows?dataset=demo');
    const trigger = page.getByRole('button', { name: /Search or jump to/ });
    await trigger.click();
    const palette = page.getByRole('dialog', { name: 'Search or jump to' });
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
