import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './guard.ts';

// Opt-in: run "npm run generate:large" first, then DOMAINMAP_SCALE=1 npx playwright test scale.
const dataset = join(import.meta.dirname, '..', 'generated', 'large.dataset.json');
test.skip(!process.env['DOMAINMAP_SCALE'] || !existsSync(dataset), 'scale test not requested');

test('@scale opens and navigates a dataset with 2,000 components and 20,000 interactions', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/');
  const started = Date.now();
  await page.locator('input[type=file]').setInputFiles(dataset);
  await expect(page.getByText(/known interactions/)).toBeVisible({ timeout: 60_000 });
  const overview = Date.now() - started;

  const searchStarted = Date.now();
  await page.getByRole('combobox', { name: 'Search' }).fill('service 0042');
  await page.getByRole('option').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const component = Date.now() - searchStarted;

  console.log(`overview ready in ${overview} ms, component reached by search in ${component} ms`);
  expect(overview).toBeLessThan(15_000);
  expect(component).toBeLessThan(5_000);
});
