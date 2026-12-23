import { describe, expect, it } from 'vitest';
import { extensionsOf, validateModel, validateText, type Oecm } from '../src/index.ts';

const base: Oecm.OecmModel = {
  oecm: '1.0',
  id: 'test',
  name: 'Test',
  components: {
    web: { name: 'Web', kind: 'web-client' },
    api: { name: 'API', kind: 'service' },
  },
};

const codes = (value: unknown, options = {}) =>
  validateModel(value, options).diagnostics.map((item) => item.code);

describe('validateModel', () => {
  it('needs the version of OECM, as a string', () => {
    expect(validateText('oecm: 1.0\nname: A\n').diagnostics.map((item) => item.message)).toEqual([
      "oecm must be a string; write oecm: '1.0'",
    ]);
    expect(validateText('oecm: 1.1\nname: A\n').diagnostics.map((item) => item.message)).toEqual([
      "oecm must be a string; write oecm: '1.1'",
    ]);
    expect(codes({ name: 'A' })).toEqual(['missing-version']);
    expect(codes({ oecm: '1.2' })).toEqual(['unsupported-version']);
    expect(codes({ oecm: '2.0' })).toEqual(['unsupported-version']);
  });

  it('shows a model of 1.0 the same when it states 1.1', () => {
    const [before, after] = [validateModel(base), validateModel({ ...base, oecm: '1.1' })];
    expect(before.diagnostics).toEqual(after.diagnostics);
    expect(after.dataset).toBeDefined();
    expect(after.dataset).toEqual(before.dataset);
  });

  it('reads what 1.1 adds, and refuses it in a model of 1.0', () => {
    const model: Oecm.OecmModel = {
      ...base,
      oecm: '1.1',
      aiResources: { review: { name: 'Code review', kind: 'skill', system: 'shop' } },
      systems: { shop: { name: 'Shop' } },
      interfaces: { tools: { name: 'Tools', provider: 'api', protocol: 'mcp' } },
      interactions: { asks: { source: 'web', target: 'tools', protocol: 'mcp' } },
      deployments: {
        local: {
          component: 'api',
          endpoints: [{ command: 'npx -y @example/tools', transport: 'stdio', interface: 'tools' }],
        },
      },
      relationships: { uses: { source: 'web', target: 'review', type: 'uses' } },
      topics: { orders: { name: 'Orders', memberOrder: ['order'] } },
      terms: {
        order: {
          name: 'Order',
          definition: 'What a customer buys.',
          topics: ['orders'],
          notes: ['Not a task.'],
          translations: [{ language: 'de', name: 'Bestellung' }],
        },
      },
    };
    const result = validateModel(model);
    expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
    expect(result.dataset?.interactions?.[0]?.protocol).toBe('mcp');
    expect(result.dataset?.glossary?.[0]?.term).toBe('Order');

    const earlier = validateModel({ ...model, oecm: '1.0' });
    expect(earlier.dataset).toBeUndefined();
    expect(earlier.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['schema-violation', '/aiResources'],
      ['schema-violation', '/deployments/local/endpoints/0/command'],
      ['schema-violation', '/deployments/local/endpoints/0/transport'],
      ['schema-violation', '/terms/order/notes'],
      ['schema-violation', '/terms/order/translations'],
      ['schema-violation', '/topics/orders/memberOrder'],
    ]);
    expect(earlier.diagnostics[0]?.message).toBe(
      "'aiResources' came with OECM 1.1, and the model states 1.0; write oecm: '1.1' to use it",
    );
  });

  it('wants a URL or, in 1.1, a command of an endpoint, not both', () => {
    const messages = (oecm: '1.0' | '1.1', endpoint: Oecm.Endpoint) =>
      validateModel({
        ...base,
        oecm,
        deployments: { local: { component: 'api', endpoints: [endpoint] } },
      })
        .diagnostics.filter((item) => item.severity === 'error')
        .map((item) => item.message);
    const url = 'https://api.example.com';
    expect(messages('1.0', { url })).toEqual([]);
    expect(messages('1.0', {})).toEqual(["missing required property 'url'"]);
    expect(messages('1.1', { command: 'npx -y @example/tools' })).toEqual([]);
    expect(messages('1.1', {})).toEqual(["missing required property 'url' or 'command'"]);
    expect(messages('1.1', { url, command: 'npx -y @example/tools' })).toEqual([
      "cannot have both 'url' and 'command'",
    ]);
  });

  it('says what a dataset of DomainMap 0.9 is', () => {
    const [diagnostic] = validateModel({ specVersion: '0.9', dataset: { id: 'a' } }).diagnostics;
    expect(diagnostic?.code).toBe('unsupported-version');
    expect(diagnostic?.message).toContain('DomainMap now reads OECM 1.0 and 1.1 models');
  });

  it('refuses includes and nested models, which an OECM tool resolves', () => {
    const result = validateModel({
      ...base,
      models: [{ oecm: '1.0' }],
      domains: { sales: { $include: './sales.yaml' } },
      systems: { shop: { name: 'Shop', 'x-note': { $include: 'kept' } } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['unresolved-model', '/domains/sales/$include'],
      ['unresolved-model', '/models'],
    ]);
    expect(result.dataset).toBeUndefined();
  });

  it('runs the other checks only on a model that follows the schemas', () => {
    const invalid = {
      ...base,
      components: { ...base.components, Bad: { name: '' } },
      interactions: { call: { source: 'web', target: 'nowhere' } },
    };
    expect(new Set(codes(invalid))).toEqual(new Set(['schema-violation']));
  });

  it('returns the view model when only other errors are found', () => {
    const result = validateModel({
      ...base,
      interactions: { call: { source: 'web', target: 'nowhere', protocol: 'https' } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['unknown-reference', '/interactions/call/target'],
    ]);
    expect(result.dataset?.dataset.id).toBe('test');
    expect(result.dataset?.interactions?.[0]).toMatchObject({
      sourceId: 'web',
      targetId: 'nowhere',
      protocol: 'http',
      pattern: 'unknown',
    });
  });

  it('checks that an identifier names one entity, across entity types', () => {
    const result = validateModel({ ...base, systems: { api: { name: 'API' } } });
    expect(result.diagnostics.map((item) => [item.code, item.path, item.related?.path])).toEqual([
      ['duplicate-id', '/systems/api', '/components/api'],
    ]);
  });

  it('resolves a former ID to the renamed entity, with a warning', () => {
    const result = validateModel({
      ...base,
      components: { web: base.components?.['web'], 'orders-api': { formerIds: ['api'] } },
      interactions: { call: { source: 'web', target: 'api' } },
    });
    expect(result.diagnostics.map((item) => item.code)).toEqual(['renamed-reference']);
    expect(result.dataset?.interactions?.[0]?.targetId).toBe('orders-api');
  });

  it('checks the entity types of references and of data relationships', () => {
    const result = validateModel({
      ...base,
      environments: { prod: { name: 'Production' } },
      interactions: { call: { source: 'web', target: 'prod' } },
      relationships: { reads: { type: 'reads', source: 'web', target: 'api' } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['wrong-reference-type', '/interactions/call/target'],
      ['wrong-reference-type', '/relationships/reads/target'],
    ]);
  });

  it('reports a containment cycle once', () => {
    const result = validateModel({
      oecm: '1.0',
      domains: { a: { parent: 'b' }, b: { parent: 'a' } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['parent-cycle', '/domains/a/parent'],
    ]);
  });

  it('qualifies the identifiers of a model with a namespace', () => {
    const result = validateModel({
      oecm: '1.0',
      namespace: 'shop',
      components: { web: { kind: 'web-client' }, api: { kind: 'service' } },
      interactions: { call: { source: 'web', target: 'shop/api' } },
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.dataset?.components?.map((item) => item.id)).toEqual(['shop/web', 'shop/api']);
    expect(result.dataset?.interactions?.[0]).toMatchObject({
      sourceId: 'shop/web',
      targetId: 'shop/api',
    });
  });

  it('reads the normalized form, with qualified keys and references', () => {
    const result = validateModel({
      oecm: '1.0',
      nestedModels: [{ namespace: 'orders', name: 'Orders' }],
      components: { 'orders/api': { name: 'Orders API' }, web: { name: 'Web' } },
      interactions: { 'orders/call': { source: 'web', target: 'orders/api' } },
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.dataset?.interactions?.[0]?.id).toBe('orders/call');
  });

  it('shows actors, external systems and interfaces as DomainMap draws them', () => {
    const result = validateModel({
      ...base,
      actors: { customer: { name: 'Customer', kind: 'person' } },
      systems: {
        orders: { name: 'Orders', domain: 'sales' },
        payments: { name: 'Payments', external: true },
      },
      domains: { sales: { name: 'Sales' } },
      components: {
        web: { name: 'Web', kind: 'website', system: 'orders' },
        api: { name: 'API', system: 'orders' },
      },
      interfaces: { 'api-v1': { provider: 'api', protocol: 'https' } },
      interactions: {
        uses: { source: 'customer', target: 'web' },
        calls: { source: 'web', target: 'api-v1' },
        pays: { source: 'api', target: 'payments' },
      },
    });
    expect(result.diagnostics).toEqual([]);
    const dataset = result.dataset;
    expect(dataset?.components?.map((item) => [item.id, item.kind, item.domainId])).toEqual([
      ['web', 'web-client', 'sales'],
      ['api', 'unknown', 'sales'],
      ['customer', 'actor', undefined],
      ['payments', 'external-system', undefined],
    ]);
    expect(dataset?.systems?.map((item) => item.id)).toEqual(['orders']);
    expect(dataset?.interactions?.map((item) => [item.sourceId, item.targetId])).toEqual([
      ['customer', 'web'],
      ['web', 'api'],
      ['api', 'payments'],
    ]);
  });

  it('leaves out an interaction with a system of components, and says so', () => {
    const result = validateModel({
      ...base,
      systems: { orders: { name: 'Orders' } },
      components: { web: { name: 'Web' }, api: { name: 'API', system: 'orders' } },
      interactions: { call: { source: 'web', target: 'orders' } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['system-interaction', '/interactions/call/target'],
    ]);
    expect(result.dataset?.interactions).toBeUndefined();
  });

  describe('flow steps of such an interaction', () => {
    const hidden = { kind: 'interaction', interaction: 'call' } as const;
    const shown = { kind: 'interaction', interaction: 'ask' } as const;
    const read = (flow: Partial<Oecm.Flow>) =>
      validateModel({
        ...base,
        systems: { orders: { name: 'Orders' } },
        components: { web: { name: 'Web' }, api: { name: 'API', system: 'orders' } },
        interactions: {
          call: { source: 'web', target: 'orders' },
          ask: { source: 'web', target: 'api' },
        },
        flows: { order: { name: 'Order', ...flow } },
      } as Oecm.OecmModel);

    it('are left out, with the paths they leave empty', () => {
      const result = read({
        steps: [
          { ...shown, onFailure: { steps: [hidden] } },
          hidden,
          {
            kind: 'parallel',
            branches: [
              { name: 'Hidden', steps: [hidden] },
              { name: 'Shown', steps: [shown] },
            ],
          },
        ],
      });
      expect(result.diagnostics.map((item) => item.code)).toEqual(['system-interaction']);
      expect(result.diagnostics[0]?.message).toContain("nor are its steps in flow 'order'");
      expect(result.dataset?.flows?.[0]?.steps).toEqual([
        { type: 'interaction', id: 'step-1', interactionId: 'ask' },
        {
          type: 'parallel',
          id: 'step-2',
          branches: [
            {
              name: 'Shown',
              steps: [{ type: 'interaction', id: 'step-3', interactionId: 'ask' }],
            },
          ],
        },
      ]);
    });

    it('let a phase start with its next step shown, or go when it has none', () => {
      const result = read({
        phases: [
          { id: 'start', name: 'Start', start: 'first' },
          { id: 'gone', name: 'Gone', start: 'second' },
          { id: 'retry', name: 'Retry', start: 'again' },
          { id: 'close', name: 'Close', start: 'missing' },
        ],
        steps: [
          { ...hidden, id: 'first' },
          shown,
          { ...hidden, id: 'second', onFailure: { steps: [{ ...shown, id: 'again' }] } },
          { ...shown, id: 'last' },
        ],
      });
      expect(
        result.dataset?.flows?.[0]?.phases?.map((item) => [item.id, item.startStepId]),
      ).toEqual([
        ['start', 'step-1'],
        ['retry', 'last'],
        ['close', 'missing'],
      ]);
      // A step that the model does not have is still an error, where the model names it.
      expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
        ['unknown-phase-step', '/flows/order/phases/3/start'],
        ['system-interaction', '/interactions/call/target'],
      ]);
    });
  });

  it('reads technologies, coverage, citations and deployments', () => {
    const result = validateModel({
      ...base,
      components: {
        api: {
          name: 'API',
          kind: 'service',
          technologies: [
            { name: 'Kotlin', kind: 'language' },
            { name: 'JVM', kind: 'runtime', version: '21' },
            'Redis',
          ],
          coverage: { level: 'partial', note: 'From its callers.' },
          citations: [{ source: 'repo-head' }],
          lifecycle: 'planned',
        },
      },
      sources: { 'repo-head': { kind: 'repository', revision: 'abc1234' } },
      environments: { prod: { name: 'Production', kind: 'production' } },
      resources: { cluster: { name: 'Cluster', environment: 'prod' }, vm: { name: 'VM' } },
      deployments: { 'api-prod': { component: 'api', resources: ['cluster', 'vm'] } },
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.dataset?.components?.[0]).toMatchObject({
      technology: { language: 'Kotlin', runtime: 'JVM', product: 'Redis', version: '21' },
      coverage: 'partial',
      coverageNote: 'From its callers.',
      sourceIds: ['repo-head'],
      lifecycle: 'active',
    });
    expect(result.dataset?.sources?.[0]).toMatchObject({ kind: 'repository', commit: 'abc1234' });
    expect(result.dataset?.deployments).toEqual([
      { id: 'api-prod~1', componentId: 'api', resourceId: 'cluster', environmentId: 'prod' },
      { id: 'api-prod~2', componentId: 'api', resourceId: 'vm' },
    ]);
  });

  it('reads the tables of a data store and their structure as the model gives it', () => {
    const result = validateModel({
      ...base,
      dataStores: { orders: { engine: 'postgresql' } },
      tables: {
        'orders-table': {
          store: 'orders',
          name: 'orders',
          schema: 'public',
          columns: [
            { name: 'id', type: 'uuid' },
            { name: 'customer_id', type: 'uuid' },
          ],
          primaryKey: { columns: ['id'] },
          relations: [{ columns: ['customer_id'], table: 'orders-table', enforced: false }],
        },
      },
    });
    expect(result.diagnostics).toEqual([]);
    const store = result.dataset?.dataStores?.[0];
    expect(store).toMatchObject({
      componentId: 'orders~component',
      entities: [{ id: 'orders-table', name: 'orders', namespace: 'public', kind: 'table' }],
    });
    expect(store?.snapshots?.[0]).toMatchObject({
      id: 'orders~model',
      origin: 'model',
      structures: [
        {
          entityId: 'orders-table',
          keys: [{ kind: 'primary', fields: ['id'] }],
          relations: [{ fields: ['customer_id'], references: { fields: ['id'] } }],
        },
      ],
    });
    expect(result.dataset?.components?.at(-1)).toMatchObject({
      id: 'orders~component',
      kind: 'data-store',
    });
  });

  it('reports the checks of the views where the model says it', () => {
    const result = validateModel({
      ...base,
      environments: { prod: { name: 'Production' } },
      components: { api: { name: 'API', environments: ['prod'], exceptEnvironments: ['prod'] } },
    });
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['conflicting-environments', '/components/api/exceptEnvironments'],
    ]);
  });

  it('accepts renamed IDs from the previous revision', () => {
    const previous = { ...base, components: { 'old-api': { name: 'API' } } };
    const current = { ...base, components: { api: { name: 'API', formerIds: ['old-api'] } } };
    expect(codes(current, { previous })).toEqual([]);
    expect(codes({ ...base, components: {} }, { previous })).toEqual(['removed-id']);
  });

  it('allows any kind of entity where references are untyped', () => {
    const result = validateModel({
      ...base,
      relationships: { link: { type: 'related-to', source: 'api', target: 'test-term' } },
      terms: { 'test-term': { name: 'Term', definition: 'A term.', about: ['link'] } },
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.dataset?.glossary?.[0]).toMatchObject({ term: 'Term', relatedIds: ['link'] });
  });

  it('reads extension properties', () => {
    expect(extensionsOf({ id: 'a', 'x-team': 'core', 'x-tier': 1 })).toEqual({
      'x-team': 'core',
      'x-tier': 1,
    });
    const result = validateModel({ ...base, components: { api: { 'x-team': 'core' } } });
    expect(extensionsOf(result.dataset?.components?.[0] ?? {})).toEqual({ 'x-team': 'core' });
  });
});
