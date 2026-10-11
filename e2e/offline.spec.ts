import { test as base, expect } from '@playwright/test';
import { installGuard } from './guard.ts';

// The guard itself must catch leaks; otherwise a passing suite would prove nothing.
base('the guard catches planted leaks', async ({ context, page, baseURL }) => {
  const record = await installGuard(context, page, new URL(baseURL ?? '').origin);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'DomainMap' })).toBeVisible();

  // A request the Content Security Policy blocks before it reaches the network.
  await page.evaluate(() => fetch('https://example.invalid/leak').catch(() => undefined));
  // A navigation, which the policy does not cover, is caught by the request guard.
  await page.evaluate(() => {
    window.location.href = 'https://example.invalid/away';
  });
  await expect.poll(() => record.external).toContain('https://example.invalid/away');
  expect(record.violations.some((text) => text.includes('connect-src'))).toBe(true);
});
