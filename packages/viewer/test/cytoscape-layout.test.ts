import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText, type FilterContext } from '@domain-map/core';
import elkBundled from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { generateDataset } from '../../generator/src/generate.ts';
import { buildGraph } from '../src/graph/graph.ts';
import {
  centersFromElk,
  mapLayout,
  modeFor,
  NODE_HEIGHT,
  NODE_WIDTH,
  routesFromElk,
  segmentsFor,
  toElk,
} from '../src/graph/cytoscape/layout.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const context: FilterContext = { model: buildModel(demo), filter: {}, now: new Date('2026-10-11') };
const elk = new elkBundled.default();

describe('routes as segment edges', () => {
  it('expresses bends along and across the line between the node centers', () => {
    const segments = segmentsFor(
      [
        { x: 10, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 40 },
        { x: 90, y: 40 },
      ],
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    );
    expect(segments).toEqual({
      curve: 'segments',
      sourceEndpoint: '10px 0px',
      targetEndpoint: '-10px 40px',
      weights: [0.5, 0.5],
      distances: [0, 40],
    });
  });

  it('draws a route without bends as a straight edge', () => {
    expect(
      segmentsFor(
        [
          { x: 20, y: 5 },
          { x: 80, y: 5 },
        ],
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ),
    ).toMatchObject({ curve: 'straight', weights: [], distances: [] });
  });
});

describe('ELK layout', () => {
  it('places every component and routes every connection from its source', async () => {
    const graph = buildGraph(context, { perspective: 'deployment' });
    expect(modeFor(graph)).toBe('full');
    const result = await elk.layout(toElk(graph));
    const centers = centersFromElk(result);
    const routes = routesFromElk(result);
    expect([...centers.keys()].sort()).toEqual(graph.nodes.map((node) => node.id).sort());
    for (const edge of graph.edges) {
      const route = routes.get(edge.key);
      const source = centers.get(edge.sourceId);
      expect(route?.length, edge.key).toBeGreaterThanOrEqual(2);
      const start = route?.[0];
      if (!start || !source) continue;
      expect(Math.abs(start.x - source.x), edge.key).toBeLessThanOrEqual(NODE_WIDTH / 2 + 1);
      expect(Math.abs(start.y - source.y), edge.key).toBeLessThanOrEqual(NODE_HEIGHT / 2 + 1);
    }
  });
});

describe('map of a large graph', () => {
  it('gives every component its own place', () => {
    const large = generateDataset({ components: 600, interactions: 3000, seed: 7 });
    const graph = buildGraph(
      { model: buildModel(large), filter: {}, now: new Date('2026-10-11') },
      { perspective: 'logical' },
    );
    expect(modeFor(graph)).toBe('map');
    const { centers: placed, boxes } = mapLayout(graph);
    const centers = [...placed.values()];
    expect(boxes.size).toBeGreaterThan(0);
    expect(centers).toHaveLength(graph.nodes.length);
    const taken = new Set(centers.map((center) => `${center.x},${center.y}`));
    expect(taken.size).toBe(centers.length);
  });
});
