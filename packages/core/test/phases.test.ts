import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  checkPhases,
  flowPhases,
  validateText,
  walk,
  type Flow,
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

function flow(id: string): Flow {
  const found = model.flows.get(id);
  if (!found) throw new Error(`no flow ${id}`);
  return found;
}

describe('flow phases', () => {
  const topUp = flow('top-up');
  const phases = flowPhases(topUp);

  it('reads the phases of a flow in story order', () => {
    expect(phases?.phases.map((phase) => phase.id)).toEqual([
      'request',
      'risk',
      'payment',
      'callback',
      'result',
      'completion',
    ]);
  });

  it('puts each step in the last phase that starts at or before it in reading order', () => {
    const of = (key: string) => phases?.phaseOf(key);
    expect(of('request-top-up')).toBe(0);
    expect(of('route-top-up')).toBe(0);
    expect(of('assess-risk')).toBe(1);
    // The rejected branch is written before the approved one, so it stays in the risk check.
    expect(of('reject-top-up')).toBe(1);
    expect(of('top-up-rejected')).toBe(1);
    expect(of('store-pending')).toBe(2);
    expect(of('mark-charge-failed')).toBe(2);
    expect(of('escalate-missing-callback')).toBe(3);
    expect(of('forward-callback')).toBe(3);
    expect(of('credit-wallet')).toBe(4);
    expect(of('notify-customer')).toBe(5);
    // A step of a subflow is in the phase of the subflow step it runs in.
    expect(of('charge-card.anything')).toBe(2);
    expect(of('no-such-step')).toBeUndefined();
  });

  it('meets only the phases on the way a walk takes', () => {
    const rejected = walk(model, topUp, { 'risk-decision': 0 });
    const met = new Set(rejected.entries.map((entry) => phases?.phaseOf(entry.key)));
    expect([...met]).toEqual([0, 1]);
  });

  it('has none for a flow without phases or with problems', () => {
    expect(flowPhases(flow('refund'))).toBeUndefined();
    const reversed: Flow = {
      ...topUp,
      phases: [
        { id: 'risk', name: 'Risk check', startStepId: 'assess-risk' },
        { id: 'request', name: 'Customer request', startStepId: 'request-top-up' },
      ],
    } as Flow;
    expect(checkPhases(reversed).problems.map((problem) => problem.code)).toEqual([
      'phase-order',
      'phase-order',
    ]);
    expect(flowPhases(reversed)).toBeUndefined();
  });
});

describe('phases written in format 0.2', () => {
  it('are read from x-phases as the flow phases of the current format', () => {
    const text = [
      "specVersion: '0.2'",
      'dataset: { id: shop, name: Shop }',
      'components:',
      '  - { id: shop, name: Shop, kind: service }',
      'flows:',
      '  - id: checkout',
      '    name: Checkout',
      '    x-phases:',
      '      - { id: order, name: Order, startStepId: take-order }',
      '    steps:',
      '      - { type: action, id: take-order, componentId: shop, description: Takes the order. }',
    ].join('\n');
    const result = validateText(text);
    expect(result.dataset?.specVersion).toBe('0.7');
    expect(result.dataset?.flows?.[0]?.phases?.map((phase) => phase.id)).toEqual(['order']);
    expect(result.diagnostics.map((item) => item.code)).toEqual(['migrated-spec-version']);
    expect(result.diagnostics[0]?.message).toContain('format 0.2');
  });
});
