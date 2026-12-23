import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The pages carry labels only. What they mean stands behind an "i" beside them, for whoever asks:
// with the pointer, with the keyboard, or with a tap where there is no pointer to rest.

const hint = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const text = (page: Page, name: string) => page.getByRole('tooltip', { name, exact: true });

test('explains the page while the pointer rests on its hint, and only then', async ({ page }) => {
  await page.goto('/#/contracts?dataset=demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contracts');
  await expect(text(page, 'About this page')).toBeHidden();

  await hint(page, 'About this page').hover();
  await expect(text(page, 'About this page')).toContainText('what each component offers');
  await page.mouse.move(2, 2);
  await expect(text(page, 'About this page')).toBeHidden();
});

test('explains the counts of the map to a keyboard, until Escape', async ({ page }) => {
  await page.goto('/#/?dataset=demo');
  const counts = hint(page, 'What is counted');
  await counts.focus();
  await expect(text(page, 'What is counted')).toBeVisible();
  await expect(counts).toHaveAccessibleDescription(/not a guaranteed complete inventory/);
  await page.keyboard.press('Escape');
  await expect(text(page, 'What is counted')).toBeHidden();
});

test('says what a level of coverage means, whole, inside a table that scrolls', async ({
  page,
}) => {
  await page.goto('/#/inventory?dataset=demo');
  const row = page.locator('tr[data-component-id="ledger-db"]');
  await row.getByText('partially covered').hover();
  const meaning = row.getByRole('tooltip');
  await expect(meaning).toBeVisible();
  await expect(meaning).toHaveText(/^Described from indirect sources/);
  await expectOnScreen(page, meaning);
});

test('says what to select only while nothing is selected', async ({ page }) => {
  await page.goto('/#/?dataset=demo');
  const inspector = page.getByRole('complementary', { name: 'Selection' });
  await expect(inspector).toContainText('Nothing selected');
  await page.goto('/#/?dataset=demo&select=component:wallet-service');
  await expect(inspector.getByRole('link', { name: 'Open Wallet service' })).toBeVisible();
  await expect(inspector).not.toContainText('Nothing selected');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('opens with a tap and closes with another, there or elsewhere', async ({ page }) => {
    await page.goto('/#/flow/top-up?dataset=demo');
    const about = hint(page, 'About this page');
    const explanation = text(page, 'About this page');
    await about.tap();
    await expect(explanation).toContainText('does not show a recorded execution');
    await expectOnScreen(page, explanation);
    await about.tap();
    await expect(explanation).toBeHidden();

    await about.tap();
    await expect(explanation).toBeVisible();
    await page.getByRole('heading', { level: 1 }).tap();
    await expect(explanation).toBeHidden();
  });

  test('keeps the explanation on the screen wherever the hint is', async ({ page }) => {
    for (const address of ['/', '/data', '/contracts', '/deployment', '/inventory']) {
      await page.goto(`/#${address}?dataset=demo`);
      const hints = page.locator('.info-hint');
      await expect(hints.first()).toBeVisible();
      for (const each of await hints.all()) {
        await each.scrollIntoViewIfNeeded();
        await each.tap();
        const open = page.locator('.hovercard-panel:not([hidden])');
        await expect(open).toHaveCount(1);
        await expectOnScreen(page, open);
        await each.tap();
        await expect(open).toHaveCount(0);
      }
    }
  });
});

async function expectOnScreen(page: Page, element: ReturnType<Page['locator']>): Promise<void> {
  const box = await element.boundingBox();
  const size = page.viewportSize();
  if (!box || !size) throw new Error('nothing to measure');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(size.height);
}
