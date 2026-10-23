import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText, type FilterContext, type ModelFilter } from '@domain-map/core';
import elkBundled from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import {
  arc,
  BAND_BEND,
  clearBend,
  focusCamera,
  joinDirections,
  layoutMap,
  NO_DOMAIN,
  outlineBands,
  placeArcLabels,
  placeBandLabels,
  placeGraph,
  pointOn,
  regionTraffic,
  type MapLayout,
} from '../src/diagram/map/layout.ts';
import { cardFacts, levelOf, nextLevel } from '../src/diagram/map/views.tsx';
import { buildGraph } from '../src/graph/graph.ts';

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
const whole = buildGraph(context(), { perspective: 'logical' });

const inside = (
  inner: { x: number; y: number; width: number; height: number },
  outer: typeof inner,
) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width + 0.001 &&
  inner.y + inner.height <= outer.y + outer.height + 0.001;

function expectCardsInRegions(map: MapLayout) {
  for (const card of map.cards.values()) {
    const region = map.regions.get(card.regionId);
    expect(region, card.id).toBeDefined();
    if (region) expect(inside(card, region), card.id).toBe(true);
  }
}

describe('the map layout', () => {
  it('gives every domain a region and puts every card inside its region', async () => {
    const map = await layoutMap(whole, layout);
    expect(map.mode).toBe('layered');
    expect(map.cards.size).toBe(model.components.size);
    for (const domain of model.domains.values()) {
      const members = [...model.components.values()].filter((item) => item.domainId === domain.id);
      if (members.length > 0) expect(map.regions.has(domain.id), domain.id).toBe(true);
    }
    for (const component of model.components.values()) {
      expect(map.cards.get(component.id)?.regionId).toBe(component.domainId ?? NO_DOMAIN);
    }
    expectCardsInRegions(map);
    const regions = [...map.regions.values()];
    for (const [index, first] of regions.entries())
      for (const second of regions.slice(index + 1)) {
        const apart =
          first.x + first.width <= second.x ||
          second.x + second.width <= first.x ||
          first.y + first.height <= second.y ||
          second.y + second.height <= first.y;
        expect(apart, `${first.id} and ${second.id}`).toBe(true);
      }
  });

  it('keeps every card in place on a component page and under filters', async () => {
    const map = await layoutMap(whole, layout);
    const page = buildGraph(context(), {
      perspective: 'logical',
      focusId: 'transfer-service',
      scope: 'whole',
    });
    const filtered = buildGraph(context({ domainIds: ['payments'] }), { perspective: 'logical' });
    for (const graph of [whole, page, filtered]) {
      const placed = placeGraph(map, graph);
      expect(placed.cards).toHaveLength(graph.nodes.length);
      for (const card of placed.cards) expect(card).toBe(map.cards.get(card.id));
    }
    expect(placeGraph(map, filtered).regions.map((region) => region.id)).toEqual(['payments']);
  });

  it('arranges each domain mixed, in layers or in a grid, with every card once and none on another', async () => {
    const crowded = buildModel(
      generateDataset({ components: 120, interactions: 300, seed: 4, domains: 6 }),
    );
    for (const source of [
      whole,
      buildGraph(
        { model: crowded, filter: {}, now: new Date('2026-10-11') },
        { perspective: 'logical' },
      ),
    ]) {
      for (const arrangement of ['mixed', 'layered', 'grid'] as const) {
        const map = await layoutMap(source, layout, undefined, arrangement);
        expect(map.arrangement).toBe(arrangement);
        expect(map.cards.size, arrangement).toBe(source.nodes.length);
        expectCardsInRegions(map);
        const cards = [...map.cards.values()];
        for (const [index, first] of cards.entries())
          for (const second of cards.slice(index + 1)) {
            const apart =
              first.x + first.width <= second.x ||
              second.x + second.width <= first.x ||
              first.y + first.height <= second.y ||
              second.y + second.height <= first.y;
            expect(apart, `${arrangement}: ${first.id} and ${second.id}`).toBe(true);
          }
      }
    }
    expect((await layoutMap(whole, layout)).arrangement).toBe('mixed');
  });

  it('keeps the cards that call one another in a domain above the ones they call, when mixed', async () => {
    const map = await layoutMap(whole, layout, undefined, 'mixed');
    // Within one region and one system, or outside any, where cards are laid out together.
    const systemOf = (id: string) => model.components.get(id)?.systemId;
    const inside = whole.edges.filter(
      (edge) =>
        edge.sourceId !== edge.targetId &&
        map.cards.get(edge.sourceId)?.regionId === map.cards.get(edge.targetId)?.regionId &&
        systemOf(edge.sourceId) === systemOf(edge.targetId),
    );
    expect(inside.length).toBeGreaterThan(0);
    const downward = inside.filter(
      (edge) => (map.cards.get(edge.sourceId)?.y ?? 0) < (map.cards.get(edge.targetId)?.y ?? 0),
    );
    // Cycles aside, a caller stands above what it calls.
    expect(downward.length / inside.length).toBeGreaterThan(0.7);
  });

  it('puts like next to like in a grid: what people use first, what is outside last', async () => {
    const map = await layoutMap(whole, layout, undefined, 'grid');
    const rank = (id: string) =>
      [
        'web-client',
        'mobile-client',
        'gateway',
        'service',
        'function',
        'job',
        'channel',
        'broker',
        'data-store',
        'cache',
        'external-system',
        'unknown',
      ].indexOf(model.components.get(id)?.kind ?? '');
    // In each region, and in each system's frame on its own, which stands before the rest.
    for (const region of map.regions.values())
      for (const systemId of [undefined, ...model.systems.keys()]) {
        const cards = [...map.cards.values()]
          .filter(
            (card) =>
              card.regionId === region.id && model.components.get(card.id)?.systemId === systemId,
          )
          .sort((a, b) => a.y - b.y || a.x - b.x);
        const ranks = cards.map((card) => rank(card.id));
        expect(ranks, `${region.id} ${systemId ?? ''}`).toEqual([...ranks].sort((a, b) => a - b));
      }
  });

  it('puts the retired and peripheral cards of a domain after all its others', async () => {
    const marketplace = validateText(
      readFileSync(
        join(
          import.meta.dirname,
          '..',
          '..',
          '..',
          'examples',
          'marketplace',
          'marketplace.dataset.yaml',
        ),
        'utf8',
      ),
    ).dataset;
    if (!marketplace) throw new Error('the marketplace demo must be valid');
    const graph = buildGraph(
      { model: buildModel(marketplace), filter: {}, now: new Date('2026-10-11') },
      { perspective: 'logical' },
    );
    const background = new Set(
      graph.nodes.filter((node) => node.background).map((node) => node.id),
    );
    expect(background.size).toBeGreaterThan(10);
    for (const arrangement of ['mixed', 'grid'] as const) {
      const map = await layoutMap(graph, layout, undefined, arrangement);
      for (const region of map.regions.values()) {
        const order = [...map.cards.values()]
          .filter((card) => card.regionId === region.id)
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .map((card) => background.has(card.id));
        // Once one stands back, every card after it does too.
        expect(order, `${arrangement}: ${region.id}`).toEqual([...order].sort());
      }
    }
  });

  it('packs large maps in grids, still one region per domain', async () => {
    const large = buildModel(generateDataset({ components: 450, interactions: 1800, seed: 7 }));
    const graph = buildGraph(
      { model: large, filter: {}, now: new Date('2026-10-11') },
      { perspective: 'logical' },
    );
    const map = await layoutMap(graph, layout);
    expect(map.mode).toBe('grid');
    expect(map.cards.size).toBe(large.components.size);
    expectCardsInRegions(map);
  });
});

describe('the map', () => {
  it('switches from domains to components at 0.62 and to details at 1.1', () => {
    expect(levelOf(0.3)).toBe(0);
    expect(levelOf(0.619)).toBe(0);
    expect(levelOf(0.62)).toBe(1);
    expect(levelOf(1.099)).toBe(1);
    expect(levelOf(1.1)).toBe(2);
  });

  it('keeps a level while zooming out a little, and gives it up further out', () => {
    // Zooming in, the steps are where they always were.
    expect(nextLevel(0, 0.61)).toBe(0);
    expect(nextLevel(0, 0.62)).toBe(1);
    expect(nextLevel(1, 1.1)).toBe(2);
    // Zooming out, a level stays down to its return.
    expect(nextLevel(1, 0.55)).toBe(1);
    expect(nextLevel(1, 0.48)).toBe(1);
    expect(nextLevel(1, 0.47)).toBe(0);
    expect(nextLevel(2, 1.0)).toBe(2);
    expect(nextLevel(2, 0.9)).toBe(1);
    // A jump crosses as many levels as it passes, both ways.
    expect(nextLevel(0, 1.4)).toBe(2);
    expect(nextLevel(2, 0.3)).toBe(0);
    // A map without a level yet takes the one its zoom calls for.
    expect(nextLevel(undefined, 0.55)).toBe(0);
    // The same zoom again changes nothing.
    for (const zoom of [0.3, 0.5, 0.7, 1, 1.2])
      for (const level of [0, 1, 2] as const)
        expect(nextLevel(nextLevel(level, zoom), zoom)).toBe(nextLevel(level, zoom));
  });

  it('draws bands only between different regions, carrying every interaction between them', async () => {
    const map = await layoutMap(whole, layout);
    const regionOf = (id: string) => map.cards.get(id)?.regionId;
    const bands = regionTraffic(whole.edges, regionOf);
    expect(bands.length).toBeGreaterThan(0);
    for (const band of bands) {
      expect(band.sourceId).not.toBe(band.targetId);
      expect(band.key).toBe(`region:${band.sourceId}→${band.targetId}`);
      for (const member of band.members) {
        expect(regionOf(member.sourceId)).toBe(band.sourceId);
        expect(regionOf(member.targetId)).toBe(band.targetId);
      }
      expect(band.count).toBe(
        band.members.reduce((sum, member) => sum + member.interactionIds.length, 0),
      );
    }
    const across = whole.edges.filter(
      (edge) => regionOf(edge.sourceId) !== regionOf(edge.targetId),
    );
    expect(bands.flatMap((band) => band.members)).toHaveLength(across.length);
  });

  it('places band labels clear of each other, or in their short form', async () => {
    const map = await layoutMap(whole, layout);
    const bands = regionTraffic(whole.edges, (id) => map.cards.get(id)?.regionId).map((band) => ({
      key: band.key,
      sourceId: band.sourceId,
      targetId: band.targetId,
      count: band.count,
      chars: 20,
    }));
    const text = () => ({ width: 200, height: 80 });
    for (const zoom of [0.42, 0.3, 0.2]) {
      const places = placeBandLabels(bands, map, zoom, text);
      expect(places.size).toBe(bands.length);
      const boxes = [...places.values()]
        .filter((place) => !place.compact)
        .map((place) => ({
          x: place.x - (20 * 7 + 34) / 2 / zoom,
          y: place.y - 16 / zoom,
          width: (20 * 7 + 34) / zoom,
          height: 42 / zoom,
        }));
      for (const [index, first] of boxes.entries())
        for (const second of boxes.slice(index + 1)) {
          const apart =
            first.x + first.width <= second.x ||
            second.x + second.width <= first.x ||
            first.y + first.height <= second.y ||
            second.y + second.height <= first.y;
          expect(apart, `at ${zoom}`).toBe(true);
        }
    }
  });

  describe('a crowded map', () => {
    const crowded = buildModel(
      generateDataset({ components: 120, interactions: 300, seed: 3, domains: 8 }),
    );
    const graph = buildGraph(
      { model: crowded, filter: {}, now: new Date('2026-10-11') },
      { perspective: 'logical' },
    );
    const mapped = layoutMap(graph, layout);
    const trafficOf = async () => {
      const map = await mapped;
      return { map, bands: regionTraffic(graph.edges, (id) => map.cards.get(id)?.regionId) };
    };

    it('joins the two directions between a pair of regions into one band', async () => {
      const { bands } = await trafficOf();
      const joined = joinDirections(bands);
      const pairs = new Set(bands.map((band) => [band.sourceId, band.targetId].sort().join('|')));
      expect(joined).toHaveLength(pairs.size);
      expect(joined.length).toBeLessThan(bands.length);
      const total = (items: typeof bands) => items.reduce((sum, band) => sum + band.count, 0);
      expect(total(joined)).toBe(total(bands));
      for (const band of joined) {
        const forth = bands.find(
          (b) => b.sourceId === band.sourceId && b.targetId === band.targetId,
        );
        const back = bands.find(
          (b) => b.sourceId === band.targetId && b.targetId === band.sourceId,
        );
        if (back && forth) {
          expect(band.key).toBe(`region:${band.sourceId}↔${band.targetId}`);
          expect(band.back).toBe(back.count);
          expect(forth.count).toBeGreaterThanOrEqual(back.count);
          expect(band.members).toHaveLength(forth.members.length + back.members.length);
        } else {
          expect(band).toBe(forth);
          expect(band.back).toBeUndefined();
        }
      }
    });

    it('outlines the regions with the heaviest band of each', async () => {
      const { map, bands } = await trafficOf();
      const joined = joinDirections(bands);
      const outline = outlineBands(joined);
      expect(outline.size).toBeGreaterThan(0);
      expect(outline.size).toBeLessThanOrEqual(map.regions.size);
      for (const region of map.regions.keys()) {
        const own = joined.filter((band) => band.sourceId === region || band.targetId === region);
        if (own.length === 0) continue;
        const heaviest = Math.max(...own.map((band) => band.count));
        expect(own.some((band) => outline.has(band.key) && band.count === heaviest)).toBe(true);
      }
    });

    it('keeps the labels of a region in focus toward the other ends of its bands', async () => {
      const { map, bands } = await trafficOf();
      const joined = joinDirections(bands);
      const focus = joined[0]?.sourceId ?? '';
      const own = joined.filter((band) => band.sourceId === focus || band.targetId === focus);
      const places = placeBandLabels(
        own.map((band) => ({ ...band, chars: 8 })),
        map,
        0.3,
        () => ({ width: 120, height: 40 }),
        focus,
      );
      const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        Math.hypot(a.x - b.x, a.y - b.y);
      let checked = 0;
      for (const band of own) {
        const place = places.get(band.key);
        const from = map.regions.get(band.sourceId);
        const to = map.regions.get(band.targetId);
        if (!place || place.compact || !from || !to) continue;
        const curve = arc(from, to, BAND_BEND);
        // A band too short for its label has it beside its middle instead.
        if (distance(curve.start, curve.end) * 0.3 < 8 * 7 + 34 + 40) continue;
        const [here, other] =
          band.sourceId === focus ? [curve.start, curve.end] : [curve.end, curve.start];
        expect(distance(place, other)).toBeLessThan(distance(place, here));
        checked += 1;
      }
      expect(checked).toBeGreaterThan(0);
    });
  });

  it('bends the two directions between a pair apart', () => {
    const a = { x: 0, y: 0, width: 100, height: 50 };
    const b = { x: 400, y: 0, width: 100, height: 50 };
    const there = arc(a, b);
    const back = arc(b, a);
    expect(Math.abs(there.middle.y - back.middle.y)).toBeGreaterThan(20);
  });

  it('centers a component page on its component within the zoom limits', () => {
    const focus = { x: 1000, y: 1000, width: 240, height: 164 };
    const far = { x: 4000, y: 1000, width: 240, height: 164 };
    const camera = focusCamera(focus, [far], { width: 1200, height: 800 }, { min: 0.8, max: 1.35 });
    expect(camera).toEqual({ x: 1120, y: 1082, zoom: 0.8 });
  });

  it('lists what a component offers and the data it uses or holds', () => {
    const offers = [...model.components.keys()].flatMap((id) => cardFacts(model, id).offers);
    const data = [...model.components.keys()].flatMap((id) => cardFacts(model, id).data);
    const holds = [...model.components.keys()].flatMap((id) => cardFacts(model, id).holds);
    expect(offers.length).toBeGreaterThan(0);
    expect(data.every((item) => /\((read|write|read-write)\)$/.test(item))).toBe(true);
    expect(holds.length).toBeGreaterThan(0);
  });
});

describe('an arc between two boxes', () => {
  const inside = (
    box: { x: number; y: number; width: number; height: number },
    x: number,
    y: number,
  ) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;

  it('does not hook back between a wide box and a narrow one beside it', () => {
    // A wide region with a narrow one close to its right, as on the grocery demo.
    const wide = { x: 0, y: 0, width: 400, height: 220 };
    const narrow = { x: 410, y: 0, width: 140, height: 220 };
    const curve = arc(wide, narrow);
    expect(inside(wide, curve.control.x, curve.control.y)).toBe(false);
    expect(inside(narrow, curve.control.x, curve.control.y)).toBe(false);
    // It leaves the wide box on the side that faces the narrow one, and moves on rightwards.
    expect(curve.start.x).toBeGreaterThanOrEqual(wide.x + wide.width);
    expect(curve.end.x).toBeLessThanOrEqual(narrow.x);
    for (const t of [0.25, 0.5, 0.75])
      expect(pointOn(curve, t).x).toBeGreaterThan(pointOn(curve, t - 0.25).x);
  });

  it('keeps its usual bend between boxes far apart', () => {
    const left = { x: 0, y: 0, width: 100, height: 60 };
    const right = { x: 400, y: 0, width: 100, height: 60 };
    const curve = arc(left, right);
    // The curve bends away from the straight line between the centers, and joins the borders.
    expect(Math.abs(curve.control.y - 30)).toBeGreaterThan(40);
    expect(curve.start.x).toBeGreaterThanOrEqual(100);
    expect(curve.end.x).toBeLessThanOrEqual(400);
  });
});

describe('the bend of an arc among other boxes', () => {
  const left = { x: 0, y: 0, width: 100, height: 60 };
  const right = { x: 500, y: 0, width: 100, height: 60 };
  const passesUnder = (bend: number, box: typeof left) => {
    const curve = arc(left, right, bend);
    return [0.25, 0.375, 0.5, 0.625, 0.75].some((t) => {
      const point = pointOn(curve, t);
      return (
        point.x > box.x &&
        point.x < box.x + box.width &&
        point.y > box.y &&
        point.y < box.y + box.height
      );
    });
  };

  it('stays as it is when nothing is in the way', () => {
    expect(clearBend(left, right, [left, right])).toBe(0.16);
  });

  it('bends further, the same way, to go around a box in its way', () => {
    // A box right where the usual curve passes.
    const usual = arc(left, right).middle;
    const blocker = { x: usual.x - 40, y: usual.y - 20, width: 80, height: 40 };
    expect(passesUnder(0.16, blocker)).toBe(true);
    const bend = clearBend(left, right, [left, right, blocker]);
    expect(bend).toBeGreaterThan(0.16);
    expect(passesUnder(bend, blocker)).toBe(false);
  });
});

describe('the labels of lines between cards', () => {
  it('keep clear of one another', () => {
    // Two lines that cross in the middle would put their labels on the same spot.
    const left = { x: 0, y: 270, width: 100, height: 60 };
    const right = { x: 500, y: 270, width: 100, height: 60 };
    const top = { x: 250, y: 0, width: 100, height: 60 };
    const bottom = { x: 250, y: 540, width: 100, height: 60 };
    const places = placeArcLabels(
      [
        { key: 'a', curve: arc(left, right, 0), chars: 20 },
        { key: 'b', curve: arc(top, bottom, 0), chars: 20 },
      ],
      [left, right, top, bottom],
      1,
    );
    const a = places.get('a');
    const b = places.get('b');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    if (!a || !b) return;
    // A label 20 characters wide is 166 wide and 40 high, hanging 16 above its point.
    const box = (point: { x: number; y: number }) => ({
      x: point.x - 83,
      y: point.y - 16,
      width: 166,
      height: 40,
    });
    const apart =
      box(a).x + 166 <= box(b).x ||
      box(b).x + 166 <= box(a).x ||
      box(a).y + 40 <= box(b).y ||
      box(b).y + 40 <= box(a).y;
    expect(apart).toBe(true);
  });
});
