import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, flattenSteps, validateText, type Flow } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { boxOf, layoutSwimlane, START } from '../src/flows/swimlane/layout.ts';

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

describe('the swimlane layout', () => {
  it('draws every step of every flow once, and starts with a start event', () => {
    for (const flow of flows) {
      const layout = layoutSwimlane(model, flow, 'component');
      const steps = layout.nodes.flatMap((node) =>
        node.stepId !== undefined && node.kind !== 'join' ? [node.stepId] : [],
      );
      expect(steps.sort(), flow.id).toEqual(
        flattenSteps(flow.steps)
          .map((entry) => entry.step.id)
          .sort(),
      );
      expect(layout.nodes[0]?.id).toBe(START);
    }
  });

  it('puts a request in the lane of the component that receives it', () => {
    const layout = layoutSwimlane(model, topUp, 'component');
    for (const node of layout.nodes) {
      const facts = node.facts;
      if (facts?.type !== 'interaction') continue;
      expect(node.lane, node.id).toBe(facts.to);
    }
  });

  it('puts a wait in the lane of the component that sent the last request', () => {
    for (const flow of flows) {
      const layout = layoutSwimlane(model, flow, 'component');
      for (const node of layout.nodes) {
        if (node.kind !== 'timer' || node.facts?.actor === undefined) continue;
        expect(node.lane, `${flow.id}: ${node.id}`).toBe(node.facts.actor);
      }
    }
    const waits = flows.flatMap((flow) =>
      layoutSwimlane(model, flow, 'component').nodes.filter((node) => node.kind === 'timer'),
    );
    expect(waits.length).toBeGreaterThan(0);
  });

  it('points every arrow to the right', () => {
    for (const flow of flows) {
      const layout = layoutSwimlane(model, flow, 'component');
      const byId = new Map(layout.nodes.map((node) => [node.id, node]));
      for (const edge of layout.edges) {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        expect(to?.rank ?? 0, `${flow.id}: ${edge.from} → ${edge.to}`).toBeGreaterThan(
          from?.rank ?? 0,
        );
        expect(to?.x ?? 0).toBeGreaterThan(from?.x ?? 0);
      }
    }
  });

  it('draws a subflow as one call node', () => {
    const layout = layoutSwimlane(model, topUp, 'component');
    const call = layout.nodes.find((node) => node.stepId === 'book-entry');
    expect(call?.kind).toBe('call');
    const subflow = model.flows.get(call?.facts?.subflowId ?? '');
    expect(subflow).toBeDefined();
    // None of the subflow's own steps is drawn inside this flow.
    const own = new Set(flattenSteps(topUp.steps).map((entry) => entry.step.id));
    const inner = flattenSteps(subflow?.steps ?? []).map((entry) => entry.step.id);
    for (const id of inner.filter((item) => !own.has(item)))
      expect(
        layout.nodes.some((node) => node.stepId === id),
        id,
      ).toBe(false);
  });

  it('marks failure paths and merges the lanes of a domain', () => {
    const byComponent = layoutSwimlane(model, topUp, 'component');
    const byDomain = layoutSwimlane(model, topUp, 'domain');
    expect(byComponent.edges.some((edge) => edge.failure)).toBe(true);
    expect(byDomain.lanes.length).toBeLessThan(byComponent.lanes.length);
    for (const node of byDomain.nodes) {
      const component = byComponent.nodes.find((item) => item.id === node.id);
      const domain = model.components.get(component?.lane ?? '')?.domainId ?? 'no-domain';
      if (component?.lane) expect(node.lane, node.id).toBe(domain);
    }
    for (const lane of byDomain.lanes) expect(lane.height).toBeGreaterThan(0);
  });

  it('never runs an arrow through a step other than its ends', () => {
    for (const flow of flows) {
      for (const mode of ['component', 'domain'] as const) {
        const layout = layoutSwimlane(model, flow, mode);
        for (const edge of layout.edges) {
          for (const node of layout.nodes) {
            if (node.id === edge.from || node.id === edge.to) continue;
            const box = boxOf(node);
            edge.points.slice(1).forEach((end, index) => {
              const start = edge.points[index] ?? end;
              const crosses =
                Math.max(start.x, end.x) > box.x + 1 &&
                Math.min(start.x, end.x) < box.x + box.width - 1 &&
                Math.max(start.y, end.y) > box.y + 1 &&
                Math.min(start.y, end.y) < box.y + box.height - 1;
              expect(
                crosses,
                `${flow.id} (${mode}): ${edge.from} → ${edge.to} over ${node.id}`,
              ).toBe(false);
            });
          }
        }
      }
    }
  });

  it('keeps nodes in their lanes and lanes apart', () => {
    const layout = layoutSwimlane(model, topUp, 'component');
    let bottom = 0;
    for (const lane of layout.lanes) {
      expect(lane.y).toBe(bottom);
      bottom += lane.height;
    }
    expect(layout.height).toBe(bottom);
    for (const node of layout.nodes) {
      const lane = layout.lanes.find((item) => item.id === node.lane);
      expect(node.y).toBeGreaterThan(lane?.y ?? 0);
      expect(node.y).toBeLessThan((lane?.y ?? 0) + (lane?.height ?? 0));
    }
  });
});
