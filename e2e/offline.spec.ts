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

// Diagrams must not get around the policy: these constructs would break it, so the guard has to
// report each of them.
base('the guard catches styles and code added at run time', async ({ context, page, baseURL }) => {
  const record = await installGuard(context, page, new URL(baseURL ?? '').origin);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'DomainMap' })).toBeVisible();

  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = 'body { color: red; }';
    document.head.append(style);
  });
  await expect.poll(() => record.violations.join('\n')).toContain('style-src-elem');

  await page.evaluate(() => document.body.setAttribute('style', 'color: red'));
  await expect.poll(() => record.violations.join('\n')).toContain('style-src-attr');

  // A string timer is compiled by the page itself; code evaluated by the test tool is exempt.
  await page.evaluate(() => {
    (setTimeout as unknown as (code: string) => void)('void 0');
  });
  await expect.poll(() => record.violations.join('\n')).toContain('blocked eval');
});

base('the guard catches uncaught errors', async ({ context, page, baseURL }) => {
  const record = await installGuard(context, page, new URL(baseURL ?? '').origin);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'DomainMap' })).toBeVisible();
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('planted');
    });
  });
  await expect.poll(() => record.errors.join('\n')).toContain('planted');
});
