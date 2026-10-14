import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText, type FilterContext, type ModelFilter } from '@domain-map/core';
import elkBundled from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { buildGraph } from '../src/graph/graph.ts';
import { gridLayout, layoutC4, layoutContext, layoutMode } from '../src/graph/c4/layout.ts';
import { buildC4View } from '../src/graph/c4/views.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);
const context = (filter: ModelFilter = {}): FilterContext => ({
  model,
  filter,
  now: new Date('2026-10-11'),
});
const elk = new elkBundled.default();
const layout = (graph: Parameters<typeof elk.layout>[0]) => elk.layout(graph);

describe('the c4 views', () => {
  it('draws every component of the overview in its domain boundary', () => {
    const view = buildC4View(buildGraph(context(), { perspective: 'logical' }), context(), 'all');
    expect(view.kind).toBe('overview');
    expect(view.nodes).toHaveLength(model.components.size);
    expect(view.groups.map((group) => group.id)).toEqual(
      expect.arrayContaining([...model.domains.keys()]),
    );
    expect(view.edges.every((edge) => edge.edge !== undefined || edge.derived !== undefined)).toBe(
      true,
    );
  });

  it('collapses domains into boxes in the landscape and keeps components without a domain', () => {
    const view = buildC4View(
      buildGraph(context(), { perspective: 'logical' }),
      context(),
      'landscape',
    );
    expect(view.nodes.filter((node) => node.type === 'domain')).toHaveLength(model.domains.size);
    const loose = [...model.components.values()].filter((item) => !item.domainId);
    for (const component of loose)
      expect(view.nodes.map((node) => node.id)).toContain(component.id);
    // Every edge between domains expands into the component edges behind it.
    const aggregates = view.edges.filter((edge) => edge.members !== undefined);
    expect(aggregates.length).toBeGreaterThan(0);
    for (const edge of aggregates) expect(edge.members?.length).toBeGreaterThan(0);
  });

  it('puts the callers of a domain before its members and what it calls after them', () => {
    const filtered = context({ domainIds: ['payments'] });
    const view = buildC4View(buildGraph(filtered, { perspective: 'logical' }), filtered, 'all');
    expect(view.kind).toBe('domain');
    const order = view.nodes.map((node) => node.id);
    const members = view.nodes.filter((node) => node.groupId === 'payments');
    const outside = view.nodes.filter((node) => node.muted);
    expect(members.length).toBeGreaterThan(0);
    expect(outside.length).toBeGreaterThan(0);
    expect(order.indexOf('api-gateway')).toBeLessThan(order.indexOf('transfer-service'));
  });

  it('puts callers north, callees south, stores and channels east and outside systems west', () => {
    const graph = buildGraph(context(), { perspective: 'logical', focusId: 'transfer-service' });
    const view = buildC4View(graph, context(), 'all');
    expect(view.kind).toBe('context');
    const side = (id: string) => view.nodes.find((node) => node.id === id)?.side;
    expect(side('transfer-service')).toBe('center');
    expect(side('api-gateway')).toBe('north');
    expect(side('risk-service')).toBe('south');
    expect(side('ledger-postings')).toBe('east');
    expect(side('payment-provider')).toBe('west');
  });

  it('lays out more than one step in layers by distance', () => {
    const graph = buildGraph(context(), {
      perspective: 'logical',
      focusId: 'transfer-service',
      upstream: 2,
      downstream: 2,
    });
    expect(buildC4View(graph, context(), 'all').kind).toBe('neighborhood');
  });
});

describe('the c4 layouts', () => {
  it('places every box and routes every relationship of the overview', async () => {
    const view = buildC4View(buildGraph(context(), { perspective: 'logical' }), context(), 'all');
    const laid = await layoutC4(view, layout);
    expect(laid.mode).toBe('full');
    expect([...laid.nodes.keys()].sort()).toEqual(view.nodes.map((node) => node.id).sort());
    for (const edge of view.edges) {
      expect(laid.edges.get(edge.id)?.points.length, edge.id).toBeGreaterThanOrEqual(2);
      expect(laid.edges.get(edge.id)?.label, edge.id).toBeDefined();
    }
  });

  it('lays out the neighborhood of every component at every depth', async () => {
    for (const focusId of model.components.keys()) {
      for (const depth of [1, 2, 3]) {
        const graph = buildGraph(context(), {
          perspective: 'logical',
          focusId,
          upstream: depth,
          downstream: depth,
        });
        const view = buildC4View(graph, context(), 'all');
        const laid = await layoutC4(view, layout);
        expect(laid.nodes.size, `${focusId} at ${depth}`).toBe(view.nodes.length);
      }
    }
  });

  it('nests deployment boundaries in their parents', async () => {
    const graph = buildGraph(context(), { perspective: 'deployment' });
    const view = buildC4View(graph, context(), 'all');
    const laid = await layoutC4(view, layout);
    const nested = view.groups.filter((group) => group.parentId !== undefined);
    expect(nested.length).toBeGreaterThan(0);
    for (const group of nested) expect(laid.groups.get(group.id)?.parentId).toBe(group.parentId);
  });

  it('spreads the ends on each side of a context so that lines from one side never cross', () => {
    const graph = buildGraph(context(), { perspective: 'logical', focusId: 'transfer-service' });
    const view = buildC4View(graph, context(), 'all');
    const laid = layoutContext(view);
    const south = view.edges
      .filter((edge) => edge.source === 'transfer-service')
      .filter((edge) => view.nodes.find((node) => node.id === edge.target)?.side === 'south')
      .map((edge) => laid.edges.get(edge.id)?.points ?? []);
    expect(south.length).toBeGreaterThan(1);
    const nearX = south.map((points) => points[0]?.x ?? 0);
    const farX = south.map((points) => points.at(-1)?.x ?? 0);
    const order = (values: number[]) =>
      values.map((_, index) => index).sort((a, b) => (values[a] ?? 0) - (values[b] ?? 0));
    expect(order(nearX)).toEqual(order(farX));
  });

  it('packs large graphs into a grid without routing every relationship', () => {
    const large = buildModel(generateDataset({ components: 400, interactions: 2000, seed: 7 }));
    const largeContext: FilterContext = { model: large, filter: {}, now: new Date('2026-10-11') };
    const view = buildC4View(
      buildGraph(largeContext, { perspective: 'logical' }),
      largeContext,
      'all',
    );
    expect(layoutMode(view)).toBe('grid');
    const laid = gridLayout(view);
    expect(laid.nodes.size).toBe(view.nodes.length);
    expect(laid.edges.size).toBe(0);
    for (const placed of laid.nodes.values()) {
      if (placed.parentId === undefined) continue;
      const group = laid.groups.get(placed.parentId);
      expect(placed.absolute.x).toBeGreaterThanOrEqual(group?.absolute.x ?? 0);
      expect(placed.absolute.y).toBeGreaterThanOrEqual(group?.absolute.y ?? 0);
    }
  });
});
