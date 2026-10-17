import {
  inspectDocument,
  locateTarget,
  referenceClosure,
  type DocTarget,
  type Interaction,
} from '@domain-map/core';
import { useMemo } from 'react';
import { stringify } from 'yaml';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { NotFound } from '../views/NotFound.tsx';
import { hasLocator } from './links.tsx';
import { filteredContractScope } from './scope.ts';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from './renderer.ts';

/**
 * Shows the exact fragment a target names and every definition it needs, as YAML text, and the
 * whole document; on the page of every contract, the documents as a list. It draws every page
 * and stays available as the accessible view.
 */
function RawContract({ documentId, target }: ContractRendererProps) {
  if (documentId === undefined) return <DocumentList />;
  return <RawDocument documentId={documentId} target={target ?? { documentId }} />;
}

function DocumentList() {
  const { model } = useModel();
  const context = useFilterContext();
  const href = useHref();
  // The facts behind the filters are worked out only when a filter asks for them.
  const documents = hasActiveFilter(context.filter)
    ? filteredContractScope(context).documents.flatMap((item) => model.documents.get(item.id) ?? [])
    : [...model.documents.values()];
  if (documents.length === 0)
    return (
      <p className="empty">
        {model.documents.size === 0
          ? 'This dataset embeds no contract documents.'
          : 'No contract document matches the filters.'}
      </p>
    );
  return (
    <ul className="flow-list">
      {documents.map((document) => (
        <li key={document.id} className="card" data-item={`document:${document.id}`}>
          <h2>
            <a href={href(['contract', document.id])} data-item-label data-item-target>
              {document.name}
            </a>
          </h2>
          <p className="muted">
            {document.format}
            {document.formatVersion ? ` ${document.formatVersion}` : ''}
            {document.documentVersion ? `, version ${document.documentVersion}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}

function RawDocument({ documentId, target }: { documentId: string; target: DocTarget }) {
  const { model } = useModel();
  const document = model.documents.get(documentId);
  const inspected = useMemo(() => (document ? inspectDocument(document) : undefined), [document]);
  if (!document || !inspected) return <NotFound what={`document '${documentId}'`} />;
  const located = locateTarget(inspected, target);
  const references =
    located && inspected.value !== undefined
      ? referenceClosure(inspected.value, located.value)
      : [];
  const sameTarget = (other: DocTarget) =>
    other.documentId === target.documentId &&
    other.operationId === target.operationId &&
    other.method === target.method &&
    other.path === target.path &&
    other.channel === target.channel &&
    other.message === target.message &&
    other.pointer === target.pointer &&
    (hasLocator(target) || other.label === target.label);
  const usedBy = [...model.interactions.values()].filter((interaction: Interaction) =>
    interaction.targets?.some(sameTarget),
  );

  return (
    <>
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
      {inspected.value === undefined ? (
        <section className="card" aria-label="Document">
          <pre className="source">{document.content}</pre>
        </section>
      ) : (
        <>
          {located && located.pointer !== '' && (
            <section className="card" aria-labelledby="target-title">
              <h2 id="target-title">{located.label}</h2>
              <p className="muted">
                <code>{located.pointer}</code>
              </p>
              <pre className="source">{toYaml(located.value)}</pre>
            </section>
          )}
          {references.length > 0 && (
            <section className="card" aria-labelledby="references-title">
              <h2 id="references-title">Referenced definitions ({references.length})</h2>
              {references.map((reference) => (
                <div key={reference.pointer} className="reference">
                  <h3>
                    <code>{reference.pointer}</code>
                  </h3>
                  <pre className="source">{toYaml(reference.value)}</pre>
                </div>
              ))}
            </section>
          )}
          <details className="card" open={!located || located.pointer === ''}>
            <summary>Whole document</summary>
            <pre className="source">{document.content}</pre>
          </details>
        </>
      )}
    </>
  );
}

function toYaml(value: unknown): string {
  return stringify(value, { lineWidth: 0, aliasDuplicateObjects: false });
}

export const rawContractRenderer: ContractRenderer = {
  id: 'raw',
  label: 'Plain text',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: RawContract,
};
