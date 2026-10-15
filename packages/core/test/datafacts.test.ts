import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  allDataAccess,
  allDataLinks,
  buildModel,
  describeEntity,
  describeStore,
  entityReach,
  flowDataAccess,
  flowsUsing,
  validateText,
  type Dataset,
  type EntityReference,
  type EntityStructure,
} from '../src/index.ts';

const source = readFileSync(
  join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
  'utf8',
);
const demo = validateText(source).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);
const entity = (id: string) => describeEntity(model, id);
const store = (id: string) => describeStore(model, id);
const links = allDataLinks(model);
const access = allDataAccess(model);
const flowAccess = flowDataAccess(model);

const MIGRATIONS = 'wallet-store-migrations';
const PRODUCTION = 'wallet-store-production-export';

/** The demo as a model after a change, for cases that the demo itself does not contain. */
function changedDemo(change: (dataset: Dataset) => void) {
  const result = validateText(source);
  if (!result.dataset) throw new Error('The demo dataset does not validate.');
  const dataset = structuredClone(result.dataset);
  change(dataset);
  return buildModel(dataset);
}

function structureOf(dataset: Dataset, snapshotId: string, entityId: string): EntityStructure {
  const structure = (dataset.dataStores ?? [])
    .flatMap((item) => item.snapshots ?? [])
    .find((snapshot) => snapshot.id === snapshotId)
    ?.structures.find((item) => item.entityId === entityId);
  if (!structure) throw new Error(`No structure of ${entityId} in ${snapshotId}`);
  return structure;
}

describe('data facts of the demo', () => {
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
    // The production export has no foreign key on the field, so only the migrations point.
    expect(from?.pointsTo).toEqual({
      entityId: 'wallets-table',
      field: 'wallet_id',
      enforced: true,
      in: ['wallet-store-migrations'],
    });
    const wallet = entity('balances-table')?.fields.find((field) => field.name === 'wallet_id');
    expect(wallet?.pointsTo?.in).toEqual([
      'wallet-store-migrations',
      'wallet-store-production-export',
    ]);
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
    const reach = entityReach(model, 'balances-table');
    const transfer = reach.find((item) => item.componentId === 'transfer-service');
    expect(transfer?.through).toEqual(['wallet-service']);
    expect(reach.some((item) => item.componentId === 'wallet-db')).toBe(false);
    // The ledger service gets its postings over a channel, so the sender counts.
    const journal = entityReach(model, 'journal-entries-table');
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

describe('data facts of changed copies of the demo', () => {
  test('a flow reaches an interaction through a subflow of a subflow', () => {
    const model = changedDemo((dataset) => {
      dataset.flows?.push(
        {
          id: 'month-end',
          name: 'Close the month',
          steps: [
            { type: 'subflow', id: 'run-top-up', flowId: 'top-up' },
            { type: 'end', id: 'month-closed', outcome: 'success' },
          ],
        },
        // Core rejects cycles of subflows; these two only check that nothing loops.
        {
          id: 'loop-a',
          name: 'Loop A',
          steps: [{ type: 'subflow', id: 'to-b', flowId: 'loop-b' }],
        },
        {
          id: 'loop-b',
          name: 'Loop B',
          steps: [
            { type: 'subflow', id: 'to-a', flowId: 'loop-a' },
            { type: 'subflow', id: 'book', flowId: 'book-journal-entry' },
          ],
        },
      );
    });
    const using = flowsUsing(model, 'ledger-writes-journal');
    expect(using.find((flow) => flow.id === 'month-end')?.via).toBe('Add money from a card');
    expect(using.find((flow) => flow.id === 'loop-a')?.via).toBe('Loop B');
    expect(using.find((flow) => flow.id === 'loop-b')?.via).toBe('Book a journal entry');
    const cell = flowDataAccess(model).find(
      (item) => item.flowId === 'month-end' && item.entityId === 'journal-entries-table',
    );
    expect(cell).toMatchObject({ mode: 'write', via: 'Add money from a card' });
    const writer = describeEntity(model, 'journal-entries-table')?.access[0];
    expect(writer?.flows).toContainEqual({
      id: 'month-end',
      name: 'Close the month',
      via: 'Add money from a card',
    });
  });

  test('a key is the same whatever order or extensions its target has', () => {
    const model = changedDemo((dataset) => {
      const key = structureOf(dataset, PRODUCTION, 'balances-table').keys?.find(
        (item) => item.kind === 'foreign',
      );
      if (!key) throw new Error('The demo has a foreign key on balances');
      key.references = {
        fields: ['wallet_id'],
        entityId: 'wallets-table',
        'x-checked-by': 'schema export',
      } as EntityReference;
    });
    const keys = describeEntity(model, 'balances-table')?.keys;
    expect(keys?.filter((key) => key.kind === 'foreign')).toEqual([
      {
        kind: 'foreign',
        fields: ['wallet_id'],
        references: { entityId: 'wallets-table', fields: ['wallet_id'] },
        in: [MIGRATIONS, PRODUCTION],
      },
    ]);
  });

  test('a foreign key without a target still reads as a foreign key', () => {
    const model = changedDemo((dataset) => {
      structureOf(dataset, PRODUCTION, 'transfers-table').keys?.push({
        kind: 'foreign',
        fields: ['from_wallet_id'],
      });
    });
    const production = describeEntity(model, 'transfers-table')?.differences.find(
      (item) => item.snapshotId === PRODUCTION,
    );
    expect(production?.items).toContain('Extra foreign key (from_wallet_id)');
  });

  test('a foreign key is one-to-one when a unique set lies within its fields, in any order', () => {
    const model = changedDemo((dataset) => {
      structureOf(dataset, MIGRATIONS, 'top-ups-table').keys?.push(
        { kind: 'unique', fields: ['currency', 'wallet_id'] },
        {
          kind: 'foreign',
          fields: ['wallet_id', 'currency'],
          references: { entityId: 'wallets-table', fields: ['wallet_id', 'currency'] },
        },
        {
          kind: 'foreign',
          fields: ['movement_id', 'currency'],
          references: { entityId: 'transfers-table', fields: ['movement_id', 'currency'] },
        },
      );
    });
    const cardinality = (fields: string[]) =>
      allDataLinks(model).find(
        (link) =>
          link.fromEntityId === 'top-ups-table' &&
          link.enforced &&
          link.fromFields.join() === fields.join(),
      )?.cardinality;
    // The unique key lists the same fields in another order.
    expect(cardinality(['wallet_id', 'currency'])).toBe('one-to-one');
    // The primary key is part of the foreign key.
    expect(cardinality(['movement_id', 'currency'])).toBe('one-to-one');
    expect(cardinality(['wallet_id'])).toBe('many-to-one');
  });

  test('an index that changes its definition shows once per definition, with the change', () => {
    const model = changedDemo((dataset) => {
      const index = structureOf(dataset, PRODUCTION, 'wallets-table').indexes?.[0];
      if (!index) throw new Error('The demo has an index on wallets');
      index.fields = ['currency'];
      index.unique = true;
    });
    const wallets = describeEntity(model, 'wallets-table');
    expect(
      wallets?.indexes.map((index) => [index.name, index.fields, index.unique, index.in]),
    ).toEqual([
      ['wallets_by_customer', ['customer_id'], false, [MIGRATIONS]],
      ['wallets_by_customer', ['currency'], true, [PRODUCTION]],
    ]);
    expect(wallets?.differences).toEqual([
      { snapshotId: PRODUCTION, items: ['Index wallets_by_customer is on (currency), unique'] },
    ]);
  });

  test('a snapshot that does not list the fields leaves them unknown, not missing', () => {
    for (const snapshotId of [PRODUCTION, MIGRATIONS]) {
      const model = changedDemo((dataset) => {
        delete structureOf(dataset, snapshotId, 'balances-table').fields;
      });
      const balances = describeEntity(model, 'balances-table');
      expect(balances?.describedIn).toEqual([MIGRATIONS, PRODUCTION]);
      expect(balances?.fields.flatMap((field) => field.differences)).toEqual([]);
      expect(balances?.differences).toEqual([{ snapshotId: PRODUCTION, items: [] }]);
      expect(balances?.fieldsListedIn).toEqual(
        [MIGRATIONS, PRODUCTION].filter((id) => id !== snapshotId),
      );
    }
  });

  test('a field points the same way whether a key or a relation says so', () => {
    const model = changedDemo((dataset) => {
      const production = structureOf(dataset, PRODUCTION, 'transfers-table');
      production.relations = [
        {
          fields: ['from_wallet_id'],
          references: { entityId: 'wallets-table', fields: ['wallet_id'] },
          cardinality: 'many-to-one',
          basis: 'inferred',
        },
      ];
    });
    const from = describeEntity(model, 'transfers-table')?.fields.find(
      (field) => field.name === 'from_wallet_id',
    );
    expect(from?.pointsTo).toMatchObject({ enforced: true, in: [MIGRATIONS, PRODUCTION] });
  });
});
