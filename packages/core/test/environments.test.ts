import { describe, expect, it } from 'vitest';
import {
  buildModel,
  componentMatches,
  environmentsOf,
  existsIn,
  flattenSteps,
  flowInEnvironment,
  inSomeEnvironments,
  interactionMatches,
  scenarios,
  validateDataset,
  walk,
  type Dataset,
  type Flow,
} from '../src/index.ts';

const dataset: Dataset = {
  specVersion: '0.8',
  dataset: { id: 'shop', name: 'Shop' },
  environments: [
    { id: 'production', name: 'Production' },
    { id: 'staging', name: 'Staging' },
    { id: 'test', name: 'Test' },
  ],
  components: [
    { id: 'shop', name: 'Shop', kind: 'service' },
    {
      id: 'provider',
      name: 'Payment provider',
      kind: 'external-system',
      environmentIds: ['production'],
    },
    {
      id: 'sandbox',
      name: 'Payment sandbox',
      kind: 'external-system',
      exceptEnvironmentIds: ['production'],
    },
    { id: 'fraud', name: 'Fraud check', kind: 'service', exceptEnvironmentIds: ['test'] },
  ],
  interactions: [
    {
      id: 'charge',
      sourceId: 'shop',
      targetId: 'provider',
      protocol: 'http',
      pattern: 'request-response',
      environmentIds: ['production'],
    },
    {
      id: 'charge-sandbox',
      sourceId: 'shop',
      targetId: 'sandbox',
      protocol: 'http',
      pattern: 'request-response',
      exceptEnvironmentIds: ['production'],
    },
    {
      id: 'check',
      sourceId: 'shop',
      targetId: 'fraud',
      protocol: 'http',
      pattern: 'request-response',
      exceptEnvironmentIds: ['test'],
    },
  ],
  flows: [
    {
      id: 'pay',
      name: 'Pay for an order',
      steps: [
        {
          type: 'interaction',
          id: 'check-fraud',
          interactionId: 'check',
          exceptEnvironmentIds: ['test'],
        },
        {
          type: 'interaction',
          id: 'charge-card',
          interactionId: 'charge',
          environmentIds: ['production'],
        },
        {
          type: 'interaction',
          id: 'charge-sandbox',
          interactionId: 'charge-sandbox',
          exceptEnvironmentIds: ['production'],
        },
        { type: 'subflow', id: 'confirm', flowId: 'confirm' },
        { type: 'end', id: 'paid', outcome: 'success' },
      ],
    },
    {
      id: 'confirm',
      name: 'Confirm the order',
      steps: [
        { type: 'action', id: 'record', componentId: 'shop', description: 'Records the order.' },
        {
          type: 'action',
          id: 'audit',
          componentId: 'shop',
          description: 'Writes the audit trail.',
          exceptEnvironmentIds: ['test'],
        },
      ],
    },
  ],
};
const model = buildModel(dataset);
const pay = model.flows.get('pay') as Flow;
const context = (environmentId?: string) => ({
  model,
  filter: environmentId ? { environmentId } : {},
  now: new Date('2026-10-22'),
});
const keys = (environmentId?: string) =>
  walk(model, pay, {}, environmentId ? { environmentId } : {}).entries.map((entry) => entry.key);

describe('where an element exists', () => {
  it('is every environment, unless it says only some or all but some', () => {
    const component = (id: string) => model.components.get(id) ?? {};
    expect(environmentsOf(model, component('shop'))).toEqual(['production', 'staging', 'test']);
    expect(environmentsOf(model, component('provider'))).toEqual(['production']);
    expect(environmentsOf(model, component('sandbox'))).toEqual(['staging', 'test']);
    expect(inSomeEnvironments(model, component('shop'))).toBe(false);
    expect(inSomeEnvironments(model, component('fraud'))).toBe(true);
    expect(existsIn(component('fraud'), undefined)).toBe(true);
  });

  it('narrows the components and interactions of an environment', () => {
    const components = (environmentId?: string) =>
      [...model.components.values()]
        .filter((item) => componentMatches(item, context(environmentId)))
        .map((item) => item.id);
    expect(components()).toEqual(['shop', 'provider', 'sandbox', 'fraud']);
    expect(components('production')).toEqual(['shop', 'provider', 'fraud']);
    expect(components('test')).toEqual(['shop', 'sandbox']);
    const interactions = [...model.interactions.values()]
      .filter((item) => interactionMatches(item, context('staging')))
      .map((item) => item.id);
    expect(interactions).toEqual(['charge-sandbox', 'check']);
  });
});

describe('a flow in an environment', () => {
  it('leaves out the steps that do not exist there, in its subflows too', () => {
    expect(keys()).toEqual([
      'check-fraud',
      'charge-card',
      'charge-sandbox',
      'confirm',
      'confirm.record',
      'confirm.audit',
      'paid',
    ]);
    expect(keys('production')).toEqual([
      'check-fraud',
      'charge-card',
      'confirm',
      'confirm.record',
      'confirm.audit',
      'paid',
    ]);
    expect(keys('test')).toEqual(['charge-sandbox', 'confirm', 'confirm.record', 'paid']);
    expect(scenarios(model, pay, { environmentId: 'test' })[0]?.walk.entries).toHaveLength(4);
  });

  it('is the flow without those steps', () => {
    const steps = (environmentId?: string) =>
      flattenSteps(flowInEnvironment(pay, environmentId).steps).map(({ step }) => step.id);
    expect(steps()).toEqual(['check-fraud', 'charge-card', 'charge-sandbox', 'confirm', 'paid']);
    expect(steps('staging')).toEqual(['check-fraud', 'charge-sandbox', 'confirm', 'paid']);
  });

  it('starts a phase with its next step when its first one does not happen', () => {
    const phased: Flow = {
      ...pay,
      phases: [
        { id: 'checks', name: 'Checks', startStepId: 'check-fraud' },
        { id: 'charge', name: 'Charge', startStepId: 'charge-card' },
        { id: 'close', name: 'Close', startStepId: 'confirm' },
      ],
    };
    const starts = (environmentId?: string) =>
      flowInEnvironment(phased, environmentId).phases?.map((phase) => phase.startStepId);
    expect(starts()).toEqual(['check-fraud', 'charge-card', 'confirm']);
    expect(starts('production')).toEqual(['check-fraud', 'charge-card', 'confirm']);
    expect(starts('staging')).toEqual(['check-fraud', 'charge-sandbox', 'confirm']);
    // In test the checks do not happen: the charge starts the flow, and the checks go.
    expect(starts('test')).toEqual(['charge-sandbox', 'confirm']);
  });

  it('holds together in every environment, as the validator finds', () => {
    expect(validateDataset(dataset).diagnostics).toEqual([]);
  });
});
