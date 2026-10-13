import { describe, expect, test } from 'vitest';
import {
  catalog,
  contractDocument,
  fieldGroup,
  operation,
  searchFields,
  unused,
} from '../shared/contracts.ts';
import { pathText } from '../shared/schemas.ts';

describe('the contract catalog of the demo', () => {
  test('every document gives its operations, a Markdown document one for the whole file', () => {
    expect(catalog.documents).toHaveLength(10);
    expect(contractDocument('public-api-openapi')?.operations).toHaveLength(7);
    expect(contractDocument('wallet-funds-grpc')?.operations).toEqual([
      'wallet-funds-grpc/WalletFunds.ReserveFunds',
      'wallet-funds-grpc/WalletFunds.ApplyBalanceChange',
      'wallet-funds-grpc/WalletFunds.ReleaseFunds',
    ]);
    expect(contractDocument('transfer-events-asyncapi')?.operations).toHaveLength(2);
    expect(operation('settlement-file/file')?.address).toBe('settlement-YYYY-MM-DD.csv');
  });

  test('each documentation target of an interaction becomes a use of its operation', () => {
    const charge = operation('provider-api/createCharge');
    expect(charge?.uses.map((use) => use.interactionId)).toEqual([
      'transfer-charges-card',
      'transfer-charges-sandbox',
    ]);
    expect(charge?.providers).toEqual(['payment-provider', 'payment-sandbox']);
    expect(charge?.flows).toEqual(['top-up']);
    expect(operation('wallet-funds-grpc/WalletFunds.ReserveFunds')?.uses[0]?.user).toBe(
      'transfer-service',
    );
  });

  test('a message sent to a channel uses its send operation, a receiver its receive operation', () => {
    const publish = operation('transfer-events-asyncapi/publishTransferStatus');
    expect(publish?.uses.map((use) => [use.user, use.role])).toEqual([
      ['transfer-service', 'sends'],
    ]);
    const receive = operation('transfer-events-asyncapi/receiveTransferStatus');
    expect(receive?.uses.map((use) => [use.user, use.role, use.other])).toEqual([
      ['notification-function', 'receives', 'transfer-events'],
    ]);
  });

  test('calls without a contract and operations nobody uses are found', () => {
    expect(catalog.uncovered.map((call) => call.interactionId)).toEqual([
      'gateway-routes-sign-in',
      'gateway-checks-token',
      'transfer-asks-risk',
      'ledger-reports-tax',
    ]);
    expect(catalog.dataAccess).toHaveLength(4);
    expect(unused.map((item) => item.key)).toEqual(['public-api-openapi/getMoneyMovement']);
    expect(operation('public-api-openapi/getMoneyMovement')?.providers).toEqual(['api-gateway']);
  });

  test('payloads list their fields with references followed', () => {
    const topUp = operation('public-api-openapi/startTopUp');
    expect(topUp?.payloads.map((payload) => payload.label)).toEqual([
      'Parameters',
      'Request body',
      'Response 202',
      'Response 422',
    ]);
    const body = topUp?.payloads[1];
    expect(body?.type).toBe('TopUpRequest');
    const amount = body?.fields.find((field) => field.name === 'amount');
    expect(amount?.definition).toBe('Money');
    expect(amount?.children.map((field) => field.name)).toEqual(['amount', 'currency']);
    const postings = operation('ledger-postings-asyncapi/sendPostingRequests')?.payloads[0];
    expect(postings?.fields.find((field) => field.name === 'postings')?.children).toHaveLength(4);
    expect(postings?.examples).toHaveLength(3);
  });

  test('a field is found wherever it occurs, whatever its spelling', () => {
    const wallet = fieldGroup('walletid');
    expect(wallet?.names).toEqual(expect.arrayContaining(['walletId', 'wallet_id']));
    expect(wallet?.documents).toBeGreaterThanOrEqual(4);
    const movement = searchFields('movementId')[0];
    expect(movement?.key).toBe('movementid');
    const paths = movement?.occurrences.map((item) => pathText(item.path));
    expect(paths).toContain('movementId');
    expect(fieldGroup('amount')?.types).toEqual(expect.arrayContaining(['Money', 'string']));
  });

  test('definitions know the operations that use them', () => {
    const money = contractDocument('public-api-openapi')?.definitions.find(
      (definition) => definition.name === 'Money',
    );
    expect(money?.usedBy).toEqual(
      expect.arrayContaining(['public-api-openapi/startTopUp', 'public-api-openapi/listWallets']),
    );
  });
});
