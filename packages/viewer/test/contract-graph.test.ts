import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { anchorOf, graphAround, graphFor, tooLarge } from '../src/contracts/graph/layout.ts';
import { contractScope } from '../src/contracts/scope.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const scope = contractScope(buildModel(demo));

describe('the contract graph', () => {
  it('draws the whole demo at once', () => {
    expect(tooLarge(graphFor(scope, 'all'))).toBe(false);
  });

  it('is drawn around the selection for a large dataset', () => {
    const large = contractScope(
      buildModel(generateDataset({ components: 600, interactions: 6000, seed: 3 })),
    );
    const whole = graphFor(large, 'all');
    expect(tooLarge(whole)).toBe(true);
    const document = whole.documents[0];
    if (!document) throw new Error('the generated dataset has documents');
    const part = graphAround(whole, `doc:${document.id}`);
    expect(tooLarge(part)).toBe(false);
    expect(part.documents.map((item) => item.id)).toEqual([document.id]);
  });

  it('anchors a document, an operation, a component and a missing contract', () => {
    expect(anchorOf(scope, { type: 'document', id: 'provider-api' })).toBe('doc:provider-api');
    expect(
      anchorOf(scope, { type: 'operation', key: [...scope.operations.keys()][0] ?? '' }),
    ).toMatch(/^doc:/);
    expect(anchorOf(scope, { type: 'component', id: 'ledger-service' })).toBe(
      'component:ledger-service',
    );
    expect(anchorOf(scope, { type: 'gap', id: 'transfer-asks-risk' })).toBe(
      'component:transfer-service',
    );
    expect(anchorOf(scope, undefined)).toBeUndefined();
  });

  it('keeps what a component uses and offers, with the callers of what it offers', () => {
    const whole = graphFor(scope, 'all');
    const part = graphAround(whole, 'component:transfer-service');
    expect(part.components).toContain('transfer-service');
    expect(
      part.uses.every((edge) => part.documents.some((item) => item.id === edge.documentId)),
    ).toBe(true);
    expect(part.gaps.map((edge) => edge.to)).toContain('risk-service');
    expect(part.documents.length).toBeLessThan(whole.documents.length);
  });
});
