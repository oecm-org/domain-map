import { buildModel, validateDataset } from '@domain-map/core';
import { describe, expect, test } from 'vitest';
import { buildCatalog } from '../shared/contractlogic.ts';
import { pathText, typeSummary } from '../shared/schemas.ts';

/** A catalog of a small dataset, which must validate like any other. */
function catalogOf(parts: Record<string, unknown>) {
  const result = validateDataset({
    specVersion: '0.1',
    dataset: { id: 'test', name: 'Test' },
    ...parts,
  });
  expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
  if (!result.dataset) throw new Error('The test dataset does not validate.');
  return buildCatalog(buildModel(result.dataset));
}

const service = (id: string, extra: object = {}) => ({ id, name: id, kind: 'service', ...extra });

const document = (id: string, format: string, content: unknown) => ({
  id,
  name: id,
  format,
  mediaType: format === 'protobuf' ? 'text/plain' : 'application/json',
  content: typeof content === 'string' ? content : JSON.stringify(content),
});

const call = (id: string, sourceId: string, targetId: string, targets?: object[]) => ({
  id,
  sourceId,
  targetId,
  protocol: 'http',
  pattern: 'request-response',
  ...(targets ? { targets } : {}),
});

const openApi = (paths: object, schemas: object = {}, extra: object = {}) => ({
  openapi: '3.1.0',
  info: { title: 'API', version: '1.0.0' },
  paths,
  components: { schemas },
  ...extra,
});

const postWith = (operationId: string, schema: object) => ({
  post: {
    operationId,
    requestBody: { content: { 'application/json': { schema } } },
    responses: { '204': { description: 'Done.' } },
  },
});

describe('the contract logic on datasets other than the demo', () => {
  test('a definition that contains itself, reached through another one, stops the tree', () => {
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [
        document(
          'api',
          'openapi',
          openApi(
            { '/wallets': postWith('openWallet', { $ref: '#/components/schemas/Wallet' }) },
            {
              Wallet: {
                type: 'object',
                properties: { owner: { $ref: '#/components/schemas/Customer' } },
              },
              Customer: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  referredBy: { $ref: '#/components/schemas/Customer' },
                  parts: { allOf: [{ $ref: '#/components/schemas/Customer' }] },
                },
              },
            },
          ),
        ),
      ],
      interactions: [call('a-opens', 'a', 'b', [{ documentId: 'api', operationId: 'openWallet' }])],
    });
    const owner = catalog.operations.get('api/openWallet')?.payloads[0]?.fields[0];
    expect(owner?.children.map((field) => field.name)).toEqual(['name', 'referredBy', 'parts']);
    expect(owner?.children[1]?.recursive).toBe(true);
    expect(owner?.children[1]?.children).toEqual([]);
  });

  test('a channel target on the receiving side uses the receive operation', () => {
    const events = {
      asyncapi: '3.0.0',
      info: { title: 'Events', version: '1.0.0' },
      channels: {
        status: {
          address: 'status-topic',
          messages: { changed: { $ref: '#/components/messages/changed' } },
        },
      },
      operations: {
        publishStatus: {
          action: 'send',
          channel: { $ref: '#/channels/status' },
          messages: [{ $ref: '#/channels/status/messages/changed' }],
        },
        receiveStatus: {
          action: 'receive',
          channel: { $ref: '#/channels/status' },
          messages: [{ $ref: '#/channels/status/messages/changed' }],
        },
      },
      components: {
        messages: {
          changed: { payload: { type: 'object', properties: { id: { type: 'string' } } } },
        },
      },
    };
    const target = { documentId: 'events', channel: 'status', message: 'changed' };
    const catalog = catalogOf({
      components: [
        service('producer'),
        service('consumer'),
        {
          id: 'topic',
          name: 'Topic',
          kind: 'channel',
          documentation: [{ documentId: 'events', channel: 'status' }],
        },
      ],
      documents: [document('events', 'asyncapi', events)],
      interactions: [
        {
          ...call('produces', 'producer', 'topic', [target]),
          protocol: 'sns',
          pattern: 'publish-subscribe',
        },
        {
          ...call('consumes', 'topic', 'consumer', [target]),
          protocol: 'sns',
          pattern: 'publish-subscribe',
        },
      ],
    });
    expect(
      catalog.operations.get('events/publishStatus')?.uses.map((use) => [use.user, use.role]),
    ).toEqual([['producer', 'sends']]);
    expect(
      catalog.operations.get('events/receiveStatus')?.uses.map((use) => [use.user, use.role]),
    ).toEqual([['consumer', 'receives']]);
    expect(catalog.documents[0]?.providers).toEqual(['topic']);
  });

  test('targets that name no operation leave the call without a contract, with the reason', () => {
    const catalog = catalogOf({
      components: [service('a'), service('b'), service('c')],
      documents: [
        document(
          'api',
          'openapi',
          openApi(
            { '/orders': postWith('createOrder', { $ref: '#/components/schemas/Order' }) },
            { Order: { type: 'object', properties: { id: { type: 'string' } } } },
          ),
        ),
        document(
          'grpc',
          'protobuf',
          'syntax = "proto3";\npackage shop.v1;\nservice Orders {\n  rpc Cancel(Order) returns (Order);\n}\nmessage Order {\n  string id = 1;\n}\n',
        ),
      ],
      interactions: [
        call('a-points-at-schema', 'a', 'b', [
          { documentId: 'api', pointer: '/components/schemas/Order' },
        ]),
        call('a-cancels', 'a', 'c', [{ documentId: 'grpc', label: 'shop.v1.Orders/Cancel' }]),
      ],
    });
    expect(catalog.uncovered.map((item) => [item.interactionId, item.reason])).toEqual([
      ['a-points-at-schema', 'It points at api, but at none of its operations.'],
    ]);
    // The address form of a procedure is a name for it too.
    expect(catalog.operations.get('grpc/Orders.Cancel')?.uses.map((use) => use.user)).toEqual([
      'a',
    ]);
  });

  test('AsyncAPI 2 operations: on publish the application receives, on subscribe it sends', () => {
    const events = {
      asyncapi: '2.6.0',
      info: { title: 'Events', version: '1.0.0' },
      channels: {
        status: {
          publish: { operationId: 'onStatus', message: { $ref: '#/components/messages/changed' } },
          subscribe: {
            operationId: 'sendStatus',
            message: { $ref: '#/components/messages/changed' },
          },
        },
      },
      components: {
        messages: {
          changed: { payload: { type: 'object', properties: { id: { type: 'string' } } } },
        },
      },
    };
    const catalog = catalogOf({
      components: [service('producer'), { id: 'topic', name: 'Topic', kind: 'channel' }],
      documents: [document('events', 'asyncapi', events)],
      interactions: [
        {
          ...call('produces', 'producer', 'topic', [
            { documentId: 'events', channel: 'status', message: 'changed' },
          ]),
          protocol: 'sns',
          pattern: 'publish-subscribe',
        },
      ],
    });
    expect(catalog.operations.get('events/onStatus')?.kind).toBe('receive');
    const send = catalog.operations.get('events/sendStatus');
    expect(send?.kind).toBe('send');
    expect(send?.uses.map((use) => use.user)).toEqual(['producer']);
    expect(catalog.documents[0]?.definitions[0]?.usedBy).toEqual([
      'events/onStatus',
      'events/sendStatus',
    ]);
  });

  test('webhooks are operations, and a path parameter an operation redefines appears once', () => {
    const api = openApi(
      {
        '/orders/{id}': {
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          get: {
            operationId: 'getOrder',
            parameters: [
              {
                name: 'id',
                in: 'path',
                required: true,
                description: 'The order.',
                schema: { type: 'string' },
              },
            ],
            responses: { '200': { description: 'The order.' } },
          },
        },
      },
      {},
      { webhooks: { orderShipped: postWith('orderShipped', { type: 'object' }) } },
    );
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [document('api', 'openapi', api)],
      interactions: [
        call('b-notifies', 'b', 'a', [{ documentId: 'api', operationId: 'orderShipped' }]),
      ],
    });
    expect(catalog.operations.get('api/orderShipped')?.uses.map((use) => use.user)).toEqual(['b']);
    const parameters = catalog.operations.get('api/getOrder')?.payloads[0]?.fields;
    expect(parameters?.map((field) => [field.name, field.description])).toEqual([
      ['id', 'The order.'],
    ]);
  });

  test('procedures of the same name in two services stay apart', () => {
    const proto =
      'syntax = "proto3";\nservice Funds {\n  rpc Release(Id) returns (Id);\n}\nservice Holds {\n  rpc Release(Id) returns (Id);\n}\nmessage Id {\n  string id = 1;\n}\n';
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [document('grpc', 'protobuf', proto)],
      interactions: [
        call('a-releases', 'a', 'b', [{ documentId: 'grpc', label: 'Funds.Release' }]),
      ],
    });
    expect(catalog.documents[0]?.operations).toEqual(['grpc/Funds.Release', 'grpc/Holds.Release']);
    expect(catalog.operations.get('grpc/Funds.Release')?.uses).toHaveLength(1);
    expect(catalog.operations.get('grpc/Holds.Release')?.uses).toHaveLength(0);
  });

  test('a definition reached through allOf or a message payload counts as used', () => {
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [
        document(
          'api',
          'openapi',
          openApi(
            {
              '/charges': postWith('charge', {
                allOf: [{ $ref: '#/components/schemas/Amount' }, { type: 'object' }],
              }),
            },
            { Amount: { type: 'object', properties: { value: { type: 'string' } } } },
          ),
        ),
      ],
      interactions: [call('a-charges', 'a', 'b', [{ documentId: 'api', operationId: 'charge' }])],
    });
    expect(catalog.documents[0]?.definitions[0]?.usedBy).toEqual(['api/charge']);
  });

  test('fields of alternatives are not required as such', () => {
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [
        document(
          'api',
          'openapi',
          openApi({
            '/payments': postWith('pay', {
              oneOf: [
                { type: 'object', required: ['card'], properties: { card: { type: 'string' } } },
                { type: 'object', required: ['iban'], properties: { iban: { type: 'string' } } },
              ],
            }),
          }),
        ),
      ],
      interactions: [call('a-pays', 'a', 'b', [{ documentId: 'api', operationId: 'pay' }])],
    });
    const fields = catalog.operations.get('api/pay')?.payloads[0]?.fields;
    expect(fields?.map((field) => [field.name, field.required])).toEqual([
      ['card', false],
      ['iban', false],
    ]);
  });

  test('type summaries name null, constants and nullable references', () => {
    const root = { components: { schemas: { Money: { type: 'object' } } } };
    const money = { $ref: '#/components/schemas/Money' };
    expect(typeSummary(root, { oneOf: [money, { type: 'null' }] })).toBe('Money or null');
    expect(typeSummary(root, { allOf: [money], nullable: true })).toBe('Money or null');
    expect(typeSummary(root, { const: 'top-up' })).toBe('exactly "top-up"');
  });

  test('access to a data store of another kind is data access, not a missing contract', () => {
    const catalog = catalogOf({
      components: [service('a'), { id: 'cache', name: 'Session cache', kind: 'cache' }],
      dataStores: [
        {
          id: 'sessions',
          componentId: 'cache',
          engine: 'redis',
          entities: [{ id: 'session', name: 'session' }],
        },
      ],
      interactions: [{ ...call('a-caches', 'a', 'cache'), protocol: 'redis' }],
    });
    expect(catalog.dataAccess).toEqual(['a-caches']);
    expect(catalog.uncovered).toEqual([]);
  });

  test('a message from a channel without a contract names the channel as the reason', () => {
    const catalog = catalogOf({
      components: [
        service('consumer', { documentation: [{ documentId: 'api' }] }),
        { id: 'topic', name: 'Topic', kind: 'channel' },
      ],
      documents: [document('api', 'openapi', openApi({}))],
      interactions: [
        { ...call('consumes', 'topic', 'consumer'), protocol: 'sns', pattern: 'publish-subscribe' },
      ],
    });
    expect(catalog.uncovered[0]?.reason).toBe('Topic has no documented contract.');
  });

  test('the fields of a list payload are found inside its items', () => {
    const catalog = catalogOf({
      components: [service('a'), service('b')],
      documents: [
        document(
          'api',
          'openapi',
          openApi({
            '/wallets': {
              get: {
                operationId: 'listWallets',
                responses: {
                  '200': {
                    description: 'Wallets.',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'array',
                          items: { type: 'object', properties: { walletId: { type: 'string' } } },
                        },
                      },
                    },
                  },
                },
              },
            },
          }),
        ),
      ],
      interactions: [
        call('a-lists', 'a', 'b', [{ documentId: 'api', operationId: 'listWallets' }]),
      ],
    });
    expect(catalog.fields.get('walletid')?.map((item) => pathText(item.path))).toEqual([
      '[].walletId',
    ]);
  });
});
