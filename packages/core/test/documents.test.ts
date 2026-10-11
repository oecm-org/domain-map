import { describe, expect, it } from 'vitest';
import { inspectDocument, validateDataset, type Dataset, type Document } from '../src/index.ts';

const document = (format: Document['format'], content: string): Document => ({
  id: 'doc',
  name: 'Document',
  format,
  content,
});

describe('inspectDocument', () => {
  it('indexes AsyncAPI 2 operations, channels and messages', () => {
    const result = inspectDocument(
      document(
        'asyncapi',
        `
asyncapi: 2.6.0
info: { title: Events, version: 1.0.0 }
channels:
  user/signed-up:
    subscribe:
      operationId: onUserSignedUp
      message: { $ref: '#/components/messages/UserSignedUp' }
  user/deleted:
    publish:
      operationId: publishUserDeleted
      message:
        oneOf:
          - { messageId: userDeleted, payload: { type: object } }
          - { name: userPurged, payload: { type: object } }
components:
  messages:
    UserSignedUp: { payload: { type: object } }
`,
      ),
    );
    expect([...(result.index?.operationIds ?? [])].sort()).toEqual([
      'onUserSignedUp',
      'publishUserDeleted',
    ]);
    expect(result.index?.channels.get('user/signed-up')).toEqual(new Set(['UserSignedUp']));
    expect(result.index?.channels.get('user/deleted')).toEqual(
      new Set(['userDeleted', 'userPurged']),
    );
  });

  it('indexes OpenAPI paths and webhooks', () => {
    const result = inspectDocument(
      document(
        'openapi',
        `
openapi: 3.1.0
info: { title: API, version: 1.0.0 }
paths:
  /items/{id}:
    get: { operationId: getItem, responses: {} }
    query: { operationId: searchItems, responses: {} }
webhooks:
  itemChanged:
    post: { operationId: onItemChanged, responses: {} }
`,
      ),
    );
    expect(result.index?.methodPaths).toEqual(new Set(['get /items/{id}', 'query /items/{id}']));
    expect(result.index?.operationIds).toEqual(
      new Set(['getItem', 'searchItems', 'onItemChanged']),
    );
  });

  it('does not inspect unstructured formats', () => {
    expect(inspectDocument(document('protobuf', 'syntax = "proto3";'))).toEqual({
      format: 'protobuf',
    });
  });
});

describe('document references', () => {
  const dataset = (content: string): Dataset => ({
    specVersion: '0.1',
    dataset: { id: 'refs', name: 'References' },
    documents: [document('json-schema', content)],
  });
  const codes = (content: string) =>
    validateDataset(dataset(content)).diagnostics.map((item) => item.code);

  it('resolves escaped and percent-encoded pointers', () => {
    const content = JSON.stringify({
      $defs: { 'a/b': { type: 'string' }, 'Order Line': { type: 'object' } },
      properties: {
        first: { $ref: '#/$defs/a~1b' },
        second: { $ref: '#/$defs/Order%20Line' },
        third: { $ref: '#anchor' },
      },
    });
    expect(codes(content)).toEqual([]);
  });

  it('reports each broken or external reference once', () => {
    const content = JSON.stringify({
      properties: {
        a: { $ref: '#/$defs/missing' },
        b: { $ref: '#/$defs/missing' },
        c: { $ref: 'https://example.com/schema.json' },
      },
    });
    expect(codes(content).sort()).toEqual(['broken-reference', 'external-reference']);
  });
});
