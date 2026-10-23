import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { buildModel, describeSite, NO_DOMAIN_PAGE, validateText } from '../src/index.ts';

const source = readFileSync(
  join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
  'utf8',
);
const demo = validateText(source).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const site = describeSite(buildModel(demo));

const titles = (key: string) => site.related(key).map((group) => group.title);
const links = (key: string, title: string) =>
  site
    .related(key)
    .find((group) => group.title === title)
    ?.links.map((link) => link.key) ?? [];

describe('the pages of the demo', () => {
  test('hang from the home page in five sections', () => {
    expect(site.page('home')?.children).toEqual([
      'section/architecture',
      'section/flows',
      'section/data',
      'section/contracts',
      'section/deployment',
    ]);
  });

  test('put every component under its domain, or under the group without one', () => {
    expect(site.page('component/risk-service')?.parent).toBe('domain/payments');
    expect(site.page('component/payment-provider')?.parent).toBe(NO_DOMAIN_PAGE);
    expect(site.componentsIn('domain/payments')).toContain('transfer-service');
  });

  test('put a system between its domain and its components', () => {
    expect(site.page('component/wallet-service')?.parent).toBe('system/money-movement');
    expect(site.page('system/money-movement')).toMatchObject({
      kind: 'system',
      parent: 'domain/payments',
      children: ['component/wallet-service', 'component/transfer-service', 'component/wallet-db'],
    });
    expect(site.related('system/money-movement').map((group) => group.title)).toEqual(
      expect.arrayContaining(['Domain', 'Components', 'Called by or receives from']),
    );
    expect(site.related('component/ledger-service')[0]).toMatchObject({
      title: 'System',
      links: [{ key: 'system/ledger' }],
    });
  });

  test('lead from the home page down to a table or a resource', () => {
    expect(site.trail('entity/transfers-table').map((page) => page.key)).toEqual([
      'home',
      'section/data',
      'store/wallet-store',
      'entity/transfers-table',
    ]);
    expect(site.trail('resource/payments-namespace').map((page) => page.key)).toEqual([
      'home',
      'section/deployment',
      'resource/cloud-account',
      'resource/cloud-region',
      'resource/wallet-network',
      'resource/wallet-cluster',
      'resource/payments-namespace',
    ]);
  });

  test('link a component to what it touches', () => {
    expect(titles('component/transfer-service')).toEqual(
      expect.arrayContaining(['Domain', 'Calls or sends to', 'Takes part in', 'Runs on']),
    );
    expect(links('component/transfer-service', 'Contracts it uses')).toContain(
      'contract/provider-api',
    );
    expect(links('component/transfer-service', 'Runs on')).toContain('resource/payments-namespace');
  });

  test('link a contract to who offers and who uses it', () => {
    expect(links('contract/provider-api', 'Used by')).toContain('component/transfer-service');
    expect(links('contract/provider-api', 'Flows')).toContain('flow/top-up');
  });

  test('link a table to its writers, readers and flows', () => {
    expect(titles('entity/transfers-table')).toEqual(
      expect.arrayContaining(['Stored in', 'Written by']),
    );
  });

  test('never link a page to itself or twice to the same page', () => {
    for (const key of site.pages.keys()) {
      for (const group of site.related(key)) {
        const keys = group.links.map((link) => link.key);
        expect(keys, `${key} ${group.title}`).not.toContain(key);
        expect(new Set(keys).size, `${key} ${group.title}`).toBe(keys.length);
      }
    }
  });
});

describe('the pages of a large dataset', () => {
  test('are worked out quickly', () => {
    const model = buildModel(generateDataset({ components: 2000, interactions: 20000, seed: 1 }));
    const started = performance.now();
    const large = describeSite(model);
    for (const key of [...large.pages.keys()].slice(0, 300)) large.related(key);
    expect(large.pages.size).toBeGreaterThan(2000);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
