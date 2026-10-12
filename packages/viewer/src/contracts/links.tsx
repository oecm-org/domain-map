import { hasLocator, targetLabel, type DocTarget } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useHref } from '../components/links.tsx';

export { hasLocator, targetLabel };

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
    // Without a locator, the label is what names the place (a gRPC method, for example).
    label: hasLocator(target) ? undefined : target.label,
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
  const label = read('label');
  if (label && !hasLocator(target)) target.label = label;
  return target;
}
