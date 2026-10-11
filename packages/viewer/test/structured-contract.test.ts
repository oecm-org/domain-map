import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown, safeHref } from '../src/contracts/custom/markdown.ts';
import { findType, parseProto } from '../src/contracts/custom/proto.ts';
import {
  constraints,
  hasStructure,
  referencesIn,
  resolve,
  typeSummary,
} from '../src/contracts/custom/schema.ts';

const contracts = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'src',
  'contracts',
);

describe('schema summaries', () => {
  const root = {
    components: {
      schemas: {
        Money: { type: 'object', properties: { amount: { type: 'string' } } },
        Posting: { type: 'object', properties: { side: { enum: ['debit', 'credit'] } } },
        Loop: { type: 'object', properties: { next: { $ref: '#/components/schemas/Loop' } } },
      },
    },
  };

  it('names types the way a reader thinks of them', () => {
    expect(typeSummary(root, { $ref: '#/components/schemas/Money' })).toBe('Money');
    expect(
      typeSummary(root, { type: 'array', items: { $ref: '#/components/schemas/Posting' } }),
    ).toBe('array of Posting');
    expect(typeSummary(root, { type: 'string', format: 'date-time' })).toBe('string (date-time)');
    expect(typeSummary(root, { type: ['string', 'null'] })).toBe('string or null');
    expect(typeSummary(root, { additionalProperties: { type: 'integer' } })).toBe('map of integer');
    expect(
      typeSummary(root, { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Money' }] }),
    ).toBe('string or Money');
    expect(typeSummary(root, { $ref: 'other.yaml#/Thing' })).toBe('defined in other.yaml#/Thing');
  });

  it('puts limits into words', () => {
    expect(constraints({ type: 'string', pattern: '^[A-Z]{3}$', maxLength: 3 })).toEqual([
      'matches ^[A-Z]{3}$',
      'at most 3 characters',
    ]);
    expect(constraints({ type: 'array', minItems: 2, uniqueItems: true })).toEqual([
      'at least 2 items',
      'no duplicates',
    ]);
  });

  it('follows references and stops at circular ones', () => {
    expect(resolve(root, { $ref: '#/components/schemas/Money' }).refs).toEqual([
      '/components/schemas/Money',
    ]);
    expect(resolve(root, { $ref: '#/components/schemas/Nothing' }).missing).toBe(
      '/components/schemas/Nothing',
    );
    expect(hasStructure(root, { $ref: '#/components/schemas/Loop' })).toBe(true);
    expect(hasStructure(root, { type: 'array', items: { type: 'string' } })).toBe(false);
    expect(referencesIn(root.components.schemas)).toEqual(['/components/schemas/Loop']);
  });
});

describe('protobuf reader', () => {
  const file = parseProto(readFileSync(join(contracts, 'wallet-funds.proto'), 'utf8'));

  it('reads services with their procedures and comments', () => {
    expect(file.package).toBe('wallet.funds.v1');
    expect(file.services.map((service) => service.name)).toEqual(['WalletFunds']);
    const reserve = file.services[0]?.rpcs.find((rpc) => rpc.name === 'ReserveFunds');
    expect(reserve).toMatchObject({
      request: 'ReserveFundsRequest',
      response: 'Reservation',
      comment: 'Moves an amount from the available to the reserved balance.',
    });
    expect(file.services[0]?.rpcs).toHaveLength(3);
  });

  it('reads messages and their fields', () => {
    const request = findType(file, 'ReserveFundsRequest');
    expect(request && 'fields' in request ? request.fields.map((field) => field.name) : []).toEqual(
      ['wallet_id', 'amount', 'idempotency_key'],
    );
    expect(findType(file, 'wallet.funds.v1.Money')).toBeDefined();
  });

  it('handles nesting, enums, oneofs, maps and options', () => {
    const nested = parseProto(`
      syntax = "proto3";
      service S { rpc Watch(stream In) returns (stream Out) { option deprecated = true; } }
      message In {
        // The kind of change.
        enum Kind { KIND_UNSPECIFIED = 0; KIND_ADDED = 1; }
        message Detail { string text = 1; }
        Kind kind = 1;
        repeated Detail details = 2;
        map<string, int64> totals = 3;
        oneof target { string wallet_id = 4; string account_id = 5; }
      }
      message Out {}
    `);
    expect(nested.services[0]?.rpcs[0]).toMatchObject({
      requestStream: true,
      responseStream: true,
    });
    expect(findType(nested, 'Kind', 'In')).toMatchObject({
      name: 'In.Kind',
      comment: 'The kind of change.',
    });
    const input = nested.messages.get('In');
    expect(
      input?.fields.map((field) => `${field.label ?? ''} ${field.type} ${field.name}`.trim()),
    ).toEqual([
      'In.Kind kind'.replace('In.', ''),
      'repeated Detail details',
      'map<string,int64> totals',
      'one of target string wallet_id',
      'one of target string account_id',
    ]);
    expect(nested.messages.get('Out')?.fields).toEqual([]);
  });
});

describe('markdown reader', () => {
  it('reads the blocks of the settlement file description', () => {
    const blocks = parseMarkdown(readFileSync(join(contracts, 'settlement-file.md'), 'utf8'));
    expect(blocks.map((block) => block.kind)).toEqual([
      'heading',
      'paragraph',
      'table',
      'paragraph',
    ]);
    const table = blocks[2];
    expect(table?.kind === 'table' ? table.rows.length : 0).toBe(6);
  });

  it('reads inline code, emphasis and links without interpreting HTML', () => {
    expect(
      parseInline(
        'Use `eventId` to **ignore** <b>duplicates</b>, see [docs](https://example.com).',
      ),
    ).toEqual([
      { kind: 'text', text: 'Use ' },
      { kind: 'code', text: 'eventId' },
      { kind: 'text', text: ' to ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'ignore' }] },
      { kind: 'text', text: ' <b>duplicates</b>, see ' },
      { kind: 'link', href: 'https://example.com', children: [{ kind: 'text', text: 'docs' }] },
      { kind: 'text', text: '.' },
    ]);
    expect(safeHref('javascript:alert(1)')).toBeUndefined();
    expect(safeHref('https://example.com')).toBe('https://example.com');
  });

  it('reads lists and code blocks', () => {
    const blocks = parseMarkdown('- one\n- two\n  continued\n\n```\ncode\n```\n');
    expect(blocks).toEqual([
      {
        kind: 'list',
        ordered: false,
        items: [[{ kind: 'text', text: 'one' }], [{ kind: 'text', text: 'two continued' }]],
      },
      { kind: 'code', text: 'code' },
    ]);
  });
});
