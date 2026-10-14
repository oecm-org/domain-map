import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { domainSlot } from '../src/diagram/colors.ts';
import { buildGraph } from '../src/graph/graph.ts';
import {
  layoutRadial,
  linkGeometry,
  OUTER_LIMIT,
  spread,
  wrap,
  type RadialLayout,
} from '../src/graph/radial/layout.ts';
import { frameAt, placements, settled } from '../src/graph/radial/tween.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);

function radial(focusId: string, depth: number, source = model): RadialLayout {
  const graph = buildGraph(
    { model: source, filter: {}, now: new Date('2026-10-11') },
    { perspective: 'logical', focusId, upstream: depth, downstream: depth },
  );
  return layoutRadial(graph, (node) => domainSlot(source, node.domainId));
}

/** The smallest difference between two angles. */
const apart = (a: number, b: number) => {
  const turn = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(turn, 2 * Math.PI - turn);
};

describe('the radial layout', () => {
  it('puts the component in the middle, callers on the left and callees on the right', () => {
    const layout = radial('transfer-service', 1);
    expect(layout.spots.get('transfer-service')).toMatchObject({ x: 0, y: 0, ring: 0 });
    const spots = [...layout.spots.values()].filter((spot) => spot.ring === 1);
    expect(spots.length).toBeGreaterThan(2);
    for (const spot of spots) {
      if (spot.distance > 0) expect(spot.x, spot.id).toBeGreaterThan(0);
      else expect(spot.x, spot.id).toBeLessThan(0);
      expect(Math.hypot(spot.x, spot.y)).toBeCloseTo(layout.radii.inner);
    }
  });

  // A component that the other side reaches first hangs from the side that reaches it, such as
  // the reconciliation job, which calls the payment provider.
  it('hangs what is further out next to the neighbor that reaches it', () => {
    const layout = radial('transfer-service', 3);
    const outer = [...layout.spots.values()].filter((spot) => spot.ring === 2);
    expect(outer.length).toBeGreaterThan(0);
    for (const spot of outer) {
      const anchor = layout.spots.get(spot.anchorId ?? '');
      expect(anchor?.ring, spot.id).toBe(1);
      expect(apart(spot.angle, anchor?.angle ?? 0), spot.id).toBeLessThan(Math.PI / 2);
      expect(Math.hypot(spot.x, spot.y)).toBeCloseTo(layout.radii.outer);
    }
  });

  it('places every component of the graph once, or names it as not shown', () => {
    for (const [focus, depth] of [
      ['transfer-service', 3],
      ['web-wallet', 2],
      ['ledger-service', 2],
    ] as const) {
      const graph = buildGraph(
        { model, filter: {}, now: new Date('2026-10-11') },
        { perspective: 'logical', focusId: focus, upstream: depth, downstream: depth },
      );
      const layout = layoutRadial(graph, (node) => domainSlot(model, node.domainId));
      const placed = [...layout.spots.keys(), ...layout.hidden].sort();
      expect(placed).toEqual(graph.nodes.map((node) => node.id).sort());
      for (const link of layout.links) {
        expect(layout.spots.has(link.edge.sourceId)).toBe(true);
        expect(layout.spots.has(link.edge.targetId)).toBe(true);
      }
    }
  });

  it('leaves nothing out while the outer ring has room', () => {
    for (const focus of model.components.keys()) {
      for (const depth of [1, 2, 3]) {
        const layout = radial(focus, depth);
        const outer = [...layout.spots.values()].filter((spot) => spot.ring === 2);
        if (outer.length < OUTER_LIMIT) expect(layout.hidden, `${focus} at ${depth}`).toEqual([]);
      }
    }
  });

  it('keeps the names of the first ring clear of the outer ring', () => {
    for (const focus of model.components.keys()) {
      const layout = radial(focus, 3);
      if (layout.radii.outer === layout.radii.inner) continue;
      expect(layout.radii.outer - layout.radii.inner, focus).toBeGreaterThanOrEqual(180);
    }
  });

  it('gives the same picture every time', () => {
    const first = radial('transfer-service', 2);
    const second = radial('transfer-service', 2);
    expect([...second.spots.entries()]).toEqual([...first.spots.entries()]);
    expect(second.links.map((link) => link.key)).toEqual(first.links.map((link) => link.key));
  });

  it('keeps the outer ring to its limit and names the rest', () => {
    const large = buildModel(generateDataset({ components: 600, interactions: 6000, seed: 7 }));
    const busiest = [...large.components.keys()].sort(
      (a, b) => (large.incoming.get(b)?.length ?? 0) - (large.incoming.get(a)?.length ?? 0),
    )[0];
    const layout = radial(busiest ?? '', 3, large);
    const outer = [...layout.spots.values()].filter((spot) => spot.ring === 2);
    expect(outer.length).toBeLessThanOrEqual(OUTER_LIMIT);
    expect(layout.hidden.length).toBeGreaterThan(0);
  });

  it('bends the two directions between a pair apart', () => {
    const layout = radial('transfer-service', 2);
    const pairs = new Set(
      layout.links.map((link) => `${link.edge.sourceId}>${link.edge.targetId}`),
    );
    for (const link of layout.links) {
      const both = pairs.has(`${link.edge.targetId}>${link.edge.sourceId}`);
      expect(link.bend, link.key).toBe(both ? 0.2 : 0.1);
    }
    const from = { x: 0, y: 0, radius: 50 };
    const to = { x: 300, y: 0, radius: 32 };
    const forward = linkGeometry(from, to, 0.2);
    const back = linkGeometry(to, from, 0.2);
    expect(forward && back && Math.abs(forward.middle.y - back.middle.y)).toBeGreaterThan(50);
    expect(linkGeometry(from, { x: 60, y: 0, radius: 32 }, 0.2)).toBeUndefined();
  });
});

describe('radial helpers', () => {
  it('spreads crowded positions apart, as little as possible and within bounds', () => {
    const result = spread([0, 0.01, 0.02, 1], 0.1, -1, 1);
    for (let index = 1; index < result.length; index++)
      expect((result[index] ?? 0) - (result[index - 1] ?? 0)).toBeGreaterThanOrEqual(0.1 - 1e-9);
    expect(result[0]).toBeCloseTo(-0.09);
    expect(result[3]).toBe(1);
    expect(spread([0.99, 1], 0.1, -1, 1)).toEqual([0.9, 1]);
  });

  it('wraps a name into at most three lines', () => {
    expect(wrap('Exchange quote service', 18)).toEqual(['Exchange quote', 'service']);
    const long = wrap('one two three four five six seven eight nine ten', 8);
    expect(long).toHaveLength(3);
    expect(long[2]?.endsWith('…')).toBe(true);
  });

  it('moves spots from where they were, grows newcomers and fades the ones that leave', () => {
    const before = radial('transfer-service', 1);
    const after = radial('risk-service', 1);
    const from = placements(settled(before.spots));
    const origin = from.get('risk-service') ?? { x: 0, y: 0 };
    const start = frameAt(from, after.spots, origin, 0);
    const end = frameAt(from, after.spots, origin, 1);
    expect(start.get('risk-service')).toMatchObject({ x: origin.x, y: origin.y });
    expect(end.get('risk-service')).toMatchObject({ x: 0, y: 0, opacity: 1, scale: 1 });
    const leaving = [...before.spots.keys()].find((id) => !after.spots.has(id));
    if (leaving) {
      expect(start.get(leaving)?.leaving).toBe(true);
      expect(end.has(leaving)).toBe(false);
    }
  });
});
