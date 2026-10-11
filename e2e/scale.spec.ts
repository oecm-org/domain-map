import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// Opt-in: run "npm run generate:large" first, then DOMAINMAP_SCALE=1 npx playwright test scale.
// The measurements are attached to the test as annotations, where npm run eval reads them.
const dataset = join(import.meta.dirname, '..', 'generated', 'large.dataset.json');
test.skip(!process.env['DOMAINMAP_SCALE'] || !existsSync(dataset), 'scale test not requested');

test('@scale opens and navigates a dataset with 2,000 components and 20,000 interactions', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const measure = (name: string, value: number, unit: string) => {
    const description = JSON.stringify({ name, value: Math.round(value), unit });
    test.info().annotations.push({ type: 'measurement', description });
    console.log(`${name}: ${Math.round(value)} ${unit}`);
  };
  test.info().annotations.push({ type: 'browser', description: browser.version() });

  await page.goto('/');
  const started = Date.now();
  await page.locator('input[type=file]').setInputFiles(dataset);
  await expect(page.getByText(/known interactions/)).toBeVisible({ timeout: 60_000 });
  const overview = Date.now() - started;
  measure('overview-ready', overview, 'ms');
  await expect.poll(() => drawnNodes(page), { timeout: 120_000 }).toBeGreaterThan(0);
  measure('overview-drawn', Date.now() - started, 'ms');
  measure('overview-frame-rate', await frameRate(page), 'fps');
  measure('heap-after-overview', await heap(page), 'MB');

  // The overview has a level-one heading too: wait until the component's heading replaces it.
  const overviewTitle = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  const searchStarted = Date.now();
  await page.getByRole('combobox', { name: 'Search' }).fill('service 0042');
  await page.getByRole('option').first().click();
  await expect(page).toHaveURL(/#\/component\//);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(overviewTitle);
  const component = Date.now() - searchStarted;
  measure('component-ready', component, 'ms');
  await expect.poll(() => drawnNodes(page), { timeout: 60_000 }).toBeGreaterThan(0);
  measure('component-drawn', Date.now() - searchStarted, 'ms');

  expect(overview).toBeLessThan(15_000);
  expect(component).toBeLessThan(5_000);
});

/** How many components the graph renderer reports as drawn. */
function drawnNodes(page: Page): Promise<number> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapTest?: { nodes(): unknown[] } }).__domainMapTest;
    return api?.nodes().length ?? 0;
  });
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
