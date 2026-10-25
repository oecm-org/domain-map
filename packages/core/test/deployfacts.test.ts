import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  boundaryOf,
  buildModel,
  componentPlaces,
  describeDeployment,
  placementLabel,
  validateText,
  type Dataset,
  type DeploymentResourceNode,
} from '../src/index.ts';

const source = readFileSync(
  join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
  'utf8',
);
const demo = validateText(source).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const facts = describeDeployment(buildModel(demo));

const ids = (nodes: readonly DeploymentResourceNode[]): string[] =>
  nodes.flatMap((node) => [node.resource.id, ...ids(node.children)]);

describe('where the demo runs', () => {
  test('a component runs in the cloud, on-premise, outside or nowhere recorded', () => {
    expect(facts.site('wallet-service', 'production')).toBe('cloud');
    expect(facts.site('ledger-service', 'production')).toBe('datacenter');
    expect(facts.site('payment-provider', 'production')).toBe('outside');
    expect(facts.site('ledger-postings', 'production')).toBe('unplaced');
  });

  test('each environment has its own placement', () => {
    const production = facts.environment('production').placements;
    const staging = facts.environment('staging').placements;
    expect(production.get('wallet-service')?.resource.id).toBe('payments-namespace');
    expect(staging.get('wallet-service')?.resource.id).toBe('staging-namespace');
    expect(staging.get('wallet-db')).toBeUndefined();
    expect(placementLabel(production.get('wallet-service'))).toBe('payments · Wallet cluster');
  });

  test('an unknown or missing environment means the first one', () => {
    expect(facts.environment(undefined).environment?.id).toBe('production');
    expect(facts.environment('nonsense').environment?.id).toBe('production');
  });

  test('the hosting follows the kind of resource', () => {
    expect(facts.hosting('transfer-service', 'production')).toBe('cluster');
    expect(facts.hosting('notification-function', 'production')).toBe('managed');
    expect(facts.hosting('reconciliation-job', 'production')).toBe('machine');
    expect(facts.hosting('payment-provider', 'production')).toBe('outside');
    expect(facts.hosting('ledger-postings', 'production')).toBe('unplaced');
  });

  test("an environment's tree leaves out the other environment's resources", () => {
    const staging = ids(facts.environment('staging').tree);
    expect(staging).toContain('staging-cluster');
    expect(staging).not.toContain('wallet-cluster');
    expect(staging).toContain('main-datacenter');
    expect(facts.resourceEnvironment('payments-namespace')).toBe('production');
    expect(facts.resourceEnvironment('wallet-network')).toBeUndefined();
  });

  test('a component without a place takes part where a placed one talks to it', () => {
    const staging = facts.environment('staging').running;
    expect(staging.has('api-gateway')).toBe(false);
    expect(staging.has('payment-sandbox')).toBe(true);
    expect(staging.has('payment-provider')).toBe(false);
    expect(staging.has('ledger-postings')).toBe(true);
  });

  test('crossings follow the interactions of the environment', () => {
    const production = facts.environment('production').crossings;
    const staging = facts.environment('staging').crossings.map((item) => item.interaction.id);
    expect(production.map((item) => item.interaction.id)).toContain('transfer-charges-card');
    expect(production.map((item) => item.interaction.id)).not.toContain('transfer-charges-sandbox');
    expect(staging).toContain('transfer-charges-sandbox');
    const card = production.find((item) => item.interaction.id === 'transfer-charges-card');
    expect(card && boundaryOf(card)).toBe('Cloud ↔ Outside systems');
  });

  test('the rows name what differs between the environments', () => {
    const rows = new Map(facts.rows().map((row) => [row.componentId, row]));
    expect(rows.get('wallet-db')?.notes).toContain('Runs only in production.');
    expect(rows.get('transfer-service')?.notes.join(' ')).toContain('Only in staging');
    expect(rows.get('ledger-postings')?.notes).toContain(
      'The dataset records no place where it runs.',
    );
    expect(rows.size).toBe(demo.components?.length);
  });

  test('a network with nothing in it links places', () => {
    expect(facts.links.map((item) => item.id)).toEqual(['vpn-to-datacenter']);
  });
});

describe('deployment without environments', () => {
  test('every deployment counts, and every interaction', () => {
    const dataset: Dataset = {
      specVersion: '0.7',
      dataset: { id: 'tiny', name: 'Tiny' },
      components: [
        { id: 'app', name: 'App', kind: 'service' },
        { id: 'partner', name: 'Partner', kind: 'external-system' },
      ],
      deploymentResources: [
        { id: 'room', name: 'Server room', kind: 'datacenter', provider: 'on-premise' },
        { id: 'box', name: 'Box', kind: 'host', parentId: 'room' },
      ],
      deployments: [{ id: 'app-box', componentId: 'app', resourceId: 'box' }],
      interactions: [
        {
          id: 'app-calls-partner',
          sourceId: 'app',
          targetId: 'partner',
          protocol: 'http',
          pattern: 'request-response',
        },
      ],
    };
    const tiny = describeDeployment(buildModel(dataset));
    const only = tiny.environment(undefined);
    expect(only.environment).toBeUndefined();
    expect(only.running).toEqual(new Set(['app', 'partner']));
    expect(only.crossings.map((item) => boundaryOf(item))).toEqual([
      'On-premise ↔ Outside systems',
    ]);
    expect(tiny.hosting('app', undefined)).toBe('machine');
    expect(tiny.rows().map((row) => row.notes)).toEqual([[], ['Outside: run by someone else.']]);
  });
});

describe('the places a component runs in', () => {
  const model = buildModel({
    specVersion: '0.7',
    dataset: { id: 'places', name: 'Places' },
    environments: [
      { id: 'production', name: 'Production' },
      { id: 'staging', name: 'Staging' },
    ],
    components: [
      { id: 'reports', name: 'Reports', kind: 'job' },
      { id: 'shop', name: 'Shop', kind: 'service' },
      { id: 'provider', name: 'Provider', kind: 'external-system' },
    ],
    deploymentResources: [
      { id: 'hall', name: 'Server hall', kind: 'datacenter', provider: 'on-premise' },
      { id: 'account', name: 'Cloud account', kind: 'cloud-account', provider: 'aws' },
    ],
    deployments: [
      {
        id: 'reports-production',
        componentId: 'reports',
        resourceId: 'hall',
        environmentId: 'production',
      },
      {
        id: 'reports-staging',
        componentId: 'reports',
        resourceId: 'account',
        environmentId: 'staging',
      },
      { id: 'shop-everywhere', componentId: 'shop', resourceId: 'account' },
    ],
  } as Dataset);

  test('are one place in every environment, or each place with its environments', () => {
    expect(componentPlaces(model, 'shop')).toEqual([
      { site: 'cloud', provider: 'aws', environmentIds: ['production', 'staging'] },
    ]);
    expect(componentPlaces(model, 'reports')).toEqual([
      { site: 'datacenter', environmentIds: ['production'] },
      { site: 'cloud', provider: 'aws', environmentIds: ['staging'] },
    ]);
  });

  test('are the place of the environment chosen, and none for an outside system', () => {
    expect(componentPlaces(model, 'reports', 'staging')).toEqual([
      { site: 'cloud', provider: 'aws', environmentIds: ['staging'] },
    ]);
    expect(componentPlaces(model, 'provider')).toEqual([]);
  });
});
