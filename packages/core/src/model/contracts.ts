import type { DocTarget } from '@domain-map/schema';
import type { InspectedDocument } from '../documents.ts';
import { isRecord } from '../guards.ts';
import { joinPointer, resolvePointer } from '../pointer.ts';
import type { DatasetModel } from './model.ts';

/** A short label for a documentation target, such as "startTopUp" or "GET /wallets". */
export function targetLabel(model: DatasetModel, target: DocTarget): string {
  if (target.label && !hasLocator(target)) return target.label;
  if (target.operationId) return target.operationId;
  if (target.method && target.path) return `${target.method.toUpperCase()} ${target.path}`;
  if (target.channel)
    return target.message ? `${target.channel} / ${target.message}` : target.channel;
  if (target.pointer) return target.pointer;
  return model.documents.get(target.documentId)?.name ?? target.documentId;
}

/** Whether a target locates its place by operation, method and path, channel or pointer. */
export function hasLocator(target: DocTarget): boolean {
  return Boolean(target.operationId || target.method || target.channel || target.pointer);
}

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];

export interface LocatedTarget {
  /** JSON Pointer of the target inside the document; empty for the whole document. */
  pointer: string;
  /** A short human-readable label, for example "POST /top-ups (startTopUp)". */
  label: string;
  value: unknown;
}

/** Finds the fragment a documentation target points at, or undefined when it does not exist. */
export function locateTarget(
  document: InspectedDocument,
  target: DocTarget,
): LocatedTarget | undefined {
  const root = document.value;
  if (root === undefined)
    return target.operationId || target.method || target.channel || target.pointer
      ? undefined
      : { pointer: '', label: 'Whole document', value: undefined };

  if (target.pointer !== undefined) return at(root, target.pointer, target.pointer);
  if (target.method !== undefined && target.path !== undefined) {
    return at(
      root,
      joinPointer('', 'paths', target.path, target.method),
      `${target.method.toUpperCase()} ${target.path}`,
    );
  }
  if (target.operationId !== undefined) {
    return document.format === 'openapi'
      ? openApiOperation(root, target.operationId)
      : asyncApiOperation(root, target.operationId);
  }
  if (target.channel !== undefined) {
    const channelPointer = joinPointer('', 'channels', target.channel);
    if (target.message === undefined) return at(root, channelPointer, `Channel ${target.channel}`);
    const v3 = at(
      root,
      joinPointer(channelPointer, 'messages', target.message),
      `Message ${target.message} on ${target.channel}`,
    );
    return v3 ?? asyncApi2Message(root, target.channel, target.message);
  }
  return { pointer: '', label: 'Whole document', value: root };
}

/**
 * Collects the internal definitions a fragment refers to, directly or through other
 * definitions, in the order they are first referenced. Each is listed once.
 */
export function referenceClosure(
  root: unknown,
  fragment: unknown,
): { pointer: string; value: unknown }[] {
  const found: { pointer: string; value: unknown }[] = [];
  const seen = new Set<string>();
  const queue: unknown[] = [fragment];
  while (queue.length > 0) {
    const node = queue.shift();
    for (const ref of directReferences(node)) {
      if (seen.has(ref)) continue;
      seen.add(ref);
      const resolved = resolvePointer(root, ref);
      if (!resolved.found) continue;
      found.push({ pointer: ref, value: resolved.value });
      queue.push(resolved.value);
    }
  }
  return found;
}

function directReferences(node: unknown): string[] {
  const references: string[] = [];
  const stack: unknown[] = [node];
  while (stack.length > 0) {
    const current = stack.pop();
    if (Array.isArray(current)) {
      stack.push(...current);
    } else if (isRecord(current)) {
      const ref = current['$ref'];
      if (typeof ref === 'string' && (ref === '#' || ref.startsWith('#/'))) {
        try {
          references.push(decodeURIComponent(ref.slice(1)));
        } catch {
          references.push(ref.slice(1));
        }
      }
      for (const [key, value] of Object.entries(current)) if (key !== '$ref') stack.push(value);
    }
  }
  return references.reverse();
}

function at(root: unknown, pointer: string, label: string): LocatedTarget | undefined {
  const resolved = resolvePointer(root, pointer);
  return resolved.found ? { pointer, label, value: resolved.value } : undefined;
}

function openApiOperation(root: unknown, operationId: string): LocatedTarget | undefined {
  for (const [section, withPath] of [
    ['paths', true],
    ['webhooks', false],
  ] as const) {
    const items = isRecord(root) ? root[section] : undefined;
    if (!isRecord(items)) continue;
    for (const [route, item] of Object.entries(items)) {
      if (!isRecord(item)) continue;
      for (const method of HTTP_METHODS) {
        const operation = item[method];
        if (isRecord(operation) && operation['operationId'] === operationId) {
          const label = withPath
            ? `${method.toUpperCase()} ${route} (${operationId})`
            : `${route} webhook (${operationId})`;
          return { pointer: joinPointer('', section, route, method), label, value: operation };
        }
      }
    }
  }
  return undefined;
}

function asyncApiOperation(root: unknown, operationId: string): LocatedTarget | undefined {
  const v3 = at(root, joinPointer('', 'operations', operationId), `Operation ${operationId}`);
  if (v3) return v3;
  const channels = isRecord(root) ? root['channels'] : undefined;
  if (!isRecord(channels)) return undefined;
  for (const [name, channel] of Object.entries(channels)) {
    for (const kind of ['publish', 'subscribe']) {
      const operation = isRecord(channel) ? channel[kind] : undefined;
      if (isRecord(operation) && operation['operationId'] === operationId) {
        return {
          pointer: joinPointer('', 'channels', name, kind),
          label: `${kind} ${name} (${operationId})`,
          value: operation,
        };
      }
    }
  }
  return undefined;
}

function asyncApi2Message(
  root: unknown,
  channel: string,
  message: string,
): LocatedTarget | undefined {
  const component = at(
    root,
    joinPointer('', 'components', 'messages', message),
    `Message ${message} on ${channel}`,
  );
  return component;
}
