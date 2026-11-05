import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildModel, componentInventory, validateText } from '../src/index.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);
const rows = componentInventory(model);
const row = (id: string) => rows.find((item) => item.id === id);

describe('the inventory of components', () => {
  it('has a row for every component, in dataset order', () => {
    expect(rows.map((item) => item.id)).toEqual([...model.components.keys()]);
  });

  it('says where a component runs, what it speaks and what describes it', () => {
    const transfer = row('transfer-service');
    expect(transfer?.domainId).toBe('payments');
    expect(transfer?.lifecycle).toBe('active');
    expect(transfer?.peripheral).toBe(false);
    expect(transfer?.environments.length).toBeGreaterThan(0);
    expect(transfer?.protocols[0]).toBe('http');
    expect(transfer?.documents.length).toBeGreaterThan(0);
  });

  it('counts the interactions that reach a component without a contract', () => {
    // The risk service is called without a document that describes the call.
    expect(row('risk-service')?.gaps).toBeGreaterThan(0);
    const total = rows.reduce((sum, item) => sum + item.gaps, 0);
    expect(total).toBeGreaterThan(0);
  });

  it('takes the lifecycle and whether a component is peripheral', () => {
    const small = buildModel({
      specVersion: '0.9',
      dataset: { id: 'small', name: 'Small' },
      components: [
        { id: 'old', name: 'Old', kind: 'service', lifecycle: 'retired' },
        { id: 'stats', name: 'Stats', kind: 'external-system', peripheral: true },
      ],
    });
    expect(componentInventory(small).map((item) => [item.lifecycle, item.peripheral])).toEqual([
      ['retired', false],
      ['active', true],
    ]);
  });
});
