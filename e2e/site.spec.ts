import { mkdtempSync, renameSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { EXIT, run } from '../packages/cli/src/cli.ts';
import { HOST, startServer } from '../packages/viewer/serve.ts';
import { installGuard } from './guard.ts';

// A site written by "domain-map site" opens its own dataset: no start page, no demos and no way
// to open another file. It runs on a server of its own, so the guard watches that origin.

const root = join(import.meta.dirname, '..');

async function serveSite(): Promise<{ origin: string; directory: string; stop: () => void }> {
  const directory = join(mkdtempSync(join(tmpdir(), 'domain-map-site-')), 'site');
  const code = run(
    ['site', join(root, 'examples/grocery/grocery.dataset.yaml'), '--output', directory],
    { stdout: () => {}, stderr: (text) => process.stderr.write(text) },
  );
  expect(code).toBe(EXIT.ok);
  const server: Server = await startServer({ port: 0, root: directory });
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://${HOST}:${port}`,
    directory,
    stop: () => {
      server.closeAllConnections();
      server.close();
      rmSync(join(directory, '..'), { recursive: true, force: true });
    },
  };
}

async function guarded(context: BrowserContext, page: Page, origin: string) {
  const record = await installGuard(context, page, origin);
  return () => {
    expect(record.external, 'requests outside the viewer').toEqual([]);
    expect(record.violations, 'Content Security Policy violations').toEqual([]);
    expect(record.errors, 'uncaught errors in the page').toEqual([]);
  };
}

base('a site opens its own dataset and offers no other', async ({ context, page }) => {
  const site = await serveSite();
  try {
    const check = await guarded(context, page, site.origin);
    await page.goto(`${site.origin}/`);
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.locator('.dataset-name')).toHaveText('Online grocery (demo)');
    await expect(page.getByRole('heading', { name: 'Online grocery (demo)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open another' })).toHaveCount(0);

    // An address naming a demo keeps the site's dataset.
    await page.goto(`${site.origin}/#/home?dataset=library`);
    await expect(page.locator('.dataset-name')).toHaveText('Online grocery (demo)');
    await expect(page.getByRole('button', { name: 'Open a dataset' })).toHaveCount(0);
    check();
  } finally {
    site.stop();
  }
});

base('a site says when its dataset is missing and tries again', async ({ context, page }) => {
  const site = await serveSite();
  try {
    const check = await guarded(context, page, site.origin);
    const dataset = join(site.directory, 'dataset.json');
    renameSync(dataset, `${dataset}.away`);
    await page.goto(`${site.origin}/`);
    await expect(page.getByRole('alert')).toHaveText(
      'dataset.json could not be opened: the server answered 404.',
    );
    await expect(page.getByRole('button', { name: 'Open a dataset' })).toHaveCount(0);

    renameSync(`${dataset}.away`, dataset);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.dataset-name')).toHaveText('Online grocery (demo)');
    check();
  } finally {
    site.stop();
  }
});
