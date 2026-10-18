import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';
import {
  CONTRACT_RENDERERS_UNDER_TEST,
  DATA_RENDERERS_UNDER_TEST,
  DEPLOYMENT_RENDERERS_UNDER_TEST,
  FLOW_RENDERERS_UNDER_TEST,
  GRAPH_RENDERERS_UNDER_TEST,
} from './renderers.ts';

// Opt-in: run "npm run generate:large" first, then
// DOMAINMAP_SCALE=1 npx playwright test scale --workers=1
// Every view is measured in a test of its own, one after the other, so that no two share the
// machine. The measurements are attached to the tests as annotations named "<view> <name>"
// ("graph:c4 overview-drawn") (ADR 0004).
const dataset = join(import.meta.dirname, '..', 'generated', 'large.dataset.json');
test.skip(!process.env['DOMAINMAP_SCALE'] || !existsSync(dataset), 'scale test not requested');

/** Every view draws the overview within this time, and a component or a flow within that. */
const OVERVIEW_LIMIT = 15_000;
const PAGE_LIMIT = 5_000;

function firstFlowId(): string {
  if (!existsSync(dataset)) return '';
  const content = JSON.parse(readFileSync(dataset, 'utf8')) as { flows?: { id: string }[] };
  return content.flows?.[0]?.id ?? '';
}

function firstTable(): { storeId: string; entityId: string } {
  if (!existsSync(dataset)) return { storeId: '', entityId: '' };
  const content = JSON.parse(readFileSync(dataset, 'utf8')) as {
    dataStores?: { id: string; entities: { id: string }[] }[];
  };
  const store = content.dataStores?.[0];
  return { storeId: store?.id ?? '', entityId: store?.entities[0]?.id ?? '' };
}

function firstDocumentId(): string {
  if (!existsSync(dataset)) return '';
  const content = JSON.parse(readFileSync(dataset, 'utf8')) as { documents?: { id: string }[] };
  return content.documents?.[0]?.id ?? '';
}

function measurer(view: string) {
  return (name: string, value: number, unit: string) => {
    const description = JSON.stringify({ name: `${view} ${name}`, value: Math.round(value), unit });
    test.info().annotations.push({ type: 'measurement', description });
    console.log(`${view} ${name}: ${Math.round(value)} ${unit}`);
  };
}

/** Opens the large dataset from the start screen and returns when its overview is ready. */
async function openLarge(page: Page, address: string): Promise<number> {
  await page.goto(address);
  const started = Date.now();
  await page.locator('input[type=file]').setInputFiles(dataset);
  await expect(page.getByText(/known interactions/)).toBeVisible({ timeout: 60_000 });
  return started;
}

for (const renderer of GRAPH_RENDERERS_UNDER_TEST) {
  const view = `graph:${renderer.id}`;
  test(`@scale [${view}] draws a dataset with 2,000 components and 20,000 interactions`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
    const measure = measurer(view);
    test.info().annotations.push({ type: 'browser', description: browser.version() });

    const started = await openLarge(page, `/#/?graph=${renderer.id}`);
    measure('overview-ready', Date.now() - started, 'ms');
    let overview: number | undefined;
    if (renderer.pages.includes('overview')) {
      await expect
        .poll(() => drawnNodes(page, renderer.id), { timeout: 120_000 })
        .toBeGreaterThan(0);
      overview = Date.now() - started;
      measure('overview-drawn', overview, 'ms');
      measure('overview-frame-rate', await frameRate(page), 'fps');
      measure('heap-after-overview', await heap(page), 'MB');
    }

    // The overview has a level-one heading too: wait until the component's heading replaces it.
    const overviewTitle = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
    const searchStarted = Date.now();
    await page.getByRole('button', { name: /Search or jump to/ }).click();
    await page
      .getByRole('dialog', { name: 'Search or jump to' })
      .getByRole('combobox')
      .fill('service 0042');
    await page.getByRole('option').first().click();
    await expect(page).toHaveURL(/#\/component\//);
    await expect(page).toHaveURL(new RegExp(`graph=${renderer.id}`));
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(overviewTitle);
    measure('component-ready', Date.now() - searchStarted, 'ms');
    await expect.poll(() => drawnNodes(page, renderer.id), { timeout: 60_000 }).toBeGreaterThan(0);
    const component = Date.now() - searchStarted;
    measure('component-drawn', component, 'ms');
    measure('heap-after-component', await heap(page), 'MB');

    if (overview !== undefined) expect(overview).toBeLessThan(OVERVIEW_LIMIT);
    expect(component).toBeLessThan(PAGE_LIMIT);
  });
}

for (const id of FLOW_RENDERERS_UNDER_TEST) {
  const view = `flow:${id}`;
  test(`@scale [${view}] draws a flow of a dataset with 2,000 components`, async ({ page }) => {
    test.setTimeout(240_000);
    const measure = measurer(view);
    const flowId = firstFlowId();
    await openLarge(page, '/');
    const started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/flow/${flowId}?flows=${id}`);
    await expect.poll(() => drawnSteps(page, id), { timeout: 60_000 }).toBeGreaterThan(0);
    const flow = Date.now() - started;
    measure('flow-drawn', flow, 'ms');
    measure('heap-after-flow', await heap(page), 'MB');
    expect(flow).toBeLessThan(PAGE_LIMIT);
  });
}

for (const renderer of DATA_RENDERERS_UNDER_TEST) {
  const view = `data:${renderer.id}`;
  test(`@scale [${view}] draws the data of a dataset with 2,000 components`, async ({ page }) => {
    test.setTimeout(240_000);
    const measure = measurer(view);
    const { storeId, entityId } = firstTable();
    await openLarge(page, '/');
    if (renderer.pages.includes('home')) {
      const started = Date.now();
      await page.evaluate((hash) => {
        window.location.hash = hash;
      }, `#/data?data=${renderer.id}`);
      await expect
        .poll(() => drawnItems(page, renderer.id), { timeout: 60_000 })
        .toBeGreaterThan(0);
      const home = Date.now() - started;
      measure('data-drawn', home, 'ms');
      expect(home).toBeLessThan(OVERVIEW_LIMIT);
    }
    const started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/data/${storeId}/${entityId}?data=${renderer.id}`);
    await expect
      .poll(() => drawnItems(page, renderer.id, entityId), { timeout: 60_000 })
      .toBeGreaterThan(0);
    const table = Date.now() - started;
    measure('table-drawn', table, 'ms');
    measure('heap-after-table', await heap(page), 'MB');
    expect(table).toBeLessThan(PAGE_LIMIT);
  });
}

for (const renderer of CONTRACT_RENDERERS_UNDER_TEST) {
  const view = `contract:${renderer.id}`;
  test(`@scale [${view}] draws the contracts of a dataset with 2,000 components`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const measure = measurer(view);
    await openLarge(page, '/');
    let started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/contracts?contracts=${renderer.id}`);
    await expect
      .poll(() => drawnContractItems(page, renderer.id), { timeout: 60_000 })
      .toBeGreaterThan(0);
    const home = Date.now() - started;
    measure('contracts-drawn', home, 'ms');
    expect(home).toBeLessThan(OVERVIEW_LIMIT);
    started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/contract/${firstDocumentId()}?contracts=${renderer.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(' API', {
      timeout: 60_000,
    });
    // The plain text view marks no items on a document page; its text shows it is drawn.
    if (renderer.operations)
      await expect
        .poll(() => drawnContractItems(page, renderer.id), { timeout: 60_000 })
        .toBeGreaterThan(0);
    else
      await expect(page.locator('[data-contract-renderer] pre').first()).toBeVisible({
        timeout: 60_000,
      });
    const document = Date.now() - started;
    measure('document-drawn', document, 'ms');
    measure('heap-after-document', await heap(page), 'MB');
    expect(document).toBeLessThan(PAGE_LIMIT);
  });
}

for (const renderer of DEPLOYMENT_RENDERERS_UNDER_TEST) {
  const view = `deployment:${renderer.id}`;
  test(`@scale [${view}] draws where a dataset with 2,000 components runs`, async ({ page }) => {
    test.setTimeout(240_000);
    const measure = measurer(view);
    await openLarge(page, '/');
    let started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/deployment?deployment=${renderer.id}`);
    await expect
      .poll(() => drawnDeploymentItems(page, renderer.id), { timeout: 60_000 })
      .toBeGreaterThan(0);
    const drawnIn = Date.now() - started;
    measure('deployment-drawn', drawnIn, 'ms');
    expect(drawnIn).toBeLessThan(OVERVIEW_LIMIT);
    // Another environment, and then a component selected in it.
    started = Date.now();
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/deployment?deployment=${renderer.id}&env=staging&component=svc-0005`);
    await expect(
      page.getByRole('complementary', { name: 'Details' }).getByRole('heading', { level: 2 }),
    ).toContainText('Service 0005', { timeout: 60_000 });
    await expect
      .poll(() => drawnDeploymentItems(page, renderer.id), { timeout: 60_000 })
      .toBeGreaterThan(0);
    const selected = Date.now() - started;
    measure('selection-drawn', selected, 'ms');
    measure('heap-after-selection', await heap(page), 'MB');
    expect(selected).toBeLessThan(PAGE_LIMIT);
  });
}

test('@scale [navigation] draws the home page and the tree of a dataset with 2,000 components', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const measure = measurer('navigation');
  const started = await openLarge(page, '/');
  await expect(page.getByRole('heading', { level: 2, name: 'Architecture' })).toBeVisible({
    timeout: 60_000,
  });
  const home = Date.now() - started;
  measure('home-drawn', home, 'ms');
  expect(home).toBeLessThan(OVERVIEW_LIMIT);
  const moved = Date.now();
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, '#/component/svc-0005');
  await expect(
    page.getByRole('tree', { name: 'Pages' }).getByRole('treeitem', { name: 'Service 0005' }),
  ).toHaveAttribute('aria-current', 'page', { timeout: 60_000 });
  const tree = Date.now() - moved;
  measure('tree-drawn', tree, 'ms');
  measure('heap-after-tree', await heap(page), 'MB');
  expect(tree).toBeLessThan(PAGE_LIMIT);
});

/** How many items the given deployment renderer reports as drawn; none while another draws. */
function drawnDeploymentItems(page: Page, renderer: string): Promise<number> {
  return page.evaluate((id) => {
    const api = (
      window as unknown as {
        __domainMapDeploymentTest?: { renderer: string; items(): unknown[] };
      }
    ).__domainMapDeploymentTest;
    return api?.renderer === id ? api.items().length : 0;
  }, renderer);
}

/** How many items the given contract renderer reports as drawn; none while another draws. */
function drawnContractItems(page: Page, renderer: string): Promise<number> {
  return page.evaluate((id) => {
    const api = (
      window as unknown as {
        __domainMapContractTest?: { renderer: string; items(): unknown[] };
      }
    ).__domainMapContractTest;
    return api?.renderer === id ? api.items().length : 0;
  }, renderer);
}

/** How many items the given data renderer reports as drawn, or whether it drew one table. */
function drawnItems(page: Page, renderer: string, entityId?: string): Promise<number> {
  return page.evaluate(
    ([id, entity]) => {
      const api = (
        window as unknown as {
          __domainMapDataTest?: { renderer: string; items(): { type: string; id: string }[] };
        }
      ).__domainMapDataTest;
      if (api?.renderer !== id) return 0;
      const items = api.items();
      return entity === undefined
        ? items.length
        : items.filter((item) => item.type === 'entity' && item.id === entity).length;
    },
    [renderer, entityId] as const,
  );
}

/** How many components the given graph renderer reports as drawn; none while another draws. */
function drawnNodes(page: Page, renderer: string): Promise<number> {
  return page.evaluate((id) => {
    const api = (
      window as unknown as { __domainMapTest?: { renderer: string; nodes(): unknown[] } }
    ).__domainMapTest;
    return api?.renderer === id ? api.nodes().length : 0;
  }, renderer);
}

/** How many steps the given flow renderer reports as drawn. */
function drawnSteps(page: Page, renderer: string): Promise<number> {
  return page.evaluate((id) => {
    const api = (
      window as unknown as { __domainMapFlowTest?: { renderer: string; steps(): unknown[] } }
    ).__domainMapFlowTest;
    return api?.renderer === id ? api.steps().length : 0;
  }, renderer);
}

/** Frames per second while the mouse wheel scrolls or zooms over the graph for two seconds. */
async function frameRate(page: Page): Promise<number> {
  const box = await page.locator('[data-graph-renderer]').first().boundingBox();
  if (!box) return 0;
  const viewport = page.viewportSize();
  await page.mouse.move(
    box.x + box.width / 2,
    Math.min(box.y + box.height / 2, (viewport?.height ?? 720) - 20),
  );
  const counting = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = () => {
          frames++;
          const elapsed = performance.now() - start;
          if (elapsed < 2000) requestAnimationFrame(tick);
          else resolve((frames * 1000) / elapsed);
        };
        requestAnimationFrame(tick);
      }),
  );
  for (let step = 0; step < 20; step++) {
    await page.mouse.wheel(0, step % 10 < 5 ? 240 : -240);
    await page.waitForTimeout(80);
  }
  return counting;
}

/** Used JavaScript heap after a garbage collection, in megabytes (Chromium only). */
async function heap(page: Page): Promise<number> {
  const session = await page.context().newCDPSession(page);
  await session.send('HeapProfiler.collectGarbage');
  await session.send('Performance.enable');
  const { metrics } = await session.send('Performance.getMetrics');
  await session.detach();
  const used = metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value ?? 0;
  return used / 1024 / 1024;
}
