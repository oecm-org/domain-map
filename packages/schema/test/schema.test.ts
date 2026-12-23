import { describe, expect, it } from 'vitest';
import { OECM_VERSIONS, SHAPES, validateStructure, type OecmModel } from '../src/index.ts';

const minimal: OecmModel = {
  oecm: '1.0',
  name: 'Example',
  components: { api: { name: 'API', kind: 'service' } },
};

/** A model that uses every module DomainMap reads, typed and checked by the schemas alike. */
const full = {
  oecm: '1.0',
  id: 'shop',
  name: 'Shop',
  description: 'A fictional shop.',
  revision: '2026-12-01',
  generatedAt: '2026-12-01T10:00:00Z',
  generator: { name: 'hand-written' },
  'x-review': 'done',
  domains: { sales: { name: 'Sales', owner: 'sales-team' } },
  groups: { 'sales-team': { name: 'Sales team', kind: 'team' } },
  people: { ada: { name: 'Ada Example', email: 'ada@example.com', memberOf: ['sales-team'] } },
  systems: {
    orders: { name: 'Orders', domain: 'sales', repositories: ['orders-repo'] },
    payments: { name: 'Payments', external: true },
  },
  components: {
    web: { name: 'Web shop', kind: 'website', system: 'orders', technologies: ['React'] },
    api: {
      name: 'Orders API',
      kind: 'service',
      system: 'orders',
      source: { repository: 'orders-repo', path: 'api' },
      technologies: [{ name: 'Kotlin', kind: 'language' }],
      coverage: { level: 'covered' },
      citations: [{ source: 'orders-head', basis: 'declared' }],
      documentation: [{ document: 'orders-openapi', operationId: 'createOrder' }],
      lifecycle: 'active',
    },
    db: { name: 'Orders database', kind: 'database', system: 'orders' },
  },
  actors: { customer: { name: 'Customer', kind: 'person', external: true } },
  interfaces: { 'orders-v1': { provider: 'api', protocol: 'https', version: 'v1' } },
  interactions: {
    browses: { source: 'customer', target: 'web' },
    'creates-order': {
      source: 'web',
      target: 'orders-v1',
      protocol: 'https',
      pattern: 'request-response',
      dataFlow: 'to-target',
      environments: ['production'],
    },
    'writes-orders': {
      source: 'api',
      target: 'db',
      protocol: 'sql',
      dataAccess: [{ table: 'orders-table', mode: 'write' }],
    },
  },
  relationships: { 'api-writes': { type: 'writes', source: 'api', target: 'orders-table' } },
  environments: { production: { name: 'Production', kind: 'production' } },
  resources: { cluster: { name: 'Cluster', kind: 'cluster', environment: 'production' } },
  deployments: {
    'api-production': { component: 'api', environment: 'production', resources: ['cluster'] },
  },
  logSources: {
    'app-logs': {
      platform: 'elasticsearch',
      storage: 'data-stream',
      field: 'service.name',
      writers: [{ subject: 'api', value: 'orders-api' }],
      locations: [{ name: 'logs-orders', environments: ['production'] }],
    },
  },
  repositories: { 'orders-repo': { name: 'orders', url: 'https://git.example.com/orders' } },
  dataStores: { 'orders-store': { engine: 'postgresql', provider: 'db' } },
  tables: {
    'orders-table': {
      store: 'orders-store',
      name: 'orders',
      schema: 'public',
      columns: [
        { name: 'id', type: 'uuid' },
        { name: 'total', type: 'numeric(19,4)', nullable: false },
      ],
      primaryKey: { columns: ['id'] },
      indexes: [{ name: 'orders_total', columns: ['total'] }],
    },
  },
  dataSnapshots: {
    'orders-migrations': {
      store: 'orders-store',
      origin: 'expected',
      tables: [{ table: 'orders-table', columns: [{ name: 'id', type: 'uuid' }] }],
    },
  },
  sources: {
    'orders-head': { kind: 'repository', repository: 'orders-repo', revision: 'abc1234' },
  },
  documents: {
    'orders-openapi': {
      name: 'Orders API',
      format: 'openapi',
      mediaType: 'application/json',
      content: '{"openapi":"3.1.0","info":{"title":"Orders","version":"1"},"paths":{}}',
    },
  },
  flows: {
    checkout: {
      name: 'Check out',
      steps: [
        { kind: 'interaction', id: 'create', interaction: 'creates-order' },
        {
          kind: 'choice',
          branches: [
            { condition: 'Paid', steps: [{ kind: 'end', outcome: 'success' }] },
            { condition: 'Refused', steps: [{ kind: 'end', outcome: 'failure' }] },
          ],
        },
      ],
      phases: [{ id: 'order', name: 'Order', start: 'create' }],
    },
  },
  glossaries: { shop: { name: 'Shop terms' } },
  topics: { selling: { name: 'Selling', glossary: 'shop' } },
  terms: {
    order: {
      name: 'Order',
      glossary: 'shop',
      definition: 'What a customer buys at once.',
      topics: ['selling'],
      about: ['orders-table'],
    },
  },
} satisfies OecmModel;

const keywords = (value: unknown) =>
  validateStructure(value).map((error) => [error.keyword, error.instancePath]);

describe('the OECM schemas', () => {
  it('accept a minimal model', () => {
    expect(validateStructure(minimal)).toEqual([]);
  });

  it('accept a model that uses every module, as its types describe it', () => {
    expect(validateStructure(full)).toEqual([]);
  });

  it('accept extensions and reject unknown members', () => {
    expect(validateStructure({ ...minimal, 'x-team': 'platform' })).toEqual([]);
    expect(keywords({ ...minimal, unknownSection: {} })).toContainEqual([
      'additionalProperties',
      '',
    ]);
    expect(
      keywords({ ...minimal, components: { api: { name: 'API', colour: 'blue' } } }),
    ).toContainEqual(['unevaluatedProperties', '/components/api']);
  });

  it('accept versions 1.0 and 1.1 only', () => {
    for (const oecm of OECM_VERSIONS) expect(validateStructure({ ...minimal, oecm })).toEqual([]);
    for (const oecm of ['0.1', '1.2'])
      expect(keywords({ ...minimal, oecm })).toContainEqual(['enum', '/oecm']);
  });

  it('accept the qualified keys of the normalized form, and no other keys', () => {
    expect(validateStructure({ oecm: '1.0', components: { 'orders/api': {} } })).toEqual([]);
    expect(keywords({ oecm: '1.0', components: { 'Orders API': {} } })).toContainEqual([
      'propertyNames',
      '/components',
    ]);
  });

  it('report a step by the members of its kind', () => {
    const errors = keywords({
      oecm: '1.0',
      flows: { checkout: { steps: [{ kind: 'action', id: 'pay' }] } },
    });
    expect(errors).toContainEqual(['required', '/flows/checkout/steps/0']);
  });
});

describe('the shape map', () => {
  it('names the collections of the model with their entity types', () => {
    const root = SHAPES[0];
    const collection = SHAPES[root?.p?.['components']?.[0] ?? -1];
    expect(collection?.k).toBe('component');
  });

  it('names the members that 1.1 adds', () => {
    expect(SHAPES[0]?.n).toEqual(['aiResources']);
    const added = new Set(SHAPES.flatMap((shape) => shape.n ?? []));
    expect([...added].sort()).toEqual([
      'aiResources',
      'command',
      'dbml',
      'memberOrder',
      'notes',
      'tags',
      'translations',
      'transport',
    ]);
  });

  it('names the entity types that each reference may point to', () => {
    const component = SHAPES[SHAPES[SHAPES[0]?.p?.['components']?.[0] ?? -1]?.a?.[0] ?? -1];
    const system = SHAPES[component?.p?.['system']?.[0] ?? -1];
    expect(system).toEqual({ r: ['system'], c: true });
  });
});
