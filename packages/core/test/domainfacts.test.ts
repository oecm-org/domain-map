import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildModel, describeDomain, validateText } from '../src/index.ts';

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

describe('describeDomain', () => {
  const payments = describeDomain(model, 'payments');

  it('holds the components of the domain', () => {
    expect(payments?.domain.name).toBe('Payments');
    expect(payments?.components.map((component) => component.id)).toContain('transfer-service');
    expect(payments?.components.every((component) => component.domainId === 'payments')).toBe(true);
  });

  it('groups what crosses its border by the other domain', () => {
    const outside = (ids: readonly string[]) =>
      ids.every((id) => model.components.get(id)?.domainId !== 'payments');
    for (const link of [...(payments?.dependsOn ?? []), ...(payments?.usedBy ?? [])]) {
      expect(outside(link.componentIds)).toBe(true);
      expect(link.interactions).toBeGreaterThanOrEqual(link.componentIds.length);
    }
    expect(payments?.usedBy.map((link) => link.domainId)).toContain('customer-experience');
    // Payments sends to channels and outside systems, which belong to no domain.
    expect(payments?.dependsOn.map((link) => link.domainId)).toEqual([undefined]);
  });

  it('finds the flows, data stores and contracts of its components', () => {
    expect(payments?.flows.map((flow) => flow.id)).toContain('top-up');
    expect(payments?.dataStores.map((store) => store.id)).toContain('wallet-store');
    expect(payments?.documents.length).toBeGreaterThan(0);
  });

  it('counts its components by coverage', () => {
    const counts = Object.values(payments?.coverage ?? {});
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(payments?.components.length);
  });

  it('has nothing to say about an unknown domain', () => {
    expect(describeDomain(model, 'no-such-domain')).toBeUndefined();
  });
});
