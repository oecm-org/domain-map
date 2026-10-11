import type { Dataset, Document, DocTarget } from '@domain-map/schema';
import { parseDocument } from 'yaml';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { isRecord } from './guards.ts';
import { firstLine } from './parse.ts';
import { joinPointer, resolvePointer } from './pointer.ts';

type Format = Document['format'];

/** Formats whose content is JSON or YAML and can be inspected. */
const STRUCTURED_FORMATS: readonly Format[] = ['openapi', 'asyncapi', 'json-schema', 'avro'];
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];

type TargetMode = 'operationId' | 'method/path' | 'channel' | 'pointer';

const MODE_FORMATS: Record<TargetMode, readonly Format[]> = {
  operationId: ['openapi', 'asyncapi'],
  'method/path': ['openapi'],
  channel: ['asyncapi'],
  pointer: STRUCTURED_FORMATS,
};

export interface TargetIndex {
  operationIds: Set<string>;
  /** Entries like "post /orders". */
  methodPaths: Set<string>;
  /** Channel name or key mapped to the message keys it carries. */
  channels: Map<string, Set<string>>;
}

export interface InspectedDocument {
  format: Format;
  /** Parsed content of structured formats. */
  value?: unknown;
  index?: TargetIndex;
  parseError?: string;
}

/** Parses an embedded document and indexes the operations, messages and channels it defines. */
export function inspectDocument(document: Document): InspectedDocument {
  if (!STRUCTURED_FORMATS.includes(document.format)) return { format: document.format };
  const parsed = parseDocument(document.content, { schema: 'core', uniqueKeys: true });
  const problem = parsed.errors[0];
  if (problem) return { format: document.format, parseError: firstLine(problem.message) };
  let value: unknown;
  try {
    value = parsed.toJS({ maxAliasCount: 100 });
  } catch (error) {
    return {
      format: document.format,
      parseError: error instanceof Error ? error.message : String(error),
    };
  }
  return { format: document.format, value, index: indexTargets(document.format, value) };
}

/** Checks embedded documents, their internal references and every documentation target. */
export function documentDiagnostics(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const inspected = new Map<string, InspectedDocument>();

  dataset.documents?.forEach((document, index) => {
    const contentPath = joinPointer('', 'documents', index, 'content');
    const result = inspectDocument(document);
    inspected.set(document.id, result);
    if (result.parseError !== undefined) {
      diagnostics.push(
        createDiagnostic(
          'document-parse-error',
          contentPath,
          `document '${document.id}' cannot be parsed as ${document.format}: ${result.parseError}`,
        ),
      );
    } else if (result.value !== undefined) {
      diagnostics.push(...internalReferences(document.id, result.value, contentPath));
    }
  });

  const check = (target: DocTarget, path: string) => {
    const result = checkTarget(target, path, inspected.get(target.documentId));
    if (result) diagnostics.push(result);
  };
  dataset.components?.forEach((component, index) =>
    component.documentation?.forEach((target, targetIndex) =>
      check(target, joinPointer('', 'components', index, 'documentation', targetIndex)),
    ),
  );
  dataset.interactions?.forEach((interaction, index) =>
    interaction.targets?.forEach((target, targetIndex) =>
      check(target, joinPointer('', 'interactions', index, 'targets', targetIndex)),
    ),
  );

  return diagnostics;
}

function checkTarget(
  target: DocTarget,
  path: string,
  document: InspectedDocument | undefined,
): Diagnostic | undefined {
  // Unknown documents are reported by the reference checks.
  if (!document) return undefined;

  const modes: TargetMode[] = [];
  if (target.operationId !== undefined) modes.push('operationId');
  if (target.method !== undefined || target.path !== undefined) modes.push('method/path');
  if (target.channel !== undefined) modes.push('channel');
  if (target.pointer !== undefined) modes.push('pointer');

  const [mode] = modes;
  if (mode === undefined) return undefined;
  if (modes.length > 1) {
    return createDiagnostic(
      'invalid-doc-target',
      path,
      `use only one of operationId, method with path, channel or pointer (found ${modes.join(', ')})`,
    );
  }
  if (!MODE_FORMATS[mode].includes(document.format)) {
    return createDiagnostic(
      'invalid-doc-target',
      path,
      `${mode} targets are not available for ${document.format} documents`,
    );
  }
  if (!document.index) return undefined;

  const where = `in document '${target.documentId}'`;
  switch (mode) {
    case 'operationId':
      if (document.index.operationIds.has(target.operationId ?? '')) return undefined;
      return unknownTarget(
        path,
        'operationId',
        `operation '${target.operationId}' does not exist ${where}`,
      );
    case 'method/path': {
      if (document.index.methodPaths.has(`${target.method} ${target.path}`)) return undefined;
      const label = `${target.method?.toUpperCase()} ${target.path}`;
      return unknownTarget(path, 'path', `operation '${label}' does not exist ${where}`);
    }
    case 'channel': {
      const messages = document.index.channels.get(target.channel ?? '');
      if (!messages) {
        return unknownTarget(
          path,
          'channel',
          `channel '${target.channel}' does not exist ${where}`,
        );
      }
      if (target.message === undefined || messages.has(target.message)) return undefined;
      return unknownTarget(
        path,
        'message',
        `message '${target.message}' does not exist in channel '${target.channel}' ${where}`,
      );
    }
    case 'pointer':
      if (resolvePointer(document.value, target.pointer ?? '').found) return undefined;
      return unknownTarget(path, 'pointer', `'${target.pointer}' does not exist ${where}`);
  }
}

function unknownTarget(path: string, property: string, message: string): Diagnostic {
  return createDiagnostic('unknown-doc-target', joinPointer(path, property), message);
}

function indexTargets(format: Format, value: unknown): TargetIndex {
  const index: TargetIndex = {
    operationIds: new Set(),
    methodPaths: new Set(),
    channels: new Map(),
  };
  if (!isRecord(value)) return index;
  if (format === 'openapi') {
    indexOpenApiPathItems(index, value['paths'], true);
    indexOpenApiPathItems(index, value['webhooks'], false);
  } else if (format === 'asyncapi') {
    if (String(value['asyncapi'] ?? '').startsWith('2.')) indexAsyncApi2(index, value);
    else indexAsyncApi3(index, value);
  }
  return index;
}

function indexOpenApiPathItems(index: TargetIndex, items: unknown, withPaths: boolean): void {
  if (!isRecord(items)) return;
  for (const [route, item] of Object.entries(items)) {
    if (!isRecord(item)) continue;
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!isRecord(operation)) continue;
      if (withPaths) index.methodPaths.add(`${method} ${route}`);
      if (typeof operation['operationId'] === 'string')
        index.operationIds.add(operation['operationId']);
    }
  }
}

function indexAsyncApi3(index: TargetIndex, value: Record<string, unknown>): void {
  if (isRecord(value['operations'])) {
    for (const key of Object.keys(value['operations'])) index.operationIds.add(key);
  }
  if (!isRecord(value['channels'])) return;
  for (const [key, channel] of Object.entries(value['channels'])) {
    const messages = isRecord(channel) && isRecord(channel['messages']) ? channel['messages'] : {};
    index.channels.set(key, new Set(Object.keys(messages)));
  }
}

function indexAsyncApi2(index: TargetIndex, value: Record<string, unknown>): void {
  if (!isRecord(value['channels'])) return;
  for (const [name, channel] of Object.entries(value['channels'])) {
    const messages = new Set<string>();
    if (isRecord(channel)) {
      for (const kind of ['publish', 'subscribe']) {
        const operation = channel[kind];
        if (!isRecord(operation)) continue;
        if (typeof operation['operationId'] === 'string')
          index.operationIds.add(operation['operationId']);
        for (const message of messageList(operation['message'])) {
          const key = messageKey(message);
          if (key !== undefined) messages.add(key);
        }
      }
    }
    index.channels.set(name, messages);
  }
}

function messageList(message: unknown): unknown[] {
  if (!isRecord(message)) return [];
  return Array.isArray(message['oneOf']) ? message['oneOf'] : [message];
}

/** AsyncAPI 2 messages are identified by component name, messageId or name. */
function messageKey(message: unknown): string | undefined {
  if (!isRecord(message)) return undefined;
  const ref = message['$ref'];
  if (typeof ref === 'string') return decodeSegment(ref.split('/').pop() ?? '');
  if (typeof message['messageId'] === 'string') return message['messageId'];
  if (typeof message['name'] === 'string') return message['name'];
  return undefined;
}

/** Reports references that point outside the document or to nothing inside it, once per value. */
function internalReferences(documentId: string, root: unknown, contentPath: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const reported = new Set<string>();
  const stack: { node: unknown; pointer: string }[] = [{ node: root, pointer: '' }];

  while (stack.length > 0) {
    const { node, pointer } = stack.pop() as { node: unknown; pointer: string };
    if (Array.isArray(node)) {
      node.forEach((child, index) =>
        stack.push({ node: child, pointer: joinPointer(pointer, index) }),
      );
      continue;
    }
    if (!isRecord(node)) continue;
    for (const [key, child] of Object.entries(node)) {
      if (key === '$ref' && typeof child === 'string' && !reported.has(child)) {
        const diagnostic = checkReference(documentId, root, child, pointer || '/', contentPath);
        if (diagnostic) {
          reported.add(child);
          diagnostics.push(diagnostic);
        }
      } else {
        stack.push({ node: child, pointer: joinPointer(pointer, key) });
      }
    }
  }
  return diagnostics.reverse();
}

function checkReference(
  documentId: string,
  root: unknown,
  ref: string,
  location: string,
  contentPath: string,
): Diagnostic | undefined {
  if (!ref.startsWith('#')) {
    return createDiagnostic(
      'external-reference',
      contentPath,
      `document '${documentId}' refers to '${ref}' (at ${location}); only internal references are resolved`,
    );
  }
  // Plain-name fragments (#anchor) are not checked.
  if (ref !== '#' && !ref.startsWith('#/')) return undefined;
  let pointer: string;
  try {
    pointer = decodeURIComponent(ref.slice(1));
  } catch {
    pointer = ref.slice(1);
  }
  if (resolvePointer(root, pointer).found) return undefined;
  return createDiagnostic(
    'broken-reference',
    contentPath,
    `document '${documentId}' refers to '${ref}' (at ${location}), which does not exist`,
  );
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment).replaceAll('~1', '/').replaceAll('~0', '~');
  } catch {
    return segment;
  }
}
