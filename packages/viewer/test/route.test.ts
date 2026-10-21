import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, scenarios, validateText, walk, type Flow } from '@domain-map/core';
import elkBundled from 'elkjs/lib/elk.bundled.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { layoutMap, overlaps, type MapLayout } from '../src/diagram/map/layout.ts';
import type { Box } from '../src/diagram/paths.ts';
import { flowComponents, flowLayout } from '../src/flows/route/compact.ts';
import { frameCards, placesOf } from '../src/flows/route/places.ts';
import { formatWay, parseWay, routeWalk } from '../src/flows/route/way.ts';
import { buildGraph } from '../src/graph/graph.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);
const flows = [...model.flows.values()];
const topUp = model.flows.get('top-up') as Flow;
const keysOf = (value: { entries: readonly { key: string }[] }) =>
  value.entries.map((entry) => entry.key);

describe('the way in the address', () => {
  it('reads choices by step key, subflows included, and leaves out anything else', () => {
    expect(parseWay('risk-decision.0_book-entry.write-entry.1')).toEqual({
      'risk-decision': 0,
      'book-entry.write-entry': 1,
    });
    for (const text of ['', '.1', 'risk-decision', 'risk-decision.x', 'risk-decision.1000'])
      expect(parseWay(text), text).toEqual({});
    const odd = parseWay('__proto__.1_constructor.2_Risk.1');
    expect(Object.keys(odd)).toEqual(['constructor']);
    expect(Object.getPrototypeOf(odd)).toBe(Object.prototype);
  });

  it('names only the choices that differ from the usual way', () => {
    expect(formatWay(walk(model, topUp))).toBeUndefined();
    expect(formatWay(walk(model, topUp, { 'risk-decision': 1, 'charge-card': 1 }))).toBe(
      'charge-card.1',
    );
  });

  it('leads back to the same walk for every way through every flow', () => {
    for (const flow of flows) {
      for (const way of scenarios(model, flow)) {
        const again = walk(model, flow, parseWay(formatWay(way.walk)));
        expect(keysOf(again), `${flow.id}: ${way.name}`).toEqual(keysOf(way.walk));
      }
    }
  });
});

describe('the walk of the route', () => {
  it('goes the way to a selected step that the address does not lead to', () => {
    for (const flow of flows) {
      const usual = new Set(keysOf(walk(model, flow)));
      for (const way of scenarios(model, flow)) {
        for (const key of keysOf(way.walk).filter((item) => !usual.has(item))) {
          expect(keysOf(routeWalk(model, flow, {}, key)), `${flow.id}: ${key}`).toContain(key);
        }
      }
    }
  });

  it('keeps the choices of the address where the selected step allows them', () => {
    const declined = routeWalk(model, topUp, { way: 'duplicate-check.1' }, 'charge-card');
    expect(formatWay(declined)).toBe('duplicate-check.1');
  });

  it('is the same walk for every step on one way', () => {
    const first = routeWalk(model, topUp, {}, 'request-top-up');
    expect(routeWalk(model, topUp, {}, 'charge-card')).toBe(first);
    expect(routeWalk(model, topUp, {}, undefined)).toBe(first);
  });
});

describe('the places of a route', () => {
  let layout: MapLayout;
  beforeAll(async () => {
    const elk = new elkBundled.default();
    const graph = buildGraph(
      { model, filter: {}, now: new Date('2026-10-14') },
      { perspective: 'logical' },
    );
    layout = await layoutMap(graph, (input) => elk.layout(input));
  });

  it('places every step of every way through every flow', () => {
    for (const flow of flows) {
      for (const way of scenarios(model, flow)) {
        const places = placesOf(layout, way.walk);
        expect(
          places.map((place) => place.key),
          `${flow.id}: ${way.name}`,
        ).toEqual(keysOf(way.walk));
        places.forEach((place, index) => expect(place.number).toBe(index + 1));
      }
    }
  });

  it('draws a step between two components as an arc, and other steps on a card', () => {
    const places = placesOf(layout, walk(model, topUp));
    const charge = places.find((place) => place.key === 'charge-card');
    expect(charge?.curve).toBeDefined();
    expect(charge?.cards).toEqual(['transfer-service', 'payment-provider']);
    const work = places.find((place) => place.key === 'book-entry.check-balance');
    expect(work?.curve).toBeUndefined();
    expect(work?.cardId).toBe('ledger-service');
    // A decision is marked where the flow is: at the component the last step reached.
    const decision = places.find((place) => place.key === 'duplicate-check');
    expect(decision?.cardId).toBe('transfer-service');
  });

  it('bends repeated steps between the same two components apart', () => {
    const places = placesOf(layout, walk(model, topUp));
    const pairs = new Map<string, string[]>();
    for (const place of places) {
      if (!place.curve) continue;
      const pair = place.cards.join('>');
      pairs.set(pair, [...(pairs.get(pair) ?? []), place.curve.path]);
    }
    const repeated = [...pairs.values()].filter((paths) => paths.length > 1);
    expect(repeated.length).toBeGreaterThan(0);
    for (const paths of repeated) expect(new Set(paths).size).toBe(paths.length);
  });

  it('frames cards above the caption', () => {
    const pane = { width: 900, height: 600 };
    const free = frameCards(layout, ['transfer-service'], pane, 0, { min: 0.66, max: 0.95 });
    const covered = frameCards(layout, ['transfer-service'], pane, 160, { min: 0.66, max: 0.95 });
    if (!free || !covered) throw new Error('the card must be on the map');
    // The card's middle is shown halfway between the top and the caption.
    expect((covered.y - free.y) * covered.zoom).toBeCloseTo(80);
    expect(
      frameCards(layout, ['no-such-component'], pane, 0, { min: 0.5, max: 1 }),
    ).toBeUndefined();
  });
});

describe('the map of only the flow', () => {
  const contains = (outer: Box, inner: Box) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height;

  it('holds the components of every way, in the order the flow first reaches them', () => {
    const order = flowComponents(model, topUp);
    expect(order[0]).toBe('web-wallet');
    const everyWay = new Set(
      scenarios(model, topUp).flatMap((way) =>
        way.walk.entries.flatMap(({ facts }) =>
          [facts.from, facts.actor, facts.to].filter((id) => id !== undefined),
        ),
      ),
    );
    expect(new Set(order)).toEqual(everyWay);
    expect(new Set(order).size).toBe(order.length);
  });

  it('places each domain in the order the flow reaches it, its cards inside it, none overlapping', () => {
    for (const flow of flows) {
      const layout = flowLayout(model, flow);
      const order = flowComponents(model, flow);
      expect([...layout.cards.keys()].sort(), flow.id).toEqual([...order].sort());
      const cards = [...layout.cards.values()];
      for (const card of cards) {
        const region = layout.regions.get(card.regionId);
        if (!region) throw new Error(`${flow.id}: ${card.id} has no region`);
        expect(contains(region, card), `${flow.id}: ${card.id}`).toBe(true);
        for (const other of cards)
          if (other !== card) expect(overlaps(card, other), `${card.id}, ${other.id}`).toBe(false);
      }
      // Reading the rows from left to right meets the domains as the flow does.
      const regions = [...layout.regions.values()];
      const reading = [...regions].sort((a, b) => a.y - b.y || a.x - b.x).map((item) => item.id);
      const reached = [...new Set(order.map((id) => layout.cards.get(id)?.regionId ?? ''))];
      expect(reading, flow.id).toEqual(reached);
    }
  });
});
