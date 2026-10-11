import { describe, expect, test } from 'vitest';
import { flows, scenarios, stepFacts, walk } from '../shared/flows.ts';
import { model } from '../shared/data.ts';

const topUp = model.flows.get('top-up');

describe('walks through the demo flows', () => {
  test('the usual way through a flow ends well and runs its subflows inline', () => {
    if (!topUp) throw new Error('The demo has a top-up flow');
    const { entries } = walk(topUp);
    expect(entries.at(-1)?.facts.outcome).toBe('success');
    expect(entries.at(-1)?.within).toEqual([]);
    expect(entries.some((entry) => entry.within.includes('Book a journal entry'))).toBe(true);
  });

  test('every way through every flow ends with an end step of the flow itself', () => {
    for (const flow of flows) {
      for (const scenario of scenarios(flow)) {
        const last = scenario.walk.entries.at(-1);
        expect(last?.step.type, `${flow.id}: ${scenario.name}`).toBe('end');
        expect(last?.within, `${flow.id}: ${scenario.name}`).toEqual([]);
      }
    }
  });

  test('each choice branch and failure path gives its own named way, the usual one first', () => {
    if (!topUp) throw new Error('The demo has a top-up flow');
    const found = scenarios(topUp);
    expect(found).toHaveLength(6);
    expect(found[0]?.walk.entries.at(-1)?.facts.outcome).toBe('success');
    expect(new Set(found.map((scenario) => scenario.name)).size).toBe(6);
    expect(found.map((scenario) => scenario.name)).toContain('Rejected by risk rules');
  });

  test('a picked failure path is followed to its end', () => {
    if (!topUp) throw new Error('The demo has a top-up flow');
    const { entries } = walk(topUp, { 'charge-card': 1 });
    expect(entries.at(-1)?.facts.outcome).toBe('failure');
    expect(entries.at(-1)?.path.at(-1)).toBe('The provider stays unreachable');
  });

  test('the answer to a request runs from the receiver back to the sender', () => {
    const step = topUp?.steps[0];
    if (!step || step.type !== 'interaction') throw new Error('The top-up starts with a request');
    const request = stepFacts(step);
    const answer = stepFacts({ ...step, leg: 'response' });
    expect(answer.from).toBe(request.to);
    expect(answer.to).toBe(request.from);
    expect(answer.response).toBe(true);
  });

  test('a wait belongs to the component that sent the last request', () => {
    if (!topUp) throw new Error('The demo has a top-up flow');
    const wait = walk(topUp).entries.find((entry) => entry.step.type === 'wait');
    expect(wait?.facts.actor).toBe('transfer-service');
  });
});
