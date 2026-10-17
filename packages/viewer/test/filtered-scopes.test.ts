import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText, type FilterContext, type ModelFilter } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { contractScope, filteredContractScope } from '../src/contracts/scope.ts';
import { dataScope, filteredDataScope } from '../src/data/scope.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);
const context = (filter: ModelFilter): FilterContext => ({
  model,
  filter,
  now: new Date('2026-10-17'),
});
const domainOf = (id: string) => model.components.get(id)?.domainId;
const interaction = (id: string) => {
  const found = model.interactions.get(id);
  if (!found) throw new Error(`no interaction ${id}`);
  return found;
};

describe('the data views under the filters', () => {
  it('show everything without a filter', () => {
    expect(filteredDataScope(context({}))).toBe(dataScope(model));
  });

  it("keep a domain's stores and what its components read and write", () => {
    const whole = dataScope(model);
    const scope = filteredDataScope(context({ domainIds: ['accounting'] }));
    expect(scope.stores.length).toBeGreaterThan(0);
    expect(scope.stores.length).toBeLessThan(whole.stores.length);
    expect(scope.stores.map((store) => store.id)).toContain('ledger-store');
    expect(scope.stores.map((store) => store.id)).not.toContain('wallet-store');
    for (const access of scope.access) {
      const store = scope.entity(access.entityId)?.storeComponentId ?? '';
      expect([domainOf(access.componentId), domainOf(store)]).toContain('accounting');
    }
    expect(scope.users.every((id) => scope.access.some((item) => item.componentId === id))).toBe(
      true,
    );
  });

  it('keep only the reads and writes of an environment', () => {
    const scope = filteredDataScope(context({ environmentId: 'staging' }));
    for (const access of scope.access)
      for (const item of access.interactions) {
        const environments = interaction(item.id).environmentIds ?? [];
        expect(environments.length === 0 || environments.includes('staging')).toBe(true);
      }
    expect(scope.access.length).toBeGreaterThan(0);
  });

  it('answer for a store the filters hide, with only the accesses that count', () => {
    const scope = filteredDataScope(context({ domainIds: ['accounting'] }));
    const wallet = scope.store('wallet-store');
    expect(wallet).toBeDefined();
    expect(scope.stores.some((store) => store.id === 'wallet-store')).toBe(false);
    for (const user of wallet?.users ?? []) expect(domainOf(user.componentId)).toBe('accounting');
  });

  it('keep the reads and writes of the components of a kind', () => {
    const scope = filteredDataScope(context({ kinds: ['service'] }));
    for (const access of scope.access)
      expect(model.components.get(access.componentId)?.kind).toBe('service');
  });
});

describe('the contract views under the filters', () => {
  it('show everything without a filter', () => {
    expect(filteredContractScope(context({}))).toBe(contractScope(model));
  });

  it("keep what a domain's components offer and use", () => {
    const whole = contractScope(model);
    const scope = filteredContractScope(context({ domainIds: ['accounting'] }));
    expect(scope.documents.length).toBeGreaterThan(0);
    expect(scope.documents.length).toBeLessThan(whole.documents.length);
    for (const document of scope.documents)
      for (const operation of document.operations)
        for (const use of operation.uses)
          expect([domainOf(use.user), domainOf(use.provider)]).toContain('accounting');
    for (const gap of scope.gaps)
      expect([domainOf(gap.from), domainOf(gap.to)]).toContain('accounting');
  });

  it('keep only the uses of a protocol', () => {
    const scope = filteredContractScope(context({ protocols: ['kafka'] }));
    const uses = scope.documents.flatMap((document) =>
      document.operations.flatMap((operation) => operation.uses),
    );
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.every((use) => use.protocol === 'kafka')).toBe(true);
    expect(scope.gaps.every((gap) => gap.protocol === 'kafka')).toBe(true);
    // Counting and listing the operations covers the documents left; looking one up, all.
    expect(scope.operations.size).toBe(
      scope.documents.reduce((sum, document) => sum + document.operations.length, 0),
    );
    // A document whose uses are all of other protocols is left out.
    expect(
      scope.documents.every((document) =>
        document.operations.some((operation) => operation.uses.length > 0),
      ),
    ).toBe(true);
  });

  it('answer for every document and operation, with only the uses that count', () => {
    const whole = contractScope(model);
    const scope = filteredContractScope(context({ protocols: ['kafka'] }));
    for (const document of whole.documents) expect(scope.document(document.id)).toBeDefined();
    for (const key of whole.operations.keys()) {
      const uses = scope.operations.get(key)?.uses ?? [];
      expect(uses.every((use) => use.protocol === 'kafka')).toBe(true);
    }
  });
});
