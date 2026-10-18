import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { buildGraph } from '../src/graph/graph.ts';
import {
  cellKey,
  componentRow,
  domainMatrix,
  heat,
  parseCell,
} from '../src/graph/matrix/matrix.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const graphOf = (model: ReturnType<typeof buildModel>) =>
  buildGraph({ model, filter: {}, now: new Date('2026-10-11') }, { perspective: 'logical' });

describe('the domain matrix', () => {
  const graph = graphOf(buildModel(demo));
  const matrix = domainMatrix(graph);

  it('has a row and a column for every domain and for the components without one', () => {
    expect(matrix.domains.map((domain) => domain.id)).toEqual(
      graph.groups.map((group) => group.id),
    );
    const members = [...matrix.members.values()].flat().map((node) => node.id);
    expect(members.sort()).toEqual(graph.nodes.map((node) => node.id).sort());
  });

  it('counts every interaction once, from the domain of its source to that of its target', () => {
    const total = graph.edges.reduce((sum, edge) => sum + edge.interactionIds.length, 0);
    const cells = [...matrix.cells.values()].reduce((sum, cell) => sum + cell.count, 0);
    expect(cells).toBe(total);
    const rows = [...matrix.componentCells.values()].reduce((sum, cell) => sum + cell.count, 0);
    expect(rows).toBe(total);
    for (const [key, cell] of matrix.cells) {
      const parsed = parseCell(key);
      for (const edge of cell.edges) {
        expect(matrix.domainOf.get(edge.sourceId)).toBe(parsed?.from);
        expect(matrix.domainOf.get(edge.targetId)).toBe(parsed?.to);
      }
    }
  });

  it('adds up the rows of a domain’s components to the domain’s row', () => {
    for (const domain of matrix.domains)
      for (const to of matrix.domains) {
        const own = (matrix.members.get(domain.id) ?? []).reduce(
          (sum, node) =>
            sum + (matrix.componentCells.get(cellKey(componentRow(node.id), to.id))?.count ?? 0),
          0,
        );
        expect(own).toBe(matrix.cells.get(cellKey(domain.id, to.id))?.count ?? 0);
      }
  });

  it('shades relative to the busiest pair of different domains', () => {
    const crowded = domainMatrix(
      graphOf(
        buildModel(generateDataset({ components: 120, interactions: 300, seed: 2, domains: 8 })),
      ),
    );
    let busiest = 0;
    for (const [key, cell] of crowded.cells) {
      const parsed = parseCell(key);
      if (parsed && parsed.from !== parsed.to) busiest = Math.max(busiest, cell.count);
    }
    expect(crowded.max).toBe(busiest);
    expect(heat(crowded.max, crowded.max)).toBe(5);
    expect(heat(0, crowded.max)).toBe(0);
    expect(heat(1, 100)).toBe(1);
  });

  it('reads back the cells it names, and nothing else', () => {
    expect(parseCell(cellKey('payments', 'accounting'))).toEqual({
      from: 'payments',
      to: 'accounting',
    });
    expect(parseCell(cellKey(componentRow('ledger-service'), 'payments'))).toEqual({
      from: 'component:ledger-service',
      to: 'payments',
    });
    for (const key of [undefined, '', 'payments', '~payments', 'payments~']) {
      expect(parseCell(key)).toBeUndefined();
    }
  });
});
