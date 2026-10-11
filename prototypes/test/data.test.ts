import { describe, expect, test } from 'vitest';
import { access, entity, entityReach, flowAccess, links, store } from '../shared/entities.ts';

describe('describes the data structures of the demo', () => {
  test('fields keep the order of the first snapshot and know their keys', () => {
    const transfers = entity('transfers-table');
    expect(transfers?.qualifiedName).toBe('payments.transfers');
    expect(transfers?.fields.map((field) => field.name).slice(0, 3)).toEqual([
      'movement_id',
      'kind',
      'status',
    ]);
    const id = transfers?.fields.find((field) => field.name === 'movement_id');
    expect(id?.primary).toBe(true);
    const key = transfers?.fields.find((field) => field.name === 'idempotency_key');
    expect(key?.unique).toBe(true);
    const from = transfers?.fields.find((field) => field.name === 'from_wallet_id');
    expect(from?.pointsTo).toEqual({
      entityId: 'wallets-table',
      field: 'wallet_id',
      enforced: true,
    });
  });

  test('a field missing from the production export is marked, with what else differs', () => {
    const balances = entity('balances-table');
    const version = balances?.fields.find((field) => field.name === 'version');
    expect(version?.differences).toEqual([
      { snapshotId: 'wallet-store-production-export', text: 'missing here' },
    ]);
    const transfers = entity('transfers-table');
    const production = transfers?.differences.find(
      (item) => item.snapshotId === 'wallet-store-production-export',
    );
    expect(production?.items).toContain('Extra index transfers_recent');
    expect(production?.items).toContain('No foreign key from_wallet_id → wallets.wallet_id');
  });

  test('an entity that a snapshot leaves out is not described there', () => {
    expect(entity('top-ups-table')?.describedIn).toEqual(['wallet-store-migrations']);
  });

  test('links tell enforced keys from inferred relations across stores', () => {
    const journal = links.find(
      (link) =>
        link.fromEntityId === 'journal-entries-table' && link.toEntityId === 'transfers-table',
    );
    expect(journal).toMatchObject({ enforced: false, crossStore: true, basis: 'inferred' });
    const balance = links.find(
      (link) => link.fromEntityId === 'balances-table' && link.toEntityId === 'wallets-table',
    );
    expect(balance).toMatchObject({ enforced: true, cardinality: 'one-to-one' });
    expect(entity('wallets-table')?.linkedFrom.length).toBeGreaterThanOrEqual(4);
  });

  test('who reads and writes each entity, with the flows that do it', () => {
    const ledger = entity('journal-entries-table');
    expect(ledger?.access.map((item) => [item.componentId, item.mode])).toEqual([
      ['ledger-service', 'write'],
      ['reconciliation-job', 'read'],
    ]);
    const writer = ledger?.access[0];
    expect(writer?.flows.some((flow) => flow.id === 'top-up' && flow.via)).toBe(true);
    expect(access.filter((item) => item.componentId === 'wallet-service')).toHaveLength(2);
  });

  test('the next ring out reaches an entity through its readers and writers', () => {
    const reach = entityReach('balances-table');
    const transfer = reach.find((item) => item.componentId === 'transfer-service');
    expect(transfer?.through).toEqual(['wallet-service']);
    expect(reach.some((item) => item.componentId === 'wallet-db')).toBe(false);
    // The ledger service gets its postings over a channel, so the sender counts.
    const journal = entityReach('journal-entries-table');
    expect(journal.map((item) => item.componentId)).toContain('transfer-service');
    expect(journal.map((item) => item.componentId)).not.toContain('ledger-postings');
  });

  test('flows read and write tables directly or through a subflow', () => {
    const topUp = flowAccess.filter((cell) => cell.flowId === 'top-up');
    expect(topUp.find((cell) => cell.entityId === 'transfers-table')?.mode).toBe('read-write');
    expect(topUp.find((cell) => cell.entityId === 'journal-entries-table')?.via).toBe(
      'Book a journal entry',
    );
  });

  test('a store lists its namespaces and its users', () => {
    const wallet = store('wallet-store');
    expect(wallet?.namespaces.map((item) => item.name)).toEqual(['wallet', 'payments']);
    expect(wallet?.users.map((item) => item.componentId)).toEqual([
      'wallet-service',
      'transfer-service',
    ]);
    expect(wallet?.snapshots.map((item) => item.label)).toEqual([
      'Migrations',
      'Production export',
    ]);
  });
});
