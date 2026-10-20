import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The architecture map, with its inspector, and a flow's route, with its step details, can take
// the whole screen and give it back.

const fullscreenElement = (page: Page) =>
  page.evaluate(() => document.fullscreenElement?.className ?? '');

test('the map and its inspector take the whole screen and give it back', async ({ page }) => {
  await page.goto('/#/?dataset=demo&select=component:transfer-service');
  await expect(page.locator('.map-card-node').first()).toBeVisible();
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => fullscreenElement(page)).toContain('map-page');
  await expect(page.getByRole('complementary', { name: 'Selection' })).toBeVisible();
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect.poll(() => fullscreenElement(page)).toBe('');
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeVisible();
});

test('a route and its step details take the whole screen', async ({ page }) => {
  await page.goto('/#/flow/top-up/step/assess-risk?dataset=demo&flows=route');
  await expect(page.locator('.route-diagram .map-card-node').first()).toBeAttached();
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => fullscreenElement(page)).toContain('route-renderer');
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect.poll(() => fullscreenElement(page)).toBe('');
});
