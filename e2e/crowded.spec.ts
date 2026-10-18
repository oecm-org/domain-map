import type { Page } from '@playwright/test';
import { generateDataset } from '../packages/generator/src/generate.ts';
import { expect, test } from './guard.ts';

// A map with too many lines to follow draws them on demand: at rest an outline of the heaviest
// band of each domain, without labels; the bands of a domain pointed at or selected, with
// labels; and between components only the lines of the card pointed at or selected.

const dataset = generateDataset({ components: 250, interactions: 650, seed: 1, domains: 12 });

async function openCrowded(page: Page) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'crowded.dataset.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(dataset)),
  });
  await expect(page.getByText(/connections are too many to draw at once/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator('.map-region-node').first()).toBeAttached({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Domains', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Domains', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}

const bands = (page: Page) => page.locator('.map-arc-band');
const bandLabels = (page: Page) => page.locator('.map-arc-label-band');

test('a crowded map outlines its domains and draws a domain’s bands on demand', async ({
  page,
}) => {
  await openCrowded(page);
  // At rest: the heaviest band of each domain, at most one per domain, and no labels.
  await expect(bands(page).first()).toBeAttached();
  expect(await bands(page).count()).toBeLessThanOrEqual(13);
  await expect(bandLabels(page)).toHaveCount(0);

  // Pointing at a domain draws all of its bands, lit and labelled, one per other domain.
  const region = page.locator('.map-region-node').first();
  await region.hover({ position: { x: 12, y: 12 } });
  await expect(bandLabels(page).first()).toBeVisible();
  const shown = await bands(page).count();
  expect(shown).toBeGreaterThan(1);
  await expect(page.locator('.map-arc-band.map-is-lit')).toHaveCount(shown);
  await expect(bandLabels(page)).toHaveCount(shown);

  // Selected, it keeps them when the pointer leaves.
  await region.getByRole('button').first().click();
  await expect(page).toHaveURL(/select=domain/);
  await page.mouse.move(2, 2);
  await expect(bandLabels(page)).toHaveCount(shown);
});

test('a crowded map draws the lines of the component pointed at', async ({ page }) => {
  await openCrowded(page);
  const components = page.getByRole('button', { name: 'Components', exact: true });
  await components.click();
  await expect(components).toHaveAttribute('aria-pressed', 'true');
  const lines = page.locator('.map-arc:not(.map-arc-band)');
  await expect(lines).toHaveCount(0);

  // Cards well inside the map, where nothing else covers them, once the zoom has drawn them.
  await page.locator('.react-flow').scrollIntoViewIfNeeded();
  const cardsInView = () =>
    page.locator('.react-flow').evaluate((map) => {
      const area = map.getBoundingClientRect();
      const points: { x: number; y: number }[] = [];
      for (const card of map.querySelectorAll('.map-card-node')) {
        const box = card.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (box.width === 0) continue;
        if (x > area.left + 80 && x < area.right - 260 && y > area.top + 80 && y < area.bottom - 80)
          points.push({ x, y });
      }
      return points;
    });
  await expect
    .poll(async () => (await cardsInView()).length, { timeout: 10_000 })
    .toBeGreaterThan(0);
  // Not every component has a connection; the first one that has shows its lines.
  let drawn = false;
  for (const point of (await cardsInView()).slice(0, 8)) {
    await page.mouse.move(point.x, point.y);
    drawn = await lines
      .first()
      .waitFor({ state: 'attached', timeout: 1_000 })
      .then(() => true)
      .catch(() => false);
    if (drawn) break;
  }
  expect(drawn, 'a card pointed at draws its lines').toBe(true);
  await page.mouse.move(2, 2);
  await expect(lines).toHaveCount(0);
});
