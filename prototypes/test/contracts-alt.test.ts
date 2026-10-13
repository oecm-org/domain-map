import { describe, expect, test } from 'vitest';
import { contracts, exampleOf, fieldKey, sourceLines } from '../shared/contracts-alt.ts';

const op = (key: string) => {
  const found = contracts.operations.get(key);
  if (!found) throw new Error(`The demo has ${key}`);
  return found;
};

describe('reads the contracts of the demo', () => {
  test('every document gives its operations, whatever the format', () => {
    expect(contracts.documents).toHaveLength(10);
    expect(contracts.operations.size).toBe(24);
    const kinds = new Set([...contracts.operations.values()].map((item) => item.kind));
    expect([...kinds].sort()).toEqual(['file', 'http', 'receive', 'rpc', 'send']);
  });

  test('every documented interaction finds its operation', () => {
    const documented = [...contracts.byInteraction.keys()];
    expect(documented).toHaveLength(24);
    expect(contracts.byInteraction.get('transfer-reserves-funds')).toEqual([
      'wallet-funds-grpc/ReserveFunds',
    ]);
    expect(contracts.byInteraction.get('transfer-publishes-status')).toEqual([
      'transfer-events-asyncapi/publishTransferStatus',
    ]);
    expect(contracts.byInteraction.get('reconciliation-downloads-settlement')).toEqual([
      'settlement-file/settlement-YYYY-MM-DD.csv',
    ]);
  });

  test('one operation is offered by two components in different environments', () => {
    const charge = op('provider-api/createCharge');
    expect(charge.providers).toEqual(['payment-provider', 'payment-sandbox']);
    expect(charge.uses.map((use) => use.environments)).toEqual([['Production'], ['Staging']]);
  });

  test('a channel carries the messages its producers send and its consumers receive', () => {
    const receive = op('ledger-postings-asyncapi/receivePostingRequests');
    expect(receive.providers).toEqual(['ledger-postings']);
    expect(receive.uses[0]?.user).toBe('ledger-service');
    expect(receive.request?.fields.map((field) => field.name)).toEqual([
      'entryId',
      'idempotencyKey',
      'movementId',
      'postings',
    ]);
  });

  test('finds the interactions without a contract and the operations nobody uses', () => {
    expect(contracts.gaps.map((gap) => gap.interactionId)).toEqual([
      'gateway-routes-sign-in',
      'gateway-checks-token',
      'transfer-asks-risk',
      'ledger-reports-tax',
    ]);
    expect(contracts.unused.map((item) => item.key)).toEqual([
      'public-api-openapi/getMoneyMovement',
    ]);
  });

  test('payloads are field trees with references followed', () => {
    const topUp = op('public-api-openapi/startTopUp');
    expect(topUp.parameters[0]).toMatchObject({
      name: 'Idempotency-Key',
      location: 'header',
      required: true,
    });
    const amount = topUp.request?.fields.find((field) => field.name === 'amount');
    expect(amount?.definition).toBe('Money');
    expect(amount?.children.map((field) => field.name)).toEqual(['amount', 'currency']);
    expect(op('wallet-funds-grpc/ReserveFunds').request?.fields[1]?.definition).toBe('Money');
    expect(
      op('settlement-file/settlement-YYYY-MM-DD.csv').request?.fields.find(
        (field) => field.name === 'type',
      )?.values,
    ).toEqual(['charge', 'refund']);
  });

  test('a field is found under each spelling, with every type it has', () => {
    expect(fieldKey('merchant_reference')).toBe(fieldKey('merchantReference'));
    const merchant = contracts.fields.find((item) => item.key === 'merchantreference');
    expect(merchant?.documents.sort()).toEqual(['provider-api', 'settlement-file']);
    const amount = contracts.fields.find((item) => item.key === 'amount');
    expect(amount?.types).toEqual(expect.arrayContaining(['string', 'Money', 'text column']));
  });

  test('examples come from the document first, then from the fields', () => {
    expect(exampleOf(op('ledger-postings-asyncapi/sendPostingRequests').request!).written).toBe(
      true,
    );
    expect(exampleOf(op('public-api-openapi/startTopUp').request!).value).toMatchObject({
      amount: { currency: 'EUR' },
    });
  });

  test('finds the source lines of an operation', () => {
    const document = contracts.documents.find((item) => item.id === 'public-api-openapi');
    if (!document) throw new Error('The demo has a public API');
    const lines = sourceLines(document, op('public-api-openapi/startTopUp'));
    const text = document.content.split('\n');
    expect(text[(lines?.start ?? 0) - 1]).toBe('    post:');
    expect(text[(lines?.end ?? 0) - 1]).toContain("$ref: '#/components/responses/Problem'");
  });
});
