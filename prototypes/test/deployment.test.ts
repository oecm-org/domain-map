import { describe, expect, test } from 'vitest';
import {
  crossings,
  hostingOf,
  matrix,
  placement,
  resourceTree,
  runsIn,
  siteOf,
  type ResourceNode,
} from '../shared/deployment.ts';

const ids = (nodes: ResourceNode[]): string[] =>
  nodes.flatMap((node) => [node.resource.id, ...ids(node.children)]);

describe('where the demo runs', () => {
  test('a component runs in the cloud, in the data center, outside or nowhere recorded', () => {
    expect(siteOf('wallet-service', 'production')).toBe('cloud');
    expect(siteOf('ledger-service', 'production')).toBe('datacenter');
    expect(siteOf('payment-provider', 'production')).toBe('outside');
    expect(siteOf('ledger-postings', 'production')).toBe('unplaced');
  });

  test('each environment has its own placement', () => {
    expect(placement('wallet-service', 'production')?.resource.id).toBe('payments-namespace');
    expect(placement('wallet-service', 'staging')?.resource.id).toBe('staging-namespace');
    expect(placement('wallet-db', 'staging')).toBeUndefined();
  });

  test('the hosting follows the kind of resource', () => {
    expect(hostingOf('transfer-service', 'production')).toBe('kubernetes');
    expect(hostingOf('notification-function', 'production')).toBe('managed');
    expect(hostingOf('reconciliation-job', 'production')).toBe('machine');
  });

  test("an environment's tree leaves out the other environment's resources", () => {
    const staging = ids(resourceTree('staging'));
    expect(staging).toContain('staging-cluster');
    expect(staging).not.toContain('wallet-cluster');
    expect(staging).toContain('main-datacenter');
  });

  test('a component without a place takes part where a placed one talks to it', () => {
    expect(runsIn('api-gateway', 'staging')).toBe(false);
    expect(runsIn('payment-sandbox', 'staging')).toBe(true);
    expect(runsIn('payment-provider', 'staging')).toBe(false);
    expect(runsIn('ledger-postings', 'staging')).toBe(true);
  });

  test('crossings follow the interactions of the environment', () => {
    const production = crossings('production').map((item) => item.interaction.id);
    const staging = crossings('staging').map((item) => item.interaction.id);
    expect(production).toContain('transfer-charges-card');
    expect(production).not.toContain('transfer-charges-sandbox');
    expect(staging).toContain('transfer-charges-sandbox');
  });

  test('the matrix names what differs between the environments', () => {
    const rows = new Map(matrix().map((row) => [row.componentId, row]));
    expect(rows.get('wallet-db')?.notes).toContain('Runs only in production.');
    expect(rows.get('transfer-service')?.notes.join(' ')).toContain('Only in staging');
    expect(rows.get('ledger-postings')?.notes).toContain(
      'The dataset records no place where it runs.',
    );
  });
});
