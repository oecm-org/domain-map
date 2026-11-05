import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

/**
 * The scripts and style sheets the page requested beyond the entry, the dataset worker, the
 * flow page, which loads when a flow is opened: its own chunk and the flow logic it shares with
 * the flow diagrams, the data page, which loads when the data is opened, the frame around the
 * pages: the tree with the page model, the kind icons and the domain colors it shows, and the
 * parts of a component's page that load after it: the inspector and the logs (ADR 0021).
 */
async function lazyFiles(page: Page, requested: readonly string[]): Promise<string[]> {
  const html = await (await page.request.get('/')).text();
  const initial = new Set(
    [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.(?:js|css))"/g)].map((match) => match[1]),
  );
  return requested.filter(
    (name) =>
      !initial.has(name) &&
      !/^(worker|FlowView|walks|DataView|Sidebar|site|kinds|colors|Inspector|ComponentLogs)-[\w-]+\.js$/.test(
        name,
      ) &&
      !/^(nav|site)-[\w-]+\.css$/.test(name),
  );
}

// Diagrams and their libraries load only when a diagram is shown (ADR 0004).
test('loads no diagram code while the lists are shown', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\.(js|css)$/.test(path)) requested.push(path.slice(path.lastIndexOf('/') + 1));
  });

  await page.goto('/#/?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/component/transfer-service?dataset=demo&graph=list&flows=list');
  await expect(page.getByRole('heading', { level: 1, name: 'Transfer service' })).toBeVisible();
  await expect(page.locator('[data-graph-renderer="list"]')).toBeVisible();
  await page.goto('/#/flow/top-up?dataset=demo&graph=list&flows=list');
  await expect(page.locator('[data-flow-renderer="list"]')).toBeVisible();
  await page.goto('/#/data/wallet-store/transfers-table?dataset=demo&data=list');
  await expect(page.locator('[data-data-renderer="list"]')).toBeVisible();
  expect(await lazyFiles(page, requested)).toEqual([]);

  // The same check sees a diagram load.
  await page.goto('/#/?dataset=demo&graph=c4');
  await expect(page.locator('[data-graph-renderer="c4"] .dm-diagram')).toBeVisible();
  expect((await lazyFiles(page, requested)).length).toBeGreaterThan(0);
});

/** How many components or steps the shown graph and flow renderers report as drawn. */
function drawn(page: Page): Promise<{ nodes: number; steps: number }> {
  return page.evaluate(() => {
    const view = window as unknown as {
      __domainMapTest?: { nodes(): unknown[] };
      __domainMapFlowTest?: { steps(): unknown[] };
    };
    return {
      nodes: view.__domainMapTest?.nodes().length ?? 0,
      steps: view.__domainMapFlowTest?.steps().length ?? 0,
    };
  });
}

// What a reader waits for: the scripts and style sheets loaded until the default views have
// drawn the overview, and then a flow, attached to the test as an annotation.
test('measures what the default views load until they are drawn', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (/\.(js|css)$/.test(name) && !requested.includes(name)) requested.push(name);
  });
  await page.goto('/#/?dataset=demo');
  await expect.poll(async () => (await drawn(page)).nodes).toBeGreaterThan(0);
  const overview = [...requested];
  await page.goto('/#/flow/top-up?dataset=demo');
  await expect.poll(async () => (await drawn(page)).steps).toBeGreaterThan(0);
  const flow = [...requested];
  expect(overview.length).toBeGreaterThan(0);
  test.info().annotations.push({
    type: 'loaded-until-drawn',
    description: JSON.stringify({ overview, flow }),
  });
});
