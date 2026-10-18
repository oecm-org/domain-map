import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

/** The page's background color, as the style sheet resolves it. */
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

test('follows the system theme until the reader picks one, and remembers the pick', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/#/home?dataset=demo');
  const toggle = page.getByRole('button', { name: /^Theme:/ });
  await expect(toggle).toHaveText(/Auto/);
  const dark = await background(page);

  await page.emulateMedia({ colorScheme: 'light' });
  const light = await background(page);
  expect(light).not.toBe(dark);

  // Auto, then Light, then Dark: the pick wins over the system's.
  await toggle.click();
  await expect(toggle).toHaveText(/Light/);
  await toggle.click();
  await expect(toggle).toHaveText(/Dark/);
  await expect.poll(() => background(page)).toBe(dark);

  await page.reload();
  await expect(page.getByRole('button', { name: /^Theme:/ })).toHaveText(/Dark/);
  await expect.poll(() => background(page)).toBe(dark);

  await page.getByRole('button', { name: /^Theme:/ }).click();
  await expect(page.getByRole('button', { name: /^Theme:/ })).toHaveText(/Auto/);
  await expect.poll(() => background(page)).toBe(light);
});
