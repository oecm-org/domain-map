import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  findStep,
  interactionStyle,
  picksTo,
  scenarios,
  stepFacts,
  targetLabel,
  validateText,
  walk,
  type Flow,
} from '../src/index.ts';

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

function flow(id: string): Flow {
  const found = model.flows.get(id);
  if (!found) throw new Error(`the demo has a flow '${id}'`);
  return found;
}

const topUp = flow('top-up');

describe('walk', () => {
  it('takes the usual way to a good end and runs subflows inline', () => {
    const { entries } = walk(model, topUp);
    expect(entries.at(-1)?.facts.outcome).toBe('success');
    expect(entries.at(-1)?.within).toEqual([]);
    expect(entries.some((entry) => entry.within.includes('Book a journal entry'))).toBe(true);
  });

  it('uses the step ID as the key of a step of the flow itself, so old addresses keep working', () => {
    const keys = walk(model, topUp).entries.map((entry) => entry.key);
    expect(keys.slice(0, 3)).toEqual(['request-top-up', 'check-token', 'route-top-up']);
  });

  it('keys a step inside an inlined subflow with the subflow step and its own ID', () => {
    const inner = walk(model, topUp).entries.filter((entry) => entry.within.length > 0);
    expect(inner.map((entry) => entry.key)).toEqual([
      'book-entry.receive-posting',
      'book-entry.check-balance',
      'book-entry.write-entry',
      'book-entry.entry-booked',
    ]);
    expect(inner[0]?.flowPath).toEqual(['top-up', 'book-journal-entry']);
  });

  it('gives every step on every way a unique key', () => {
    for (const item of model.flows.values()) {
      for (const scenario of scenarios(model, item)) {
        const keys = scenario.walk.entries.map((entry) => entry.key);
        expect(new Set(keys).size, `${item.id}: ${scenario.name}`).toBe(keys.length);
      }
    }
  });

  it('follows a picked failure path to its end', () => {
    const { entries } = walk(model, topUp, { 'charge-card': 1 });
    expect(entries.at(-1)?.facts.outcome).toBe('failure');
    expect(entries.at(-1)?.path.at(-1)).toBe('The provider stays unreachable');
  });

  it('tells choices and failure paths apart', () => {
    const kinds = Object.fromEntries(
      walk(model, topUp).decisions.map((decision) => [decision.key, decision.kind]),
    );
    expect(kinds).toMatchObject({
      'risk-decision': 'choice',
      'charge-card': 'failure',
      'await-payment-result': 'failure',
      'duplicate-check': 'choice',
    });
  });

  it('names the option each decision takes when nobody chose', () => {
    const usual = walk(model, topUp);
    for (const decision of usual.decisions)
      expect(decision.chosen, decision.key).toBe(decision.usual);
    const picked = walk(model, topUp, { 'risk-decision': 0 });
    expect(picked.decisions.find((item) => item.key === 'risk-decision')).toMatchObject({
      chosen: 0,
      usual: 1,
    });
    // Picking the usual options changes nothing.
    const same = Object.fromEntries(usual.decisions.map((item) => [item.key, item.usual]));
    expect(walk(model, topUp, same).entries.map((entry) => entry.key)).toEqual(
      usual.entries.map((entry) => entry.key),
    );
  });

  it('ignores picks that are not a whole number of an option', () => {
    const usual = walk(model, topUp).entries.map((entry) => entry.key);
    for (const pick of [-1, 0.5, Number.NaN]) {
      const keys = walk(model, topUp, { 'risk-decision': pick }).entries.map((entry) => entry.key);
      expect(keys, String(pick)).toEqual(usual);
    }
  });

  it('lets a wait belong to the component that sent the last request', () => {
    const wait = walk(model, topUp).entries.find((entry) => entry.step.type === 'wait');
    expect(wait?.facts.actor).toBe('transfer-service');
  });
});

describe('stepFacts', () => {
  it('turns the answer to a request around, from the receiver back to the sender', () => {
    const step = topUp.steps[0];
    if (!step || step.type !== 'interaction') throw new Error('the top-up starts with a request');
    const request = stepFacts(model, step);
    const answer = stepFacts(model, { ...step, leg: 'response' });
    expect(answer.from).toBe(request.to);
    expect(answer.to).toBe(request.from);
    expect(answer.response).toBe(true);
  });

  it('gives the protocol and the pattern of every interaction step', () => {
    for (const flow of model.flows.values()) {
      for (const entry of walk(model, flow).entries) {
        if (entry.step.type !== 'interaction') continue;
        const interaction = model.interactions.get(entry.step.interactionId);
        expect(entry.facts.protocol, entry.key).toBe(interaction?.protocol);
        expect(entry.facts.pattern, entry.key).toBe(interaction?.pattern);
        expect(entry.facts.synchronous, entry.key).toBe(
          interaction?.pattern === 'request-response' || interaction?.pattern === 'polling',
        );
      }
    }
  });

  it('lists the documented targets of an interaction and describes retries', () => {
    const charge = walk(model, topUp).entries.find((entry) => entry.key === 'charge-card');
    expect(charge?.facts.targets.length).toBeGreaterThan(0);
    expect(charge?.facts.retry).toBe('up to 3 attempts, exponential, starting at 1 second');
    expect(charge?.facts.failure).toBe('The provider stays unreachable');
  });
});

describe('scenarios', () => {
  it('ends every way through every flow with an end step of the flow itself', () => {
    for (const item of model.flows.values()) {
      for (const scenario of scenarios(model, item)) {
        const last = scenario.walk.entries.at(-1);
        expect(last?.step.type, `${item.id}: ${scenario.name}`).toBe('end');
        expect(last?.within, `${item.id}: ${scenario.name}`).toEqual([]);
      }
    }
  });

  it('names each choice branch and failure path as its own way, the usual one first', () => {
    const found = scenarios(model, topUp);
    expect(found).toHaveLength(6);
    expect(found[0]?.walk.entries.at(-1)?.facts.outcome).toBe('success');
    expect(found[0]?.picks).toBeDefined();
    expect(new Set(found.map((scenario) => scenario.name)).size).toBe(6);
    expect(found.map((scenario) => scenario.name)).toContain('Rejected by risk rules');
  });

  it('stops exploring ways at the limit', () => {
    expect(scenarios(model, topUp, { limit: 2 })).toHaveLength(2);
  });
});

describe('picksTo', () => {
  it('keeps the picks when the step is already on the way', () => {
    expect(picksTo(model, topUp, 'charge-card', { 'charge-card': 0 })).toEqual({
      'charge-card': 0,
    });
  });

  it('finds the picks that lead to a step on another branch', () => {
    const picks = picksTo(model, topUp, 'reject-top-up');
    expect(picks).toBeDefined();
    const keys = walk(model, topUp, picks).entries.map((entry) => entry.key);
    expect(keys).toContain('reject-top-up');
  });

  it('reaches a step behind a failure path', () => {
    const picks = picksTo(model, topUp, 'mark-charge-failed');
    expect(picks?.['charge-card']).toBe(1);
  });

  it('gives up on a step that no way reaches', () => {
    expect(picksTo(model, topUp, 'no-such-step')).toBeUndefined();
  });
});

describe('findStep', () => {
  it('finds a step of the flow, including steps in branches and failure paths', () => {
    expect(findStep(model, topUp, 'mark-charge-failed')?.flow.id).toBe('top-up');
  });

  it('finds a step by its key across subflows', () => {
    const found = findStep(model, topUp, 'book-entry.write-entry');
    expect(found?.step.id).toBe('write-entry');
    expect(found?.flow.id).toBe('book-journal-entry');
    expect(found?.flowPath).toEqual(['top-up', 'book-journal-entry']);
  });

  it('finds nothing for a key that does not lead through a subflow', () => {
    expect(findStep(model, topUp, 'charge-card.write-entry')).toBeUndefined();
    expect(findStep(model, topUp, 'book-entry.no-such-step')).toBeUndefined();
  });

  it('prefers a step whose ID contains the separator, for datasets that break the ID rules', () => {
    const odd: Flow = {
      id: 'odd',
      name: 'Odd',
      steps: [{ type: 'end', id: 'book-entry.write-entry', outcome: 'success' }],
    };
    expect(findStep(model, odd, 'book-entry.write-entry')?.flow.id).toBe('odd');
  });
});

describe('targetLabel and interactionStyle', () => {
  it('labels a documentation target by what locates it', () => {
    expect(targetLabel(model, { documentId: 'provider-api', operationId: 'createCharge' })).toBe(
      'createCharge',
    );
    expect(
      targetLabel(model, { documentId: 'provider-api', method: 'post', path: '/charges' }),
    ).toBe('POST /charges');
    expect(targetLabel(model, { documentId: 'wallet-funds-grpc', label: 'Reserve' })).toBe(
      'Reserve',
    );
  });

  it('tells calls, messages and data access apart', () => {
    const style = (id: string) => {
      const interaction = model.interactions.get(id);
      if (!interaction) throw new Error(`the demo has an interaction '${id}'`);
      return interactionStyle(model, interaction);
    };
    expect(style('gateway-routes-top-up')).toBe('call');
    expect(style('transfer-sends-postings')).toBe('message');
    expect(style('transfer-stores-records')).toBe('data');
  });
});
