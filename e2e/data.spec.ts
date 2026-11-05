import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';
import { DATA_RENDERERS_UNDER_TEST, dataRenderersUnderTest, type DataPage } from './renderers.ts';
import { switchView } from './views.ts';

interface Item {
  type: 'store' | 'entity' | 'component';
  id: string;
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DataTestApi {
  renderer: string;
  items(): Item[];
  reveal(item: string): void;
}

const DEFAULT = DATA_RENDERERS_UNDER_TEST[0]?.id ?? 'list';

/** The addresses of the pages the journeys use. */
const PAGES: Record<DataPage, string> = {
  home: '/data',
  store: '/data/wallet-store',
  entity: '/data/wallet-store/transfers-table',
  component: '/data',
};

function drawn(page: Page): Promise<{ renderer: string; items: Item[] } | undefined> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapDataTest?: DataTestApi }).__domainMapDataTest;
    return api ? { renderer: api.renderer, items: api.items() } : undefined;
  });
}

/** Waits until the given renderer drew the page, so that no journey passes on a fallback. */
async function drawnBy(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-data-renderer="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await drawn(page))?.renderer).toBe(id);
}

/** Clicks the middle of a drawn item, after bringing it into view. */
async function clickItem(page: Page, item: string): Promise<void> {
  const [type, id] = item.split(':');
  const find = async () =>
    (await drawn(page))?.items.find((entry) => entry.type === type && entry.id === id);
  await expect.poll(async () => (await find()) !== undefined).toBe(true);
  await page.evaluate((target) => {
    (window as unknown as { __domainMapDataTest?: DataTestApi }).__domainMapDataTest?.reveal(
      target,
    );
  }, item);
  // Bringing an item into view may animate; click where it stands once it stopped.
  let box = await find();
  await expect
    .poll(async () => {
      const before = box;
      box = await find();
      return before !== undefined && box !== undefined && before.x === box.x && before.y === box.y;
    })
    .toBe(true);
  if (!box) throw new Error(`${item} is not drawn`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

function heading(page: Page, name: string) {
  return page.getByRole('heading', { level: 1, name, exact: true });
}

for (const renderer of dataRenderersUnderTest()) {
  const { id } = renderer;
  const address = (path: string, extra = '') => `/#${path}?dataset=demo&data=${id}${extra}`;
  const draws = (page: DataPage) => renderer.pages.includes(page);

  test.describe(`@data journeys [${id}]`, () => {
    if (draws('home')) {
      test('shows every data store', async ({ page }) => {
        await page.goto(address(PAGES.home));
        await drawnBy(page, id);
        await expect
          .poll(async () =>
            (await drawn(page))?.items
              .filter((item) => item.type === 'store')
              .map((item) => item.id)
              .sort(),
          )
          .toEqual(['ledger-store', 'wallet-store']);
      });

      test('shows only the stores the filters leave', async ({ page }) => {
        await page.goto(address(PAGES.home, '&domain=accounting'));
        await drawnBy(page, id);
        await expect(page.getByText('Filtered: 1 of 2 data stores')).toBeVisible();
        await expect
          .poll(async () =>
            (await drawn(page))?.items
              .filter((item) => item.type === 'store')
              .map((item) => item.id),
          )
          .toEqual(['ledger-store']);
      });
    } else {
      test('leaves the data home to the default view and says so', async ({ page }) => {
        await page.goto(address(PAGES.home));
        await drawnBy(page, DEFAULT);
        await expect(page.getByRole('status')).toContainText('Showing');
      });
    }

    test('opens a table when it is clicked', async ({ page }) => {
      // From a store page, one of its tables; from a table, a table it points to.
      const fromStore = draws('store');
      await page.goto(address(fromStore ? PAGES.store : PAGES.entity));
      await drawnBy(page, id);
      await clickItem(page, fromStore ? 'entity:transfers-table' : 'entity:wallets-table');
      await expect(
        heading(page, fromStore ? 'payments.transfers' : 'wallet.wallets'),
      ).toBeVisible();
      expect(page.url()).toContain(
        fromStore ? '/data/wallet-store/transfers-table' : '/data/wallet-store/wallets-table',
      );
      await drawnBy(page, id);
    });

    test('shows the fields of a table and who reads and writes it', async ({ page }) => {
      await page.goto(address(PAGES.entity));
      await drawnBy(page, id);
      await expect(heading(page, 'payments.transfers')).toBeVisible();
      await expect(page.locator('#main')).toContainText('idempotency_key');
      await expect(page.locator('#main')).toContainText('Store transfer records');
      // Each component says which project it is built from.
      await expect(page.locator('#main')).toContainText('wallet-platform');
      if (id !== 'list') {
        // The details beside a drawing also say how many projects a list spans.
        const writers = page.getByRole('region', { name: 'Written by' });
        await expect(writers.getByRole('heading')).toHaveText('Written by (1 in 1 project)');
        await expect(writers.locator('.data-project-chip')).toHaveText('wallet-platform');
      }
    });

    if (draws('component')) {
      test('shows what a component reads and writes', async ({ page }) => {
        await page.goto(address(PAGES.component, '&component=transfer-service'));
        await drawnBy(page, id);
        await expect(heading(page, 'Transfer service')).toBeVisible();
        await expect(page.locator('#main')).toContainText('payments.transfers');
      });
    }

    test('keeps the table when switching the view and back', async ({ page }) => {
      await page.goto(address(PAGES.entity));
      await drawnBy(page, id);
      if (id !== 'list') {
        await switchView(page, 'data', 'List');
        await drawnBy(page, 'list');
        await expect(heading(page, 'payments.transfers')).toBeVisible();
        await page.goBack();
      }
      await drawnBy(page, id);
      await expect(heading(page, 'payments.transfers')).toBeVisible();
    });

    test('keeps the data view while moving between pages', async ({ page }) => {
      await page.goto(address(PAGES.entity));
      await drawnBy(page, id);
      await page.getByRole('navigation', { name: 'Breadcrumbs' }).getByRole('link').last().click();
      await expect(heading(page, 'Wallet database')).toBeVisible();
      await drawnBy(page, draws('store') ? id : DEFAULT);
      if (id !== DEFAULT) expect(page.url()).toContain(`data=${id}`);
    });
  });
}

test.describe('@data journeys', () => {
  test('falls back to the default data view for an unknown one', async ({ page }) => {
    await page.goto('/#/data?dataset=demo&data=nonsense');
    await drawnBy(page, DEFAULT);
  });
});
