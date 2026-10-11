import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { parse } from 'yaml';
import { expect, test } from './guard.ts';

// The renderer under test is the build's default, or the one named by DOMAINMAP_GRAPH.
const graph = process.env['DOMAINMAP_GRAPH'] ? `&graph=${process.env['DOMAINMAP_GRAPH']}` : '';
const demo = parse(
  readFileSync(join(import.meta.dirname, '..', 'examples', 'demo', 'wallet.dataset.yaml'), 'utf8'),
) as { components: { id: string; name: string }[] };
const names = new Map(demo.components.map((component) => [component.id, component.name]));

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

test.describe('@graph journeys', () => {
  test('labels every component with its name', async ({ page }) => {
    await page.goto(`/#/?dataset=demo${graph}`);
    await expect.poll(async () => (await drawn(page))?.nodes.length).toBe(names.size);
    for (const node of (await drawn(page))?.nodes ?? []) {
      expect(node.label, node.id).toContain(names.get(node.id));
    }
  });

  test('opens a component when it is clicked', async ({ page }) => {
    await page.goto(`/#/?dataset=demo${graph}`);
    await expect.poll(async () => (await drawn(page))?.nodes.length ?? 0).toBeGreaterThan(0);
    await reveal(page, 'ledger-service');
    const node = (await drawn(page))?.nodes.find((item) => item.id === 'ledger-service');
    if (!node) throw new Error('the ledger service is not drawn');
    await page.mouse.click(node.x + node.width / 2, node.y + node.height / 2);
    await expect(page.getByRole('heading', { level: 1, name: 'Ledger service' })).toBeVisible();
  });

  test('collapses and expands interactions without losing them', async ({ page }) => {
    await page.goto(`/#/component/web-wallet?dataset=demo${graph}`);
    const edge = async () =>
      (await drawn(page))?.edges.find(
        (item) => item.sourceId === 'web-wallet' && item.targetId === 'api-gateway',
      );
    await expect.poll(async () => (await edge())?.interactionCount).toBe(5);
    await reveal(page, (await edge())?.key ?? '');
    const collapsed = await edge();
    if (!collapsed?.toggle) throw new Error('the edge has no toggle');
    expect(collapsed.expanded).toBe(false);
    await page.mouse.click(collapsed.toggle.x, collapsed.toggle.y);
    await expect.poll(async () => (await edge())?.expanded).toBe(true);
    const expanded = await edge();
    if (!expanded?.toggle) throw new Error('the expanded edge has no toggle');
    await page.mouse.click(expanded.toggle.x, expanded.toggle.y);
    await expect.poll(async () => (await edge())?.expanded).toBe(false);
    expect((await edge())?.interactionCount).toBe(5);
  });

  test('shows what is upstream and downstream of a component', async ({ page }) => {
    await page.goto(`/#/component/transfer-service?dataset=demo${graph}`);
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
});
