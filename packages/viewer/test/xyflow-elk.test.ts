import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText, type FilterContext } from '@domain-map/core';
import elkBundled from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { buildGraph, type GraphData } from '../src/graph/graph.ts';
import {
  fromElk,
  mapLayout,
  modeFor,
  toElk,
  type Box,
  type DiagramLayout,
  type PlacedComponent,
  type PlacedGroup,
  edgeSummary,
  initialView,
  READABLE_ZOOM,
} from '../src/graph/xyflow-elk/layout.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const context: FilterContext = { model: buildModel(demo), filter: {}, now: new Date('2026-10-11') };
const elk = new elkBundled.default();
const nameOf = (id: string) => context.model.components.get(id)?.name ?? id;

async function layOut(graph: GraphData): Promise<DiagramLayout> {
  return fromElk(await elk.layout(toElk(graph, nameOf)), graph);
}

const components = (layout: DiagramLayout) =>
  layout.placed.filter((item): item is PlacedComponent => item.type === 'component');
const groups = (layout: DiagramLayout) =>
  layout.placed.filter((item): item is PlacedGroup => item.type === 'group');
const absoluteBox = (item: PlacedComponent | PlacedGroup): Box => ({
  x: item.absolute.x,
  y: item.absolute.y,
  width: item.width,
  height: item.height,
});
const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5;

describe('full layout with ELK', () => {
  it('places every component of the overview inside its domain', async () => {
    const graph = buildGraph(context, { perspective: 'logical' });
    expect(modeFor(graph)).toBe('full');
    const layout = await layOut(graph);
    expect(
      components(layout)
        .map((item) => item.id)
        .sort(),
    ).toEqual(graph.nodes.map((node) => node.id).sort());
    const byId = new Map(groups(layout).map((group) => [group.id, group]));
    for (const item of components(layout)) {
      // Components without a domain are left free instead of being boxed together.
      if (item.node.groupId === 'no-domain') {
        expect(item.parentId, item.id).toBeUndefined();
        continue;
      }
      const group = byId.get(item.node.groupId ?? '');
      expect(group, item.id).toBeDefined();
      if (group) expect(inside(absoluteBox(item), absoluteBox(group)), item.id).toBe(true);
    }
  });

  it('routes every connection between the borders of its components', async () => {
    const graph = buildGraph(context, { perspective: 'logical' });
    const layout = await layOut(graph);
    expect(layout.edges.filter((edge) => edge.edge).length).toBe(graph.edges.length);
    const boxes = new Map(components(layout).map((item) => [item.id, absoluteBox(item)]));
    const near = (point: { x: number; y: number }, box: Box | undefined) =>
      box !== undefined &&
      point.x >= box.x - 2 &&
      point.x <= box.x + box.width + 2 &&
      point.y >= box.y - 2 &&
      point.y <= box.y + box.height + 2;
    for (const edge of layout.edges) {
      expect(edge.points.length, edge.key).toBeGreaterThanOrEqual(2);
      expect(near(edge.points[0] ?? { x: 0, y: 0 }, boxes.get(edge.sourceId)), edge.key).toBe(true);
      expect(near(edge.points.at(-1) ?? { x: 0, y: 0 }, boxes.get(edge.targetId)), edge.key).toBe(
        true,
      );
    }
  });

  it('puts edge labels next to their edges', async () => {
    const graph = buildGraph(context, { perspective: 'logical' });
    const layout = await layOut(graph);
    for (const edge of layout.edges) {
      const label = edge.label;
      expect(label, edge.key).toBeDefined();
      if (!label) continue;
      const xs = edge.points.map((point) => point.x);
      const ys = edge.points.map((point) => point.y);
      const center = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
      expect(center.x, edge.key).toBeGreaterThanOrEqual(Math.min(...xs) - label.width);
      expect(center.x, edge.key).toBeLessThanOrEqual(Math.max(...xs) + label.width);
      expect(center.y, edge.key).toBeGreaterThanOrEqual(Math.min(...ys) - label.height * 2);
      expect(center.y, edge.key).toBeLessThanOrEqual(Math.max(...ys) + label.height * 2);
    }
  });

  it('nests deployment resources', async () => {
    const graph = buildGraph(context, { perspective: 'deployment' });
    const layout = await layOut(graph);
    const byId = new Map(groups(layout).map((group) => [group.id, group]));
    expect(Math.max(...groups(layout).map((group) => group.depth))).toBeGreaterThanOrEqual(3);
    for (const group of groups(layout)) {
      const parent = group.parentId === undefined ? undefined : byId.get(group.parentId);
      if (parent) expect(inside(absoluteBox(group), absoluteBox(parent)), group.id).toBe(true);
    }
    const ledger = components(layout).find((item) => item.id === 'ledger-service');
    const datacenter = byId.get('main-datacenter');
    expect(ledger && datacenter && inside(absoluteBox(ledger), absoluteBox(datacenter))).toBe(true);
  });

  it('draws upstream on the left and downstream on the right of the focus', async () => {
    const graph = buildGraph(context, { perspective: 'logical', focusId: 'transfer-service' });
    const layout = await layOut(graph);
    const x = new Map(components(layout).map((item) => [item.id, item.absolute.x]));
    const focus = x.get('transfer-service') ?? 0;
    for (const node of graph.nodes) {
      if ((node.distance ?? 0) < 0) expect(x.get(node.id), node.id).toBeLessThan(focus);
      if ((node.distance ?? 0) > 0) expect(x.get(node.id), node.id).toBeGreaterThan(focus);
    }
  });
});

describe('edge labels', () => {
  it('counts interactions per protocol, leaving out a count of one', () => {
    const edge = {
      key: 'a→b',
      sourceId: 'a',
      targetId: 'b',
      interactionIds: ['one', 'two', 'three'],
      protocols: [
        { value: 'http', count: 2 },
        { value: 'kafka', count: 1 },
      ],
      environments: [],
    };
    expect(edgeSummary(edge)).toBe('http ×2, kafka');
  });
});

describe('initial view', () => {
  const layoutOf = (width: number, height: number, mode: DiagramLayout['mode'] = 'full') => ({
    mode,
    edges: [],
    placed: [
      {
        type: 'component' as const,
        id: 'a',
        node: { id: 'a', name: 'A', purpose: '', kind: 'service', technology: '', flags: [] },
        x: 0,
        y: 0,
        width,
        height,
        absolute: { x: 0, y: 0 },
      },
    ],
  });

  it('shows a small diagram whole, centered and not enlarged', () => {
    const view = initialView(layoutOf(400, 200), { width: 1000, height: 600 });
    expect(view).toEqual({ x: 300, y: 200, zoom: 1, whole: true });
  });

  it('starts a wide diagram on the left at a readable size', () => {
    const view = initialView(layoutOf(4000, 500), { width: 1000, height: 600 });
    expect(view.whole).toBe(false);
    expect(view.zoom).toBe(READABLE_ZOOM);
    expect(view.x).toBe(16);
  });

  it('always shows a map whole', () => {
    const view = initialView(layoutOf(40000, 20000, 'map'), { width: 1000, height: 600 });
    expect(view.whole).toBe(true);
    expect(view.zoom).toBeLessThan(0.05);
  });
});

describe('map layout for large graphs', () => {
  const large = generateDataset({ components: 600, interactions: 3000, seed: 7 });
  const largeContext: FilterContext = {
    model: buildModel(large),
    filter: {},
    now: new Date('2026-10-11'),
  };

  it('switches to the map above the limit', () => {
    expect(modeFor(buildGraph(largeContext, { perspective: 'logical' }))).toBe('map');
  });

  it('places every component once, inside its group, without overlaps', () => {
    for (const perspective of ['logical', 'deployment'] as const) {
      const graph = buildGraph(largeContext, { perspective });
      const layout = mapLayout(graph);
      const placed = components(layout);
      expect(placed.length, perspective).toBe(graph.nodes.length);
      expect(new Set(placed.map((item) => item.id)).size, perspective).toBe(graph.nodes.length);
      const byId = new Map(groups(layout).map((group) => [group.id, group]));
      for (const item of placed) {
        const group = item.parentId === undefined ? undefined : byId.get(item.parentId);
        if (group) expect(inside(absoluteBox(item), absoluteBox(group)), item.id).toBe(true);
      }
      const sorted = [...placed].sort(
        (a, b) => a.absolute.y - b.absolute.y || a.absolute.x - b.absolute.x,
      );
      for (let index = 1; index < sorted.length; index++) {
        const [a, b] = [sorted[index - 1], sorted[index]];
        if (!a || !b) continue;
        const overlap =
          a.absolute.x < b.absolute.x + b.width &&
          b.absolute.x < a.absolute.x + a.width &&
          a.absolute.y < b.absolute.y + b.height &&
          b.absolute.y < a.absolute.y + a.height;
        expect(overlap, `${a.id} and ${b.id}`).toBe(false);
      }
    }
  });

  it('arranges a large neighborhood in columns by distance', () => {
    const hub = [...largeContext.model.components.keys()][0] ?? '';
    const graph = buildGraph(largeContext, {
      perspective: 'logical',
      focusId: hub,
      upstream: 3,
      downstream: 3,
    });
    const layout = mapLayout(graph);
    expect(groups(layout).some((group) => group.id === 'distance:0')).toBe(true);
    expect(components(layout).length).toBe(graph.nodes.length);
  });
});
