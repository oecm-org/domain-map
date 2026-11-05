import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  aggregateInteractions,
  buildModel,
  channelConnections,
  componentLabel,
  createSearchIndex,
  componentMatches,
  coverageStatus,
  sourceAgeInDays,
  interactionMatches,
  interactionsBetween,
  neighborhood,
  summarizeCounts,
  validateText,
  type FilterContext,
  type ModelFilter,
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
const now = new Date('2026-10-11T12:00:00Z');
const context = (filter: ModelFilter = {}): FilterContext => ({ model, filter, now });

describe('buildModel', () => {
  it('indexes objects and adjacency', () => {
    expect(model.components.size).toBe(18);
    expect(model.outgoing.get('web-wallet')?.length).toBe(5);
    expect(model.incoming.get('ledger-service')?.map((item) => item.id)).toEqual([
      'ledger-receives-postings',
      'reconciliation-books-corrections',
    ]);
    expect(model.childComponents.get('onprem-broker')).toEqual(['ledger-postings']);
    expect(model.childResources.get('wallet-cluster')).toEqual([
      'customer-namespace',
      'payments-namespace',
    ]);
    expect(model.dataEntities.get('postings-table')?.store.id).toBe('ledger-store');
  });
});

describe('channel connections', () => {
  it('derives producer-to-consumer connections through channels', () => {
    expect(
      channelConnections(model).map((item) => [item.sourceId, item.channelId, item.targetId]),
    ).toEqual([
      ['transfer-service', 'transfer-events', 'notification-function'],
      ['transfer-service', 'ledger-postings', 'ledger-service'],
    ]);
  });
});

describe('aggregation', () => {
  it('collapses interactions per direction and keeps their identities', () => {
    const edges = aggregateInteractions([...model.interactions.values()]);
    const webToGateway = edges.find(
      (edge) => edge.sourceId === 'web-wallet' && edge.targetId === 'api-gateway',
    );
    expect(webToGateway?.interactionIds).toHaveLength(5);
    expect(summarizeCounts(webToGateway?.protocols ?? [])).toBe('http ×5');

    const transferToProvider = edges.find(
      (edge) => edge.sourceId === 'transfer-service' && edge.targetId === 'payment-provider',
    );
    expect(transferToProvider?.environments).toEqual([{ value: 'production', count: 2 }]);
    expect(
      edges.some((edge) => edge.sourceId === 'api-gateway' && edge.targetId === 'web-wallet'),
    ).toBe(false);
  });
});

describe('filters', () => {
  it('keeps environment-specific interactions apart', () => {
    const staging = context({ environmentId: 'staging' });
    const production = context({ environmentId: 'production' });
    const card = model.interactions.get('transfer-charges-card');
    const sandbox = model.interactions.get('transfer-charges-sandbox');
    if (!card || !sandbox) throw new Error('missing demo interactions');
    expect([interactionMatches(card, production), interactionMatches(sandbox, production)]).toEqual(
      [true, false],
    );
    expect([interactionMatches(card, staging), interactionMatches(sandbox, staging)]).toEqual([
      false,
      true,
    ]);
  });

  it('filters by protocol, domain and coverage', () => {
    const kafka = [...model.interactions.values()].filter((item) =>
      interactionMatches(item, context({ protocols: ['kafka'] })),
    );
    expect(kafka.map((item) => item.id)).toEqual([
      'transfer-sends-postings',
      'ledger-receives-postings',
    ]);

    const uncovered = [...model.components.values()].filter((item) =>
      componentMatches(item, context({ coverage: ['uncovered'] })),
    );
    expect(uncovered.map((item) => item.id)).toEqual(['tax-reporting']);
  });

  it('leaves out retired and peripheral components when asked', () => {
    const small = buildModel({
      specVersion: '0.9',
      dataset: { id: 'small', name: 'Small' },
      components: [
        { id: 'a', name: 'A', kind: 'service' },
        { id: 'b', name: 'B', kind: 'service', lifecycle: 'deprecated' },
        { id: 'c', name: 'C', kind: 'service', lifecycle: 'retired' },
        { id: 'd', name: 'D', kind: 'external-system', peripheral: true },
      ],
    });
    const kept = (filter: ModelFilter) =>
      [...small.components.values()]
        .filter((item) => componentMatches(item, { model: small, filter, now }))
        .map((item) => item.id);
    expect(kept({})).toEqual(['a', 'b', 'c', 'd']);
    expect(kept({ withoutBackground: true })).toEqual(['a', 'b']);
  });
});

describe('navigation', () => {
  it('lists everything known between two components', () => {
    const pair = interactionsBetween(context(), 'api-gateway', 'transfer-service');
    expect(pair.forward.map((item) => item.id)).toEqual([
      'gateway-routes-top-up',
      'gateway-routes-transfer',
      'gateway-forwards-payment-result',
    ]);
    expect(pair.backward).toEqual([]);

    const viaChannel = interactionsBetween(context(), 'ledger-service', 'transfer-service');
    expect(viaChannel.viaChannels.map((item) => item.channelId)).toEqual(['ledger-postings']);
  });

  it('follows interactions upstream and downstream', () => {
    const result = neighborhood(context({ environmentId: 'production' }), 'transfer-service');
    const upstream = [...result.distances].filter(([, distance]) => distance < 0).map(([id]) => id);
    const downstream = [...result.distances]
      .filter(([, distance]) => distance > 0)
      .map(([id]) => id);
    expect(upstream).toEqual(['api-gateway']);
    expect(downstream).toEqual([
      'risk-service',
      'wallet-service',
      'fx-quote-service',
      'wallet-db',
      'payment-provider',
      'transfer-events',
      'ledger-postings',
    ]);
  });

  it('places a component reached both ways at the nearer distance', () => {
    // The API gateway calls the transfer service, and is two steps downstream of it through
    // the payment provider's callback.
    const result = neighborhood(context(), 'transfer-service', { downstream: 2, upstream: 2 });
    expect(result.distances.get('api-gateway')).toBe(-1);
    const downstream = neighborhood(context(), 'transfer-service', { downstream: 2, upstream: 0 });
    expect(downstream.distances.get('api-gateway')).toBe(2);
  });

  it('goes further with more hops', () => {
    const result = neighborhood(context(), 'web-wallet', { downstream: 2, upstream: 0 });
    expect(result.distances.get('api-gateway')).toBe(1);
    expect(result.distances.get('transfer-service')).toBe(2);
    expect(result.distances.has('ledger-service')).toBe(false);
  });

  it('builds the default label parts', () => {
    expect(componentLabel(model, 'notification-function')).toEqual({
      name: 'Notification function',
      purpose: 'Sends e-mail and push messages when a transfer changes status.',
      kind: 'function',
      technology: 'Python, python3.12, AWS Lambda',
    });
  });
});

describe('coverage', () => {
  it('states it on components and passes it on to what they declare', () => {
    const broker = coverageStatus(model, 'onprem-broker');
    expect(broker.coverage).toBe('covered');
    expect(broker.note).toContain('RabbitMQ');
    expect(broker.sources.map((source) => source.id)).toEqual([
      'broker-configuration',
      'old-wiki-page',
    ]);

    const tax = coverageStatus(model, 'tax-reporting');
    expect([tax.coverage, tax.note]).toEqual([
      'uncovered',
      'The ledger calls tax-report.example.invalid; nobody has claimed it yet.',
    ]);

    // An interaction is as well known as its better known end; a store as its component.
    expect(coverageStatus(model, 'ledger-reports-tax')).toMatchObject({
      coverage: 'covered',
      from: 'ledger-service',
    });
    expect(coverageStatus(model, 'ledger-store')).toMatchObject({
      coverage: 'partial',
      from: 'ledger-db',
    });
  });

  it('says how long ago a source was read', () => {
    const source = model.sources.get('old-wiki-page');
    if (!source) throw new Error('the demo has the old wiki page');
    expect(sourceAgeInDays(source, new Date('2026-11-02T00:00:00Z'))).toBe(365);
  });
});

describe('search', () => {
  const index = createSearchIndex(model);

  it('finds components by name, codename and alias', () => {
    const ledger = index
      .search('ledger')
      .filter((result) => result.type === 'component')
      .map((result) => result.id);
    expect(ledger.slice(0, 3).sort()).toEqual(['ledger-db', 'ledger-postings', 'ledger-service']);
    // The system of that name comes first.
    expect(index.search('ledger')[0]).toMatchObject({ id: 'ledger', type: 'system' });
    expect(index.search('ledger service')[0]?.id).toBe('ledger-service');
    expect(index.search('purse')[0]).toMatchObject({ id: 'wallet-service', field: 'codename' });
    expect(index.search('orchestrator')[0]).toMatchObject({
      id: 'transfer-service',
      field: 'alias',
    });
  });

  it('finds data entities and requires every word to match', () => {
    expect(index.search('journal entries')[0]).toMatchObject({
      id: 'journal-entries-table',
      type: 'dataEntity',
    });
    expect(index.search('ledger nonexistentword')).toEqual([]);
  });
});
