import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  flattenSteps,
  flowsInvolving,
  inspectDocument,
  locateTarget,
  referenceClosure,
  validateText,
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
const inspected = (id: string) => {
  const document = model.documents.get(id);
  if (!document) throw new Error(`missing document ${id}`);
  return inspectDocument(document);
};

describe('locateTarget', () => {
  it('finds OpenAPI operations by operationId and by method and path', () => {
    const publicApi = inspected('public-api-openapi');
    expect(
      locateTarget(publicApi, { documentId: 'public-api-openapi', operationId: 'startTopUp' }),
    ).toMatchObject({
      pointer: '/paths/~1top-ups/post',
      label: 'POST /top-ups (startTopUp)',
    });
    expect(
      locateTarget(publicApi, {
        documentId: 'public-api-openapi',
        method: 'get',
        path: '/transfers/{movementId}',
      })?.label,
    ).toBe('GET /transfers/{movementId}');
  });

  it('finds AsyncAPI operations, channels and messages', () => {
    const postings = inspected('ledger-postings-asyncapi');
    expect(
      locateTarget(postings, { documentId: 'x', operationId: 'receivePostingRequests' })?.pointer,
    ).toBe('/operations/receivePostingRequests');
    expect(
      locateTarget(postings, {
        documentId: 'x',
        channel: 'ledgerPostings',
        message: 'postingRequested',
      })?.pointer,
    ).toBe('/channels/ledgerPostings/messages/postingRequested');
  });

  it('returns undefined for targets that do not exist', () => {
    expect(
      locateTarget(inspected('public-api-openapi'), { documentId: 'x', operationId: 'nothing' }),
    ).toBeUndefined();
  });
});

describe('referenceClosure', () => {
  it('collects every definition an operation needs, each once', () => {
    const publicApi = inspected('public-api-openapi');
    const operation = locateTarget(publicApi, { documentId: 'x', operationId: 'startTopUp' });
    const pointers = referenceClosure(publicApi.value, operation?.value).map(
      (item) => item.pointer,
    );
    expect(pointers).toEqual([
      '/components/parameters/IdempotencyKey',
      '/components/schemas/TopUpRequest',
      '/components/schemas/MoneyMovement',
      '/components/responses/Problem',
      '/components/schemas/Money',
      '/components/schemas/Problem',
    ]);
  });
});

describe('flows', () => {
  it('lists steps in reading order with branch context', () => {
    const topUp = model.flows.get('top-up');
    if (!topUp) throw new Error('missing flow');
    const entries = flattenSteps(topUp.steps);
    const rejected = entries.find((entry) => entry.step.id === 'reject-top-up');
    expect(rejected).toMatchObject({ depth: 1, context: 'Rejected by risk rules' });
    const duplicate = entries.find((entry) => entry.step.id === 'ignore-duplicate');
    expect(duplicate?.context).toBe('The eventId was already processed (duplicate callback)');
    expect(entries.find((entry) => entry.step.id === 'mark-charge-failed')?.context).toBe(
      'If it fails',
    );
  });

  it('finds the flows a component takes part in', () => {
    expect(flowsInvolving(model, 'ledger-service').map((flow) => flow.id)).toEqual([
      'book-journal-entry',
      'nightly-reconciliation',
    ]);
  });
});
