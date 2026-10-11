import { inspectDocument, locateTarget, referenceClosure } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { parseHash, useRoute } from '../app/router.ts';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { hasLocator, targetFromParams, targetLabel } from '../contracts/links.tsx';
import { CONTRACT_RENDERERS } from '../contracts/active.ts';
import { NotFound } from './NotFound.tsx';

/** One operation, message or schema of a contract document, with what it needs. */
export function ContractView({ documentId }: { documentId: string }) {
  const { model } = useModel();
  const route = useRoute();
  const href = useHref();
  const document = model.documents.get(documentId);
  const key = route.params.toString();
  const target = useMemo(() => targetFromParams(documentId, route.params), [documentId, key]);
  const inspected = useMemo(() => (document ? inspectDocument(document) : undefined), [document]);

  if (!document || !inspected) return <NotFound what={`document '${documentId}'`} />;

  const located = locateTarget(inspected, target);
  const references =
    located && inspected.value !== undefined
      ? referenceClosure(inspected.value, located.value)
      : [];
  const from = route.params.get('from');
  const back = from ? describeOrigin(from) : undefined;
  const sameTarget = (other: typeof target) =>
    other.documentId === target.documentId &&
    other.operationId === target.operationId &&
    other.method === target.method &&
    other.path === target.path &&
    other.channel === target.channel &&
    other.message === target.message &&
    other.pointer === target.pointer &&
    (hasLocator(target) || other.label === target.label);
  const usedBy = [...model.interactions.values()].filter((interaction) =>
    interaction.targets?.some(sameTarget),
  );
  const wanted = route.params.get('contracts');
  const renderer = CONTRACT_RENDERERS.find((item) => item.id === wanted) ?? CONTRACT_RENDERERS[0];
  if (!renderer) throw new Error('No contract renderer is configured');
  const Renderer = renderer.Component;

  return (
    <article aria-labelledby="contract-title">
      <nav className="breadcrumbs" aria-label="Breadcrumbs">
        {back ? <a href={`#${from}`}>{`Back to ${back}`}</a> : <a href={href([])}>Overview</a>}
      </nav>
      <header className="view-header">
        <h1 id="contract-title">
          {located && located.pointer !== '' ? located.label : document.name}
        </h1>
        <p className="label-line">
          <span>{document.name}</span>
          <span className="kind">{document.format}</span>
          {document.formatVersion && <span className="muted">format {document.formatVersion}</span>}
          {document.documentVersion && (
            <span className="muted">version {document.documentVersion}</span>
          )}
        </p>
        {!located && (
          <p className="notice">
            {targetLabel(model, target)} does not exist in this document. The whole document is
            shown instead.
          </p>
        )}
      </header>
      {usedBy.length > 0 && (
        <section className="card" aria-labelledby="used-by-title">
          <h2 id="used-by-title">Used by</h2>
          <ul>
            {usedBy.map((interaction) => (
              <li key={interaction.id}>
                <ComponentLink id={interaction.sourceId} /> {'→'}{' '}
                <ComponentLink id={interaction.targetId} />:{' '}
                <PairLink first={interaction.sourceId} second={interaction.targetId}>
                  {interaction.name ?? interaction.id}
                </PairLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      {CONTRACT_RENDERERS.length > 1 && (
        <nav className="segmented" aria-label="Show contract as">
          {CONTRACT_RENDERERS.map((item, index) => (
            <a
              key={item.id}
              href={href(['contract', documentId], {
                ...Object.fromEntries(route.params),
                contracts: index === 0 ? undefined : item.id,
              })}
              aria-current={item === renderer ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      )}
      <div data-contract-renderer={renderer.id}>
        <Renderer
          document={document}
          inspected={inspected}
          target={target}
          located={located}
          references={references}
        />
      </div>
    </article>
  );
}

/** A readable name for the view a contract was opened from. */
function describeOrigin(hash: string): string {
  const route = parseHash(hash);
  switch (route.name) {
    case 'flow':
      return route.stepId ? 'the flow step' : 'the flow';
    case 'component':
      return 'the component';
    case 'pair':
      return 'the interactions';
    default:
      return 'the previous view';
  }
}
