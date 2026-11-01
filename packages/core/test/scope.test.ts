import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  componentMatches,
  neighborsOf,
  pickedComponents,
  validateText,
} from '../src/index.ts';

const demoPath = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'wallet.dataset.yaml',
);
const dataset = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!dataset) throw new Error('the demo dataset must be valid');
const model = buildModel(dataset);

describe('pickedComponents', () => {
  it('holds a component named, with the parts that hang from it', () => {
    const [parent, children] =
      [...model.childComponents].find(([, items]) => items.length > 0) ?? [];
    if (parent === undefined || children === undefined) throw new Error('the demo has parts');
    const { componentIds } = pickedComponents(model, [parent]);
    expect([...componentIds].sort()).toEqual([parent, ...children].sort());
  });

  it('holds every component of a system named', () => {
    const { componentIds } = pickedComponents(model, ['ledger']);
    expect([...componentIds]).toEqual(expect.arrayContaining(['ledger-service', 'ledger-db']));
    expect(
      [...componentIds].every(
        (id) =>
          model.components.get(id)?.systemId === 'ledger' || model.components.get(id)?.parentId,
      ),
    ).toBe(true);
  });

  it('holds every component of a domain named, and reports what it does not know', () => {
    const { componentIds, unknown } = pickedComponents(model, ['payments', 'no-such-thing']);
    const payments = [...model.components.values()].filter((item) => item.domainId === 'payments');
    expect(payments.length).toBeGreaterThan(0);
    for (const component of payments) expect(componentIds.has(component.id)).toBe(true);
    expect(unknown).toEqual(['no-such-thing']);
  });

  it('keeps only the components picked when used as a filter', () => {
    const { componentIds } = pickedComponents(model, ['transfer-service']);
    const context = { model, filter: { componentIds }, now: new Date() };
    const kept = [...model.components.values()].filter((item) => componentMatches(item, context));
    expect(kept.map((item) => item.id)).toEqual(['transfer-service']);
  });
});

describe('neighborsOf', () => {
  it('finds the components one interaction away in either direction, outside the set', () => {
    const neighbors = neighborsOf(model, new Set(['transfer-service']));
    expect(neighbors.has('api-gateway')).toBe(true);
    expect(neighbors.has('risk-service')).toBe(true);
    expect(neighbors.has('transfer-service')).toBe(false);
  });
});
