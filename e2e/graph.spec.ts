import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { parse } from 'yaml';
import { expect, test } from './guard.ts';
import {
  GRAPH_RENDERERS_UNDER_TEST,
  graphRenderersUnderTest,
  type GraphRendererUnderTest,
} from './renderers.ts';
import { openViewMenu } from './views.ts';

const demo = parse(
  readFileSync(join(import.meta.dirname, '..', 'examples', 'demo', 'wallet.dataset.yaml'), 'utf8'),
) as { components: { id: string; name: string }[] };
const names = new Map(demo.components.map((component) => [component.id, component.name]));

/** The renderer that draws a page when the chosen one cannot: the first that can. */
const DEFAULT_OVERVIEW = GRAPH_RENDERERS_UNDER_TEST.find((item) => item.pages.includes('overview'));
const DEFAULT_COMPONENT = GRAPH_RENDERERS_UNDER_TEST.find((item) =>
  item.pages.includes('component'),
);

interface Snapshot {
  renderer: string;
  nodes: { id: string; label: string; x: number; y: number; width: number; height: number }[];
  edges: {
    sourceId: string;
    targetId: string;
    key: string;
    interactionCount: number;
    expanded: boolean;
    toggle?: { x: number; y: number };
  }[];
}

interface TestApi {
  renderer: string;
  nodes(): Snapshot['nodes'];
  edges(): Snapshot['edges'];
  reveal(idOrKey: string): void;
}

/** Reads what the renderer reports through the test API. */
function drawn(page: Page): Promise<Snapshot | undefined> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapTest?: TestApi }).__domainMapTest;
    return api ? { renderer: api.renderer, nodes: api.nodes(), edges: api.edges() } : undefined;
  });
}

/** Asks the renderer to bring a component or an edge into view. */
async function reveal(page: Page, idOrKey: string): Promise<void> {
  await page.evaluate((target) => {
    (window as unknown as { __domainMapTest?: TestApi }).__domainMapTest?.reveal(target);
  }, idOrKey);
}

/** Waits until the given renderer drew the page, so that no journey passes on a fallback. */
async function drawnBy(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-graph-renderer="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await drawn(page))?.renderer).toBe(id);
}

/**
 * Clicks the middle of a drawn component, after bringing it into view; a renderer that draws
 * domains first opens the component's domain to draw it.
 */
async function clickComponent(page: Page, id: string): Promise<void> {
  await expect
    .poll(async () => {
      await reveal(page, id);
      return (await drawn(page))?.nodes.some((node) => node.id === id);
    })
    .toBe(true);
  await reveal(page, id);
  const node = (await drawn(page))?.nodes.find((item) => item.id === id);
  if (!node) throw new Error(`${id} is not drawn`);
  await page.mouse.click(node.x + node.width / 2, node.y + node.height / 2);
}

/**
 * Opens a component from a map page: a click selects it and the inspector opens it, or, in a
 * renderer of links, the click opens it at once.
 */
async function openByClick(page: Page, id: string, name: string): Promise<void> {
  await clickComponent(page, id);
  await expect(page).toHaveURL(new RegExp(`component/${id}|select=component(:|%3A)${id}`));
  if (!page.url().includes(`component/${id}`))
    await page
      .getByRole('complementary', { name: 'Selection' })
      .getByRole('link', { name: `Open ${name} →` })
      .click();
}

/** A page the renderer draws, to start journeys that work on either page. */
function start(renderer: GraphRendererUnderTest): string {
  return renderer.pages.includes('overview')
    ? `/#/?dataset=demo&graph=${renderer.id}`
    : `/#/component/transfer-service?dataset=demo&graph=${renderer.id}`;
}

for (const renderer of graphRenderersUnderTest()) {
  const { id } = renderer;
  const overview = renderer.pages.includes('overview');
  const component = renderer.pages.includes('component');

  test.describe(`@graph journeys [${id}]`, () => {
    if (overview) {
      test('labels every component with its name', async ({ page }) => {
        await page.goto(`/#/?dataset=demo&graph=${id}`);
        await drawnBy(page, id);
        // A renderer that draws domains shows every component once its domains are open.
        if (renderer.grouped) {
          const closed = page.getByRole('button', { name: /^Show the \d+ components of / });
          await expect(closed.first()).toBeVisible();
          // Each row opens through the address, so the next click waits for it to be open.
          for (let left = await closed.count(); left > 0; left -= 1) {
            await closed.first().click();
            await expect(closed).toHaveCount(left - 1);
          }
        }
        await expect.poll(async () => (await drawn(page))?.nodes.length).toBe(names.size);
        for (const node of (await drawn(page))?.nodes ?? []) {
          expect(node.label, node.id).toContain(names.get(node.id));
        }
      });

      test('opens a component when it is clicked', async ({ page }) => {
        await page.goto(`/#/?dataset=demo&graph=${id}`);
        await drawnBy(page, id);
        await openByClick(page, 'ledger-service', 'Ledger service');
        await expect(page.getByRole('heading', { level: 1, name: 'Ledger service' })).toBeVisible();
      });
    } else {
      test('labels every component of a neighborhood with its name', async ({ page }) => {
        await page.goto(`/#/component/transfer-service?dataset=demo&graph=${id}`);
        await drawnBy(page, id);
        await expect.poll(async () => (await drawn(page))?.nodes.length ?? 0).toBeGreaterThan(3);
        for (const node of (await drawn(page))?.nodes ?? []) {
          expect(node.label, node.id).toContain(names.get(node.id));
        }
      });

      test('opens a neighbor when it is clicked', async ({ page }) => {
        await page.goto(`/#/component/transfer-service?dataset=demo&graph=${id}`);
        await drawnBy(page, id);
        await openByClick(page, 'risk-service', 'Risk service');
        await expect(page.getByRole('heading', { level: 1, name: 'Risk service' })).toBeVisible();
        await drawnBy(page, id);
      });

      test('leaves the overview to the default chart and says so', async ({ page }) => {
        await page.goto(`/#/?dataset=demo&graph=${id}`);
        if (DEFAULT_OVERVIEW) await drawnBy(page, DEFAULT_OVERVIEW.id);
        await expect(page.getByRole('status').filter({ hasText: 'instead' })).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`graph=${id}`));
      });
    }

    if (!component) {
      test('leaves a component page to the default chart and says so', async ({ page }) => {
        await page.goto(`/#/component/transfer-service?dataset=demo&graph=${id}`);
        if (DEFAULT_COMPONENT) await drawnBy(page, DEFAULT_COMPONENT.id);
        await expect(page.getByRole('status').filter({ hasText: 'instead' })).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`graph=${id}`));
      });
    }
  });

  test.describe(`@graph journeys [${id}] on component pages`, () => {
    test.skip(!component, 'the renderer does not draw component pages');

    test('collapses and expands interactions without losing them', async ({ page }) => {
      await page.goto(`/#/component/web-wallet?dataset=demo&graph=${id}`);
      await drawnBy(page, id);
      const edge = async () =>
        (await drawn(page))?.edges.find(
          (item) => item.sourceId === 'web-wallet' && item.targetId === 'api-gateway',
        );
      await expect.poll(async () => (await edge())?.interactionCount).toBe(5);
      await reveal(page, (await edge())?.key ?? '');
      await expect.poll(async () => (await edge())?.toggle).toBeDefined();
      const collapsed = await edge();
      if (!collapsed?.toggle) throw new Error('the edge has no toggle');
      expect(collapsed.expanded).toBe(false);
      await page.mouse.click(collapsed.toggle.x, collapsed.toggle.y);
      await expect.poll(async () => (await edge())?.expanded).toBe(true);
      await reveal(page, collapsed.key);
      const expanded = await edge();
      if (!expanded?.toggle) throw new Error('the expanded edge has no toggle');
      await page.mouse.click(expanded.toggle.x, expanded.toggle.y);
      await expect.poll(async () => (await edge())?.expanded).toBe(false);
      expect((await edge())?.interactionCount).toBe(5);
    });

    test('shows what is upstream and downstream of a component', async ({ page }) => {
      await page.goto(`/#/component/transfer-service?dataset=demo&graph=${id}`);
      await drawnBy(page, id);
      await expect
        .poll(async () => (await drawn(page))?.nodes.map((node) => node.id) ?? [])
        .toEqual(
          expect.arrayContaining([
            'api-gateway',
            'transfer-service',
            'risk-service',
            'ledger-postings',
          ]),
        );
    });

    test('leaves components outside the neighborhood out of it', async ({ page }) => {
      await page.goto(`/#/component/transfer-service?dataset=demo&graph=${id}&depth=1`);
      await drawnBy(page, id);
      await expect
        .poll(async () => (await drawn(page))?.nodes.some((node) => node.id === 'risk-service'))
        .toBe(true);
      const ids = (await drawn(page))?.nodes.map((node) => node.id) ?? [];
      expect(ids).not.toContain('reconciliation-job');
      expect(ids).not.toContain('tax-reporting');
    });
  });

  test.describe(`@graph journeys [${id}] around pages`, () => {
    test('keeps the chart style while navigating', async ({ page }) => {
      await page.goto(start(renderer));
      await drawnBy(page, id);
      if (overview) await openByClick(page, 'ledger-service', 'Ledger service');
      else await openByClick(page, 'risk-service', 'Risk service');
      await expect(page).toHaveURL(/#\/component\//);
      // A renderer that does not draw component pages keeps its place in the address.
      if (component) await drawnBy(page, id);
      else await expect(page).toHaveURL(new RegExp(`graph=${id}`));
      await page
        .getByRole('navigation', { name: 'All pages' })
        .getByRole('treeitem', { name: 'Flows', exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`graph=${id}`));
      await page.goBack();
      // Back on the overview, where a renderer that does not draw component pages draws again.
      if (!component) {
        await expect(page).toHaveURL(/#\/component\//);
        await page.goBack();
      }
      await drawnBy(page, id);
    });

    test('switches the chart style and back', async ({ page }) => {
      await page.goto(start(renderer));
      await drawnBy(page, id);
      const menu = await openViewMenu(page, 'graph');
      const others = menu.getByRole('menuitemradio', { checked: false });
      test.skip((await others.count()) === 0, 'only one chart style draws this page');
      await others.first().click();
      await expect.poll(async () => (await drawn(page))?.renderer).not.toBe(id);
      await page.goBack();
      await drawnBy(page, id);
    });

    test('keeps the chart style when the filters are cleared', async ({ page }) => {
      await page.goto(`${start(renderer)}&protocol=http`);
      await drawnBy(page, id);
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(page).not.toHaveURL(/protocol=/);
      await expect(page).toHaveURL(new RegExp(`graph=${id}`));
      await drawnBy(page, id);
    });

    test('a saved view keeps the chart style', async ({ page }) => {
      await page.goto(
        component
          ? `/#/component/ledger-service?dataset=demo&graph=${id}`
          : `/#/?dataset=demo&graph=${id}`,
      );
      await drawnBy(page, id);
      await page.getByRole('button', { name: 'Saved views (0)' }).click();
      await page.getByLabel('Name for this view').fill('Ledger drawn');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.goto('/#/flows?dataset=demo');
      await page.getByRole('link', { name: 'Ledger drawn' }).click();
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: component ? 'Ledger service' : 'Multi-currency wallet (demo)',
        }),
      ).toBeVisible();
      await drawnBy(page, id);
    });
  });
}

test.describe('@graph journeys', () => {
  test('falls back to the default chart style for an unknown one', async ({ page }) => {
    await page.goto('/#/?dataset=demo&graph=no-such-style');
    if (DEFAULT_OVERVIEW) await drawnBy(page, DEFAULT_OVERVIEW.id);
    await expect(page.getByRole('status').filter({ hasText: 'instead' })).toHaveCount(0);
  });
});
