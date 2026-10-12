import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildModel, validateText, type ModelFilter } from '@domain-map/core';
import { buildGraph } from '../src/graph/graph.ts';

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
const context = (filter: ModelFilter = {}) => ({ model, filter, now: new Date('2026-10-11') });

describe('buildGraph', () => {
  it('draws only the neighborhood of a focus by default', () => {
    const graph = buildGraph(context(), { perspective: 'logical', focusId: 'risk-service' });
    expect(graph.nodes.length).toBeLessThan(model.components.size);
    expect(graph.nodes.every((node) => node.distance !== undefined)).toBe(true);
  });

  it('draws everything with the neighborhood marked for the whole scope', () => {
    const graph = buildGraph(context(), {
      perspective: 'logical',
      focusId: 'risk-service',
      scope: 'whole',
    });
    expect(graph.nodes).toHaveLength(model.components.size);
    expect(graph.focusId).toBe('risk-service');
    const marked = graph.nodes.filter((node) => node.distance !== undefined).map((node) => node.id);
    expect(marked).toEqual(expect.arrayContaining(['risk-service', 'transfer-service']));
    expect(marked.length).toBeLessThan(model.components.size);
  });

  it('keeps a focus that the filter leaves out in the whole scope', () => {
    const graph = buildGraph(context({ domainIds: ['ledger'] }), {
      perspective: 'logical',
      focusId: 'risk-service',
      scope: 'whole',
    });
    expect(graph.nodes.map((node) => node.id)).toContain('risk-service');
  });

  it('tells each component its domain, also where things run', () => {
    const graph = buildGraph(context(), { perspective: 'deployment' });
    expect(graph.nodes.find((node) => node.id === 'ledger-service')?.domainId).toBeDefined();
  });
});
