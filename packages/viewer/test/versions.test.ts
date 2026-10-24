import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, componentVersions, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { repositoryLinks } from '../src/components/Sources.tsx';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);

describe('the versions of a component', () => {
  it('compare what its description was read at with what runs', () => {
    const wallet = componentVersions(model, 'wallet-service');
    expect(wallet.described.map((item) => item.version)).toEqual(['3.8.0']);
    expect(wallet.running).toEqual([
      { environmentId: 'production', version: '3.8.0' },
      { environmentId: 'staging', version: '3.9.0' },
    ]);
    expect(wallet.newer).toEqual([{ environmentId: 'staging', version: '3.9.0' }]);
    expect(componentVersions(model, 'ledger-service').newer).toEqual([]);
    expect(componentVersions(model, 'payment-provider')).toEqual({
      described: [],
      running: [],
      newer: [],
    });
  });
});

describe('the links of a source', () => {
  const source = {
    id: 's',
    kind: 'repository' as const,
    repositoryId: 'r',
    commit: 'abc123',
    version: 'v2.4.0',
  };
  const links = (url: string) =>
    repositoryLinks(
      buildModel({
        specVersion: '0.7',
        dataset: { id: 'd', name: 'D' },
        repositories: [{ id: 'r', name: 'r', url }],
        sources: [source],
      }),
      source,
    );
  it('lead to the commit and the tag on the hosts whose addresses are known', () => {
    expect(links('https://github.com/example/shop.git')).toEqual({
      commit: 'https://github.com/example/shop/commit/abc123',
      version: 'https://github.com/example/shop/tree/v2.4.0',
    });
    expect(links('https://gitlab.example.com/team/shop/')).toEqual({
      commit: 'https://gitlab.example.com/team/shop/-/commit/abc123',
      version: 'https://gitlab.example.com/team/shop/-/tree/v2.4.0',
    });
    expect(links('https://bitbucket.org/example/shop').commit).toBe(
      'https://bitbucket.org/example/shop/commits/abc123',
    );
    expect(links('https://dev.azure.com/example/project/_git/shop').version).toBe(
      'https://dev.azure.com/example/project/_git/shop?version=GTv2.4.0',
    );
  });

  it('are left out for other hosts, rather than guessed', () => {
    expect(links('https://git.example.com/team/shop')).toEqual({});
  });
});
