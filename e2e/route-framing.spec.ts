import type { Page } from '@playwright/test';
import { generateDataset } from '../packages/generator/src/generate.ts';
import { toOecm } from '../packages/generator/src/oecm.ts';
import { expect, test } from './guard.ts';

// On a large map the two ends of a step can lie far apart. The route frames every step with both
// ends in view, zooming out as far as it takes, and keeps the components drawn while it does.

const dataset = generateDataset({ components: 250, interactions: 650, seed: 1, domains: 12 });
const flow = dataset.flows?.[0];

async function openRoute(page: Page) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'large.oecm.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(toOecm(dataset))),
  });
  await expect(page.locator('.dataset-name')).toBeVisible({ timeout: 30_000 });
  await page.evaluate((id) => {
    window.location.hash = `#/flow/${id}?flows=route`;
  }, flow?.id ?? '');
  await expect(page.locator('.route-diagram .map-card-node').first()).toBeAttached({
    timeout: 30_000,
  });
}

/** How many of the current step's cards lie inside the map, and how many there are. */
function cardsInView(page: Page) {
  return page.locator('.route-diagram').evaluate((diagram) => {
    const area = diagram.querySelector('.react-flow')?.getBoundingClientRect();
    const cards = [...diagram.querySelectorAll('.map-card.map-is-active')];
    const inside = cards.filter((card) => {
      const box = card.getBoundingClientRect();
      return (
        area !== undefined &&
        box.width > 0 &&
        box.left >= area.left &&
        box.right <= area.right &&
        box.top >= area.top &&
        box.bottom <= area.bottom
      );
    });
    return `${inside.length}/${cards.length}`;
  });
}

test('frames every step of a route with both of its ends in view', async ({ page }) => {
  await openRoute(page);
  // The route keeps its components drawn whatever the zoom, until the reader chooses Auto.
  const levels = page.getByRole('navigation', { name: 'Level of detail' });
  await expect(levels.getByRole('button', { name: 'Components' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const keys = await page
    .locator('[data-step-key]')
    .evaluateAll((marks) => marks.map((mark) => mark.getAttribute('data-step-key') ?? ''));
  let checked = 0;
  for (const key of keys.slice(0, 8)) {
    await page.evaluate(
      ({ id, step }) => {
        window.location.hash = `#/flow/${id}/step/${encodeURIComponent(step)}?flows=route`;
      },
      { id: flow?.id ?? '', step: key },
    );
    // A step between two components frames both, once the camera has moved there.
    const between = await page.locator('.route-diagram .map-card.map-is-active').count();
    if (between < 2) continue;
    await expect.poll(() => cardsInView(page), { timeout: 5_000 }).toBe(`${between}/${between}`);
    checked += 1;
  }
  expect(checked).toBeGreaterThan(3);
});
