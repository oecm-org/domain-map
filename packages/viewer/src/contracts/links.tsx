import type { DatasetModel, DocTarget } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useHref } from '../components/links.tsx';

/** A short label for a documentation target, such as "startTopUp" or "GET /wallets". */
export function targetLabel(model: DatasetModel, target: DocTarget): string {
  if (target.label && !target.operationId && !target.method && !target.channel && !target.pointer) {
    return target.label;
  }
  if (target.operationId) return target.operationId;
  if (target.method && target.path) return `${target.method.toUpperCase()} ${target.path}`;
  if (target.channel)
    return target.message ? `${target.channel} / ${target.message}` : target.channel;
  if (target.pointer) return target.pointer;
  return model.documents.get(target.documentId)?.name ?? target.documentId;
}

/** Opens a documentation target in the contract view; the view links back to where it was opened. */
export function ContractLink({ target, from }: { target: DocTarget; from?: string }) {
  const { model } = useModel();
  const href = useHref();
  const document = model.documents.get(target.documentId);
  const link = href(['contract', target.documentId], {
    op: target.operationId,
    method: target.method,
    path: target.path,
    channel: target.channel,
    message: target.message,
    pointer: target.pointer,
    from: from ?? window.location.hash.replace(/^#/, ''),
  });
  return (
    <a
      href={link}
      className="contract-link"
      title={document ? `${document.name} (${document.format})` : undefined}
    >
      {targetLabel(model, target)}
    </a>
  );
}

export function targetFromParams(documentId: string, params: URLSearchParams): DocTarget {
  const target: DocTarget = { documentId };
  const read = (name: string) => params.get(name) ?? undefined;
  const operationId = read('op');
  if (operationId) target.operationId = operationId;
  const method = read('method');
  if (method) target.method = method as NonNullable<DocTarget['method']>;
  const path = read('path');
  if (path) target.path = path;
  const channel = read('channel');
  if (channel) target.channel = channel;
  const message = read('message');
  if (message) target.message = message;
  const pointer = read('pointer');
  if (pointer) target.pointer = pointer;
  return target;
}
