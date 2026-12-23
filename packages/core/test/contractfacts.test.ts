import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  contractFieldKey,
  contractOperationFor,
  contractTargetOf,
  describeContracts,
  operationSourceLines,
  validateText,
} from '../src/index.ts';
import { validateView } from './view.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.oecm.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const contracts = describeContracts(buildModel(demo));

const op = (key: string) => {
  const found = contracts.operations.get(key);
  if (!found) throw new Error(`The demo has ${key}`);
  return found;
};

describe('the contract facts of the demo', () => {
  it('reads the operations of every document, whatever the format', () => {
    expect(contracts.documents).toHaveLength(12);
    expect(contracts.operations.size).toBe(29);
    const kinds = new Set([...contracts.operations.values()].map((item) => item.kind));
    expect([...kinds].sort()).toEqual(['file', 'graphql', 'http', 'receive', 'rpc', 'send']);
    expect(
      contracts.documents
        .find((document) => document.id === 'wallet-funds-grpc')
        ?.operations.map((item) => item.key),
    ).toEqual([
      'wallet-funds-grpc/WalletFunds.ReserveFunds',
      'wallet-funds-grpc/WalletFunds.ApplyBalanceChange',
      'wallet-funds-grpc/WalletFunds.ReleaseFunds',
    ]);
  });

  it('finds the operation of every documented interaction', () => {
    expect([...contracts.byInteraction.keys()]).toHaveLength(29);
    expect(contracts.byInteraction.get('transfer-reserves-funds')).toEqual([
      'wallet-funds-grpc/WalletFunds.ReserveFunds',
    ]);
    expect(contracts.byInteraction.get('transfer-publishes-status')).toEqual([
      'transfer-events-asyncapi/publishTransferStatus',
    ]);
    expect(contracts.byInteraction.get('reconciliation-downloads-settlement')).toEqual([
      'settlement-file/settlement-YYYY-MM-DD.csv',
    ]);
  });

  it('knows one operation offered by two components in different environments', () => {
    const charge = op('provider-api/createCharge');
    expect(charge.providers).toEqual(['payment-provider', 'payment-sandbox']);
    expect(charge.uses.map((use) => use.environments)).toEqual([['Production'], ['Staging']]);
    expect(charge.uses[0]?.steps.map((step) => step.flowId)).toEqual(['top-up']);
  });

  it('lets a channel carry what producers send and consumers receive', () => {
    const receive = op('ledger-postings-asyncapi/receivePostingRequests');
    expect(receive.providers).toEqual(['ledger-postings']);
    expect(receive.uses[0]?.user).toBe('ledger-service');
    expect(receive.request?.fields.map((field) => field.name)).toEqual([
      'entryId',
      'idempotencyKey',
      'movementId',
      'postings',
    ]);
    expect(
      op('transfer-events-asyncapi/receiveTransferStatus').uses.map((use) => [
        use.user,
        use.provider,
      ]),
    ).toEqual([['notification-function', 'transfer-events']]);
  });

  it('finds the interactions without a contract, and the unused operations', () => {
    expect(contracts.gaps.map((gap) => gap.interactionId)).toEqual([
      'transfer-asks-risk',
      'ledger-reports-tax',
    ]);
    expect(contracts.gaps.every((gap) => gap.reason.length > 0)).toBe(true);
    expect(contracts.dataAccess).toHaveLength(5);
    expect(contracts.unused.map((item) => item.key)).toEqual([
      'public-api-openapi/getMoneyMovement',
      'wallet-activity-graphql/Query.wallet',
    ]);
    expect(op('public-api-openapi/getMoneyMovement').providers).toEqual(['api-gateway']);
  });

  it('reads payloads as field trees with references followed', () => {
    const topUp = op('public-api-openapi/startTopUp');
    expect(topUp.parameters[0]).toMatchObject({
      name: 'Idempotency-Key',
      location: 'header',
      required: true,
    });
    expect(topUp.request?.type).toBe('TopUpRequest');
    expect(topUp.responses.map((outcome) => outcome.status)).toEqual(['202', '422']);
    const amount = topUp.request?.fields.find((field) => field.name === 'amount');
    expect(amount?.definition).toBe('Money');
    expect(amount?.children.map((field) => field.name)).toEqual(['amount', 'currency']);
    expect(op('wallet-funds-grpc/WalletFunds.ReserveFunds').request?.fields[1]?.definition).toBe(
      'Money',
    );
    expect(
      op('settlement-file/settlement-YYYY-MM-DD.csv').request?.fields.find(
        (field) => field.name === 'type',
      )?.values,
    ).toEqual(['charge', 'refund']);
    const postings = op('ledger-postings-asyncapi/sendPostingRequests').request;
    expect(postings?.fields.find((field) => field.name === 'postings')?.children).toHaveLength(4);
    expect(postings?.examples).toHaveLength(3);
  });

  it('finds a field under each spelling, with every type it has', () => {
    expect(contractFieldKey('merchant_reference')).toBe(contractFieldKey('merchantReference'));
    const merchant = contracts.fields.find((item) => item.key === 'merchantreference');
    expect(merchant?.documents.sort()).toEqual(['provider-api', 'settlement-file']);
    const amount = contracts.fields.find((item) => item.key === 'amount');
    expect(amount?.types).toEqual(expect.arrayContaining(['string', 'Money', 'text column']));
    const wallet = contracts.fields.find((item) => item.key === 'walletid');
    expect(wallet?.names).toEqual(expect.arrayContaining(['walletId', 'wallet_id']));
  });

  it('knows the operations that use each definition', () => {
    const money = contracts.definitions.get('public-api-openapi#Money');
    expect(money?.usedBy).toEqual(
      expect.arrayContaining(['public-api-openapi/startTopUp', 'public-api-openapi/listWallets']),
    );
  });

  it('finds the source lines of an operation', () => {
    const document = contracts.documents.find((item) => item.id === 'public-api-openapi');
    if (!document) throw new Error('The demo has a public API');
    const lines = operationSourceLines(document, op('public-api-openapi/startTopUp'));
    const text = document.content.split('\n');
    expect(text[(lines?.start ?? 0) - 1]).toBe('    post:');
    expect(text[(lines?.end ?? 0) - 1]).toContain("$ref: '#/components/responses/Problem'");
  });
});

/** The contract facts of a small dataset, which must validate like any other. */
function factsOf(parts: Record<string, unknown>) {
  const result = validateView({
    dataset: { id: 'test', name: 'Test' },
    ...parts,
  });
  expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
  if (!result.dataset) throw new Error('The test dataset does not validate.');
  return describeContracts(buildModel(result.dataset));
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

describe('the contract facts of other datasets', () => {
  it('stops the tree at a definition that contains itself', () => {
    const facts = factsOf({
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
    const owner = facts.operations.get('api/openWallet')?.request?.fields[0];
    expect(owner?.children.map((field) => field.name)).toEqual(['name', 'referredBy', 'parts']);
    expect(owner?.children[1]?.circular).toBe(true);
    expect(owner?.children[1]?.children).toEqual([]);
  });

  it('reads the fields that a GraphQL schema starts with as its operations', () => {
    const schema = `
schema @link(url: "https://example.com/spec") { query: RootQuery, mutation: Mutation }

"What the shop answers."
type RootQuery {
  # Comments are left out.
  """
  One order. It is null
    when it is of another customer.
  """
  order(id: ID!, language: String = "en", filter: Filter = { states: [OPEN], max: 5 }): Order @cost(weight: 2)
  "The orders of a customer."
  orders(first: Int! = 20): [Order!]!
}
type Mutation { cancel(id: ID!): Order @deprecated(reason: "Use close") }
extend type RootQuery { search(words: [String!]!): [Result] }

type Order implements Node & Timed @key(fields: "id") {
  id: ID!, state: State!, lines(first: Int): [Line!]!, placedAt: DateTime
}
interface Node { id: ID! }
interface Timed { placedAt: DateTime }
type Line { product: Product!, order: Order! }
type Product { name: String!, price: Float, sold: Boolean! }
union Result = | Order | Product
enum State { "Not paid yet." OPEN PAID @deprecated }
input Filter { states: [State!], max: Int = 10 }
scalar DateTime @specifiedBy(url: "https://example.com/time")
directive @cost(weight: Int = 1) repeatable on FIELD_DEFINITION | OBJECT
type Subscribed { by: Node }`;
    const facts = factsOf({
      components: [service('a'), service('b')],
      documents: [document('shop', 'graphql', schema)],
      interactions: [
        call('a-reads', 'a', 'b', [{ documentId: 'shop', label: 'order' }]),
        call('a-cancels', 'a', 'b', [{ documentId: 'shop', label: 'Mutation.cancel' }]),
        call('a-asks', 'a', 'b', [{ documentId: 'shop', label: 'Order' }]),
      ],
    });
    const [shop] = facts.documents;
    expect(shop).toMatchObject({ family: 'GraphQL', description: 'What the shop answers.' });
    expect(shop?.operations.map((item) => [item.key, item.method, item.deprecated])).toEqual([
      ['shop/RootQuery.order', 'query', false],
      ['shop/RootQuery.orders', 'query', false],
      ['shop/RootQuery.search', 'query', false],
      ['shop/Mutation.cancel', 'mutation', true],
    ]);
    expect(facts.byInteraction).toEqual(
      new Map([
        ['a-reads', ['shop/RootQuery.order']],
        ['a-cancels', ['shop/Mutation.cancel']],
      ]),
    );
    expect(facts.gaps.map((gap) => gap.interactionId)).toEqual(['a-asks']);

    const order = facts.operations.get('shop/RootQuery.order');
    expect(order?.summary).toBe('One order. It is null\n  when it is of another customer.');
    expect(order?.request?.fields.map((field) => [field.name, field.type, field.required])).toEqual(
      [
        ['id', 'string (ID)', true],
        ['language', 'string', false],
        ['filter', 'Filter', false],
      ],
    );
    expect(order?.request?.fields[2]?.constraints).toEqual(['default { states: [OPEN], max: 5 }']);
    const result = order?.responses[0]?.payload;
    expect(result).toMatchObject({ type: 'Order', definition: 'Order', list: false });
    expect(result?.reaches).toEqual(['Order', 'State', 'Line', 'Product', 'DateTime']);
    const lines = result?.fields.find((field) => field.name === 'lines');
    expect(lines).toMatchObject({ type: 'array of Line', constraints: ['arguments: first'] });
    expect(lines?.children.map((field) => [field.name, field.circular ?? false])).toEqual([
      ['product', false],
      ['order', true],
    ]);
    expect(facts.operations.get('shop/RootQuery.search')?.responses[0]?.payload).toMatchObject({
      type: 'array of Result',
      list: true,
    });

    const types = new Map(shop?.definitions.map((item) => [item.name, item]));
    expect(types.get('Result')?.type).toBe('union of Order, Product');
    expect(types.get('Subscribed')?.fields[0]?.constraints).toEqual(['one of Order']);
    expect(types.get('State')).toMatchObject({ kind: 'enum', values: ['OPEN', 'PAID'] });
    expect(types.has('RootQuery')).toBe(false);

    const text = schema.split('\n');
    const shown = (key: string) => {
      const operation = facts.operations.get(key);
      const range = shop && operation && operationSourceLines(shop, operation);
      return range && text.slice(range.start - 1, range.end);
    };
    expect(shown('shop/RootQuery.orders')).toEqual([
      '  "The orders of a customer."',
      '  orders(first: Int! = 20): [Order!]!',
    ]);
    expect(shown('shop/RootQuery.order')).toHaveLength(5);
  });

  it('reads what it can of a GraphQL document that is cut off or holds no schema', () => {
    const operations = (content: string) =>
      factsOf({
        components: [service('a')],
        documents: [document('cut', 'graphql', content)],
      }).documents[0]?.operations.map((item) => item.name);
    expect(operations('type Query { a: Int, b(c: [Int = [1, {d: ')).toEqual(['a']);
    expect(operations('query Orders($id: ID!) { order(id: $id) { type id } }')).toEqual([]);
    expect(operations('type')).toEqual([]);
    expect(operations('{')).toEqual([]);
  });

  it('uses the receive operation for a channel target on the receiving side', () => {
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
    const facts = factsOf({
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
    expect(facts.operations.get('events/publishStatus')?.uses.map((use) => use.user)).toEqual([
      'producer',
    ]);
    expect(facts.operations.get('events/receiveStatus')?.uses.map((use) => use.user)).toEqual([
      'consumer',
    ]);
    expect(facts.documents[0]?.providers).toEqual(['topic']);
  });

  it('leaves a call whose targets name no operation without a contract, and says why', () => {
    const facts = factsOf({
      components: [service('a'), service('b'), service('c')],
      documents: [
        document(
          'api',
          'openapi',
          openApi(
            {
              '/orders': postWith('createOrder', { $ref: '#/components/schemas/Order' }),
              '/refunds': postWith('refund', { type: 'object' }),
            },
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
    expect(facts.gaps.map((gap) => [gap.interactionId, gap.reason])).toEqual([
      ['a-points-at-schema', 'It points at api, but at none of its operations.'],
    ]);
    // The address form of a procedure is a name for it too.
    expect(facts.operations.get('grpc/Orders.Cancel')?.uses.map((use) => use.user)).toEqual(['a']);
  });

  it('reads AsyncAPI 2: on publish the application receives, on subscribe it sends', () => {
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
    const facts = factsOf({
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
    expect(facts.operations.get('events/onStatus')?.kind).toBe('receive');
    const send = facts.operations.get('events/sendStatus');
    expect(send?.kind).toBe('send');
    expect(send?.uses.map((use) => use.user)).toEqual(['producer']);
    expect(send?.request?.fields.map((field) => field.name)).toEqual(['id']);
    expect(facts.definitions.get('events#changed')?.usedBy).toEqual([
      'events/onStatus',
      'events/sendStatus',
    ]);
  });

  it('reads webhooks as operations, and a redefined path parameter once', () => {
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
    const facts = factsOf({
      components: [service('a'), service('b')],
      documents: [document('api', 'openapi', api)],
      interactions: [
        call('b-notifies', 'b', 'a', [{ documentId: 'api', operationId: 'orderShipped' }]),
      ],
    });
    const webhook = facts.operations.get('api/orderShipped');
    expect(webhook?.webhook).toBe(true);
    expect(webhook?.uses.map((use) => use.user)).toEqual(['b']);
    expect(
      facts.operations
        .get('api/getOrder')
        ?.parameters.map((field) => [field.name, field.description]),
    ).toEqual([['id', 'The order.']]);
  });

  it('keeps procedures of the same name in two services apart', () => {
    const proto =
      'syntax = "proto3";\nservice Funds {\n  rpc Release(Id) returns (Id);\n}\nservice Holds {\n  rpc Release(Id) returns (Id);\n}\nmessage Id {\n  string id = 1;\n  map<string, string> labels = 2;\n}\n';
    const facts = factsOf({
      components: [service('a'), service('b')],
      documents: [document('grpc', 'protobuf', proto)],
      interactions: [
        call('a-releases', 'a', 'b', [{ documentId: 'grpc', label: 'Funds.Release' }]),
      ],
    });
    expect(facts.documents[0]?.operations.map((item) => item.key)).toEqual([
      'grpc/Funds.Release',
      'grpc/Holds.Release',
    ]);
    expect(facts.operations.get('grpc/Funds.Release')?.uses).toHaveLength(1);
    expect(facts.operations.get('grpc/Holds.Release')?.uses).toHaveLength(0);
    expect(facts.operations.get('grpc/Funds.Release')?.request?.fields[1]?.type).toBe(
      'map of string to string',
    );
  });

  it('counts a definition reached through allOf as used', () => {
    const facts = factsOf({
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
    expect(facts.definitions.get('api#Amount')?.usedBy).toEqual(['api/charge']);
  });

  it('shows the fields of alternatives as optional, and null as a word', () => {
    const facts = factsOf({
      components: [service('a'), service('b')],
      documents: [
        document(
          'api',
          'openapi',
          openApi(
            {
              '/payments': postWith('pay', {
                oneOf: [
                  { type: 'object', required: ['card'], properties: { card: { type: 'string' } } },
                  { type: 'object', required: ['iban'], properties: { iban: { type: 'string' } } },
                ],
              }),
              '/notes': postWith('note', {
                type: 'object',
                properties: {
                  money: { oneOf: [{ $ref: '#/components/schemas/Money' }, { type: 'null' }] },
                  kind: { const: 'top-up' },
                },
              }),
            },
            { Money: { type: 'object' } },
          ),
        ),
      ],
      interactions: [call('a-pays', 'a', 'b', [{ documentId: 'api', operationId: 'pay' }])],
    });
    expect(
      facts.operations.get('api/pay')?.request?.fields.map((field) => [field.name, field.required]),
    ).toEqual([
      ['card', false],
      ['iban', false],
    ]);
    const note = facts.operations.get('api/note')?.request?.fields;
    expect(note?.map((field) => field.type)).toEqual(['Money or null', 'exactly "top-up"']);
  });

  it('treats access to a data store of another kind as data access, not a gap', () => {
    const facts = factsOf({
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
    expect(facts.dataAccess).toEqual(['a-caches']);
    expect(facts.gaps).toEqual([]);
  });

  it('names the channel as the reason for a message without a contract', () => {
    const facts = factsOf({
      components: [
        service('consumer', { documentation: [{ documentId: 'api' }] }),
        { id: 'topic', name: 'Topic', kind: 'channel' },
      ],
      documents: [document('api', 'openapi', openApi({}))],
      interactions: [
        { ...call('consumes', 'topic', 'consumer'), protocol: 'sns', pattern: 'publish-subscribe' },
      ],
    });
    expect(facts.gaps[0]?.reason).toBe('Topic has no documented contract.');
  });

  it('finds the fields of a list payload inside its items', () => {
    const facts = factsOf({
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
    const payload = facts.operations.get('api/listWallets')?.responses[0]?.payload;
    expect(payload?.list).toBe(true);
    expect(facts.fields.find((item) => item.key === 'walletid')?.uses[0]?.path).toEqual([
      'walletId',
    ]);
  });
});

describe('targets of contract operations', () => {
  it('name every operation of the demo so that it is found again', () => {
    const model = buildModel(demo);
    for (const operation of describeContracts(model).operations.values()) {
      const target = contractTargetOf(model, operation);
      expect(contractOperationFor(model, target)?.key, operation.key).toBe(operation.key);
    }
  });
});
