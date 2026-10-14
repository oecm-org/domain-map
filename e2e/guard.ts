import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

export interface TrafficRecord {
  /** Requests to anything but the viewer itself; they are aborted. */
  external: string[];
  /** Content Security Policy violations reported by the page. */
  violations: string[];
  /** Errors the page did not catch, such as a renderer that crashed. */
  errors: string[];
}

/**
 * Lets requests to the viewer's own origin through and records (and aborts) everything else,
 * including WebSockets, and collects Content Security Policy violations and uncaught errors of
 * the page and of every tab it opens.
 */
export async function installGuard(context: BrowserContext, page: Page, origin: string) {
  const record: TrafficRecord = { external: [], violations: [], errors: [] };
  const watch = (opened: Page) =>
    opened.on('pageerror', (error) => record.errors.push(String(error)));
  watch(page);
  context.on('page', watch);
  await context.route('**/*', (route) => {
    const url = route.request().url();
    const local = url.startsWith('blob:') || url.startsWith('data:');
    if (local || url === origin || url.startsWith(`${origin}/`)) return route.continue();
    record.external.push(url);
    return route.abort('blockedbyclient');
  });
  await context.routeWebSocket(/.*/, (socket) => {
    record.external.push(socket.url());
    void socket.close();
  });
  await context.exposeFunction('__reportCspViolation', (text: string) =>
    record.violations.push(text),
  );
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { __reportCspViolation(text: string): void })
        .__reportCspViolation;
      // Where it happened, as a path, so that a check can tell the viewer from another page.
      const source = event.sourceFile
        ? ` in ${new URL(event.sourceFile, location.href).pathname}`
        : '';
      report(`${event.effectiveDirective} blocked ${event.blockedURI}${source}`);
    });
  });
  return record;
}

/**
 * Every end-to-end test runs behind the guard and fails on any outbound traffic, policy
 * violation or uncaught error.
 */
export const test = base.extend<{ traffic: TrafficRecord }>({
  traffic: [
    async ({ context, page, baseURL }, use) => {
      const record = await installGuard(context, page, new URL(baseURL ?? '').origin);
      await use(record);
      expect(record.external, 'requests outside the viewer').toEqual([]);
      expect(record.violations, 'Content Security Policy violations').toEqual([]);
      expect(record.errors, 'uncaught errors in the page').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
