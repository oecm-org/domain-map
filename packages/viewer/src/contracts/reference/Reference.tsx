import {
  contractFieldKey,
  contractPayloads,
  operationSourceLines,
  type ContractDocumentFacts,
  type ContractFamily,
  type ContractField,
  type ContractOperation,
} from '@domain-map/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HoverCard } from '../../components/HoverCard.tsx';
import { PathPage, PathTreeNav } from './PathTree.tsx';
import { ContractPanel, FormatBadge, OperationBadge, Party } from '../ContractPanel.tsx';
import { FieldTree } from '../FieldTree.tsx';
import { placeOf, usersHeading } from '../present.ts';
import type { ContractRendererProps, ContractSelection } from '../renderer.ts';
import { requestSample, responseSample, SampleCode } from '../Samples.tsx';
import { useContracts, type ContractScope } from '../scope.ts';
import { MarkdownBlocks, MarkdownText } from '../Text.tsx';
import './reference.css';

const FAMILIES: { family: ContractFamily; title: string }[] = [
  { family: 'HTTP API', title: 'HTTP APIs' },
  { family: 'gRPC', title: 'gRPC services' },
  { family: 'Events', title: 'Events' },
  { family: 'File format', title: 'File formats' },
  { family: 'Other', title: 'Other' },
];

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scrolls the reading pane, and only it, to an element inside it. */
function scrollTo(root: HTMLElement | null, selector: string): void {
  const element = root?.querySelector(selector);
  if (!root || !element) return;
  const top =
    element.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
  root.scrollTo({ top: Math.max(0, top - 8), behavior: reduced() ? 'auto' : 'smooth' });
}

type Href = ContractRendererProps['selectionHref'];

/** What a search matches in an operation: its names, its place or one of its fields. */
function matchOf(
  scope: ContractScope,
  operation: ContractOperation,
  query: string,
): string | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle) return '';
  const document = scope.documentOf(operation);
  const texts = [operation.name, operation.title, placeOf(operation), document?.name ?? ''];
  if (texts.some((text) => text.toLowerCase().includes(needle))) return '';
  const key = contractFieldKey(needle);
  const walk = (fields: readonly ContractField[]): string | undefined => {
    for (const field of fields) {
      if (contractFieldKey(field.name).includes(key)) return field.name;
      const inner = field.circular ? undefined : walk(field.children);
      if (inner) return inner;
    }
    return undefined;
  };
  for (const { fields } of contractPayloads(operation)) {
    const found = walk(fields);
    if (found) return `field ${found}`;
  }
  return undefined;
}

/**
 * An API reference: every document and its operations in a side list, the overview of every
 * contract or one document as a page to read, with examples beside each operation, and the
 * shared panel.
 */
export default function Reference({
  documentId,
  selection,
  selectionHref,
  onSelect,
  state,
  onStateChange,
}: ContractRendererProps) {
  // The side list goes by document, or by path ("reference.nav=paths"), and a path chosen
  // there lists everything under it on the page ("reference.path").
  const byPath = state['nav'] === 'paths';
  const pathKey = byPath ? state['path'] : undefined;
  const scope = useContracts();
  const [current, setCurrent] = useState<string>();
  const [query, setQuery] = useState('');
  const content = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const document = documentId === undefined ? undefined : scope.document(documentId);
  const selectedOperation = selection?.type === 'operation' ? selection.key : undefined;

  // The operation the address names comes into view; a new document starts at the top.
  useEffect(() => {
    const root = content.current;
    if (!root) return;
    if (!selectedOperation) {
      root.scrollTo({ top: 0 });
      return;
    }
    scrollTo(root, `[data-op="${CSS.escape(selectedOperation)}"]`);
  }, [documentId, selectedOperation]);

  // The operation at the top of the page is the one the panel describes, unless something else
  // is selected.
  useEffect(() => {
    const root = content.current;
    if (!root) return undefined;
    const onScroll = () => {
      const top = root.getBoundingClientRect().top + 140;
      let found: string | undefined;
      for (const section of root.querySelectorAll<HTMLElement>('[data-op]')) {
        if (section.getBoundingClientRect().top <= top) found = section.dataset['op'];
      }
      setCurrent(found);
    };
    onScroll();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [documentId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || (event.target as HTMLElement).closest('input, textarea, select'))
        return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const matches = useMemo(() => {
    const result = new Map<string, string>();
    for (const operation of scope.operations.values()) {
      const found = matchOf(scope, operation, query);
      if (found !== undefined) result.set(operation.key, found);
    }
    return result;
  }, [scope, query]);

  const searching = query.trim() !== '';
  const panelSelection: ContractSelection | undefined =
    selection?.type === 'document' && current ? { type: 'operation', key: current } : selection;
  const onDefinition = (name: string) =>
    scrollTo(content.current, `[data-def="${CSS.escape(name)}"]`);

  return (
    <div className="cref-view">
      <div className="workspace reference">
        <nav className="ref-nav" aria-label="Documents and operations">
          <form className="ref-search" role="search" onSubmit={(event) => event.preventDefault()}>
            <input
              ref={search}
              className="search"
              type="search"
              placeholder="Find an operation or a field  /"
              aria-label="Find an operation, a path or a field"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {searching && (
              <p className="ref-search-count" aria-live="polite">
                {matches.size === 0
                  ? 'Nothing matches.'
                  : `${matches.size} operation${matches.size === 1 ? '' : 's'}`}
              </p>
            )}
          </form>
          <div className="nav-mode" role="group" aria-label="List the operations by">
            <button
              type="button"
              aria-pressed={!byPath}
              onClick={() => onStateChange({ ...state, nav: '', path: '' })}
            >
              Documents
            </button>
            <button
              type="button"
              aria-pressed={byPath}
              onClick={() => onStateChange({ ...state, nav: 'paths' })}
            >
              Paths
            </button>
          </div>
          <a
            className="nav-doc-title nav-home"
            href={selectionHref(undefined, { ...state, path: '' })}
            aria-current={documentId === undefined && !pathKey ? 'page' : undefined}
          >
            <span>Every contract</span>
          </a>
          {byPath && (
            <PathTreeNav
              operations={[...scope.operations.values()].filter(
                (operation) => !searching || matches.has(operation.key),
              )}
              selectedPath={pathKey}
              selectedOperation={selectedOperation}
              onPath={(key) =>
                onSelect(undefined, { state: { ...state, nav: 'paths', path: key } })
              }
              selectionHref={selectionHref}
            />
          )}
          {!byPath &&
            FAMILIES.map(({ family, title }) => {
              const documents = scope.documents.filter(
                (item) =>
                  item.family === family &&
                  (!searching || item.operations.some((operation) => matches.has(operation.key))),
              );
              if (documents.length === 0) return null;
              return (
                <section key={family} className="nav-family">
                  <h2>{title}</h2>
                  {documents.map((item) => (
                    <div key={item.id} className="nav-doc" data-item={`document:${item.id}`}>
                      <a
                        className="nav-doc-title"
                        href={selectionHref({ type: 'document', id: item.id })}
                        aria-current={item.id === documentId ? 'page' : undefined}
                        data-item-target
                      >
                        <span data-item-label>{item.name}</span>
                        {item.version && <span className="nav-version">{item.version}</span>}
                      </a>
                      {(item.id === documentId || searching) && (
                        <ul>
                          {item.operations
                            .filter((operation) => !searching || matches.has(operation.key))
                            .map((operation) => (
                              <li key={operation.key} data-item={`operation:${operation.key}`}>
                                <a
                                  className="nav-op"
                                  href={selectionHref({ type: 'operation', key: operation.key })}
                                  aria-current={
                                    operation.key === (selectedOperation ?? current)
                                      ? 'true'
                                      : undefined
                                  }
                                  data-item-target
                                >
                                  <OperationBadge operation={operation} />
                                  <span className="nav-op-text" data-item-label>
                                    {operation.title}
                                    {searching && matches.get(operation.key) && (
                                      <small>{matches.get(operation.key)}</small>
                                    )}
                                  </span>
                                  {operation.uses.length === 0 && (
                                    <span
                                      className="nav-unused"
                                      title="No interaction in the dataset uses it"
                                    >
                                      unused
                                    </span>
                                  )}
                                </a>
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </section>
              );
            })}
          {!byPath && scope.gaps.length > 0 && (
            <section className="nav-family nav-gaps">
              <h2>Without a contract</h2>
              <ul>
                {scope.gaps.map((gap) => (
                  <li key={gap.interactionId} data-item={`gap:${gap.interactionId}`}>
                    <a
                      className="nav-op"
                      href={selectionHref({ type: 'gap', id: gap.interactionId })}
                      aria-current={
                        selection?.type === 'gap' && selection.id === gap.interactionId
                          ? 'true'
                          : undefined
                      }
                      data-item-target
                    >
                      <span className="op-badge op-none">NONE</span>
                      <span className="nav-op-text" data-item-label>
                        {gap.name}
                        <small>
                          {scope.componentName(gap.from)} {'→'} {scope.componentName(gap.to)}
                        </small>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>
        <div className="ref-content" ref={content} tabIndex={-1}>
          {document ? (
            <DocumentPage
              key={document.id}
              document={document}
              selectionHref={selectionHref}
              onDefinition={onDefinition}
            />
          ) : pathKey ? (
            <PathPage pathKey={pathKey} selectionHref={selectionHref} />
          ) : (
            <Overview selectionHref={selectionHref} />
          )}
        </div>
        {panelSelection && (
          <ContractPanel selection={panelSelection} selectionHref={selectionHref} />
        )}
      </div>
    </div>
  );
}

/** Every document at a glance, and the calls that no contract describes. */
function Overview({ selectionHref }: { selectionHref: Href }) {
  const scope = useContracts();
  const operations = [...scope.operations.values()];
  return (
    <article className="ov-article">
      <header className="ov-head">
        <p className="ov-eyebrow">Contracts</p>
        <h2>Every documented interface</h2>
        <p className="ov-stats">
          <span>
            <strong>{scope.documents.length}</strong> documents
          </span>
          <span>
            <strong>{operations.length}</strong> operations
          </span>
          <span className={scope.unused.length > 0 ? 'ov-warn' : undefined}>
            <strong>{scope.unused.length}</strong> unused
          </span>
          <span className={scope.gaps.length > 0 ? 'ov-warn' : undefined}>
            <strong>{scope.gaps.length}</strong> calls without a contract
          </span>
        </p>
      </header>
      <table className="ov-table" aria-label="Contract documents">
        <thead>
          <tr>
            <th scope="col">Document</th>
            <th scope="col">Served by</th>
            <th scope="col">Operations</th>
            <th scope="col">Used by</th>
          </tr>
        </thead>
        <tbody>
          {scope.documents.map((document) => {
            const users = [
              ...new Set(document.operations.flatMap((item) => item.uses.map((use) => use.user))),
            ];
            const idle = document.operations.filter((item) => item.uses.length === 0).length;
            return (
              <tr key={document.id}>
                <td>
                  <a
                    className="ov-link"
                    href={selectionHref({ type: 'document', id: document.id })}
                  >
                    {document.name}
                  </a>
                  <span className="ov-sub">
                    <FormatBadge document={document} />
                    {document.formatVersion && ` ${document.formatVersion}`}
                    {document.version && ` · ${document.version}`}
                  </span>
                </td>
                <td>
                  {document.family === 'Events' && <span className="ov-sub">Channel</span>}
                  {document.providers.map((id) => scope.componentName(id)).join(', ')}
                </td>
                <td>
                  <span className="ov-count">{document.operations.length}</span>
                  <span className="ov-ops">
                    {document.operations.slice(0, OPS_SHOWN).map((item) => (
                      <a
                        key={item.key}
                        href={selectionHref({ type: 'operation', key: item.key })}
                        title={item.title}
                      >
                        <OperationBadge operation={item} />
                      </a>
                    ))}
                    {document.operations.length > OPS_SHOWN && (
                      <span className="ov-more">+{document.operations.length - OPS_SHOWN}</span>
                    )}
                  </span>
                  {idle > 0 && <span className="ov-sub ov-warn">{idle} unused</span>}
                </td>
                <td>
                  {users.length === 0 ? (
                    <span className="muted">none</span>
                  ) : (
                    <HoverCard
                      label={`Who uses ${document.name}`}
                      interactive
                      align="end"
                      trigger={(describedBy) => (
                        <span
                          className="ov-count ov-users"
                          tabIndex={0}
                          aria-describedby={describedBy}
                        >
                          {users.length} {users.length === 1 ? 'component' : 'components'}
                        </span>
                      )}
                    >
                      <span className="hovercard-title">Used by</span>
                      <span className="ov-user-list">
                        {users.map((user) => (
                          <a
                            key={user}
                            className="ov-link ov-quiet"
                            href={selectionHref({ type: 'component', id: user })}
                          >
                            {scope.componentName(user)}
                          </a>
                        ))}
                      </span>
                    </HoverCard>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {scope.gaps.length > 0 && (
        <section aria-labelledby="ov-gaps">
          <h2 id="ov-gaps" className="ov-subhead">
            Calls without a contract
          </h2>
          <p className="ov-note">
            These calls and messages between components point at no documented operation. Access to
            databases ({scope.dataAccess.length}) is left out: the data structures describe it.
          </p>
          <table className="ov-table" aria-label="Calls without a contract">
            <thead>
              <tr>
                <th scope="col">Call</th>
                <th scope="col">From {'→'} to</th>
                <th scope="col">In flows</th>
                <th scope="col">Why</th>
              </tr>
            </thead>
            <tbody>
              {scope.gaps.map((gap) => (
                <tr key={gap.interactionId}>
                  <td>
                    <a
                      className="ov-link"
                      href={selectionHref({ type: 'gap', id: gap.interactionId })}
                    >
                      {gap.name}
                    </a>
                    <span className="ov-sub">{gap.protocol}</span>
                  </td>
                  <td>
                    {scope.componentName(gap.from)} {'→'} {scope.componentName(gap.to)}
                  </td>
                  <td>
                    <FlowNames names={[...new Set(gap.steps.map((step) => step.flowName))]} />
                  </td>
                  <td>
                    <span className={`chip ov-why ov-why-${gap.kind}`} title={gap.reason}>
                      {GAP_WHY[gap.kind]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </article>
  );
}

/** How many operation badges a row of the overview shows before it sums up the rest. */
const OPS_SHOWN = 8;

/** Why a call has no contract, in a word. */
const GAP_WHY: Record<'unidentified' | 'no-contract' | 'no-operation', string> = {
  unidentified: 'not identified',
  'no-contract': 'no contract',
  'no-operation': 'no such operation',
};

/** The flows a call takes part in: the first by name, the others counted. */
function FlowNames({ names }: { names: readonly string[] }) {
  const [first, ...rest] = names;
  if (first === undefined) return <span className="muted">none</span>;
  return (
    <span title={names.join(', ')}>
      {first}
      {rest.length > 0 && <span className="muted"> +{rest.length}</span>}
    </span>
  );
}

/** A document's description, folded to a few lines when it is long. */
function Lead({ text }: { text: string }) {
  const long = text.length > 280;
  const [open, setOpen] = useState(false);
  return (
    <div className={long && !open ? 'ref-lead-folded' : undefined}>
      <MarkdownText className="ref-lead" text={text} />
      {long && (
        <button
          type="button"
          className="link-button ref-lead-toggle"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show less' : 'Show all'}
        </button>
      )}
    </div>
  );
}

function DocumentPage({
  document,
  selectionHref,
  onDefinition,
}: {
  document: ContractDocumentFacts;
  selectionHref: Href;
  onDefinition(name: string): void;
}) {
  const component = (id: string) => selectionHref({ type: 'component', id });
  const unused = document.operations.filter((operation) => operation.uses.length === 0);
  return (
    <article className="ref-doc">
      <header className="ref-doc-head">
        <p className="ref-eyebrow">
          <FormatBadge document={document} />
          <span>
            {document.family}
            {document.formatVersion && ` · ${document.format} ${document.formatVersion}`}
          </span>
        </p>
        <h2 className="ref-doc-title">{document.name}</h2>
        <p className="ref-doc-meta">
          {document.version && <span>Version {document.version}</span>}
          <span>
            {document.family === 'Events' ? 'Carried by' : 'Offered by'}{' '}
            {document.providers.map((id, index) => (
              <span key={id}>
                {index > 0 && ', '}
                <Party id={id} href={component(id)} />
              </span>
            ))}
          </span>
        </p>
        {document.description && document.format !== 'markdown' && (
          <Lead text={document.description} />
        )}
      </header>

      {document.blocks && (
        <section className="ref-markdown" aria-label="The document">
          <MarkdownBlocks blocks={document.blocks.slice(1)} />
        </section>
      )}

      <section className="ref-overview" aria-label="Operations">
        <table className="ct-table">
          <thead>
            <tr>
              <th scope="col">Operation</th>
              <th scope="col">Summary</th>
              <th scope="col">Used by</th>
            </tr>
          </thead>
          <tbody>
            {document.operations.map((operation) => (
              <tr key={operation.key}>
                <td>
                  <a
                    className="ref-overview-op"
                    href={selectionHref({ type: 'operation', key: operation.key })}
                  >
                    <OperationBadge operation={operation} />
                    <code>{placeOf(operation)}</code>
                  </a>
                </td>
                <td>{operation.title}</td>
                <td>
                  <UsedByNames operation={operation} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {unused.length > 0 && (
          <p className="ref-callout">
            {unused.length === 1 ? 'One operation is' : `${unused.length} operations are`} unused,
            as no interaction in the dataset uses them:{' '}
            {unused.map((operation) => operation.name).join(', ')}.
          </p>
        )}
      </section>

      {document.operations.map((operation) => (
        <OperationSection
          key={operation.key}
          document={document}
          operation={operation}
          selectionHref={selectionHref}
          onDefinition={onDefinition}
        />
      ))}

      {document.definitions.length > 0 && document.format !== 'markdown' && (
        <section className="ref-definitions" aria-labelledby="definitions">
          <h2 id="definitions">Definitions</h2>
          {document.definitions.map((definition) => (
            <div key={definition.key} className="ref-definition" data-def={definition.name}>
              <h3>
                <code>{definition.name}</code>
                <span className="muted">
                  {' '}
                  {definition.kind === 'message' && document.format === 'protobuf'
                    ? 'message'
                    : definition.kind === 'message'
                      ? 'message payload'
                      : definition.kind === 'enum'
                        ? 'enum'
                        : 'schema'}
                  {' · '}
                  {definition.usedBy.length === 0
                    ? 'unused'
                    : `in ${definition.usedBy.length} operation${definition.usedBy.length === 1 ? '' : 's'}`}
                </span>
              </h3>
              {definition.description && <p className="muted">{definition.description}</p>}
              {definition.values && (
                <p className="ft-values">
                  {definition.values.map((value) => (
                    <code key={value}>{value}</code>
                  ))}
                </p>
              )}
              <FieldTree fields={definition.fields} openDepth={0} onDefinition={onDefinition} />
            </div>
          ))}
        </section>
      )}

      <details className="ref-source">
        <summary>The whole document as written</summary>
        <SourceText text={document.content} start={1} />
      </details>
    </article>
  );
}

function UsedByNames({ operation }: { operation: ContractOperation }) {
  const scope = useContracts();
  if (operation.uses.length === 0) return <span className="chip warn">unused</span>;
  return (
    <>
      {[...new Set(operation.uses.map((use) => use.user))]
        .map((id) => scope.componentName(id))
        .join(', ')}
    </>
  );
}

function OperationSection({
  document,
  operation,
  selectionHref,
  onDefinition,
}: {
  document: ContractDocumentFacts;
  operation: ContractOperation;
  selectionHref: Href;
  onDefinition(name: string): void;
}) {
  const component = (id: string) => selectionHref({ type: 'component', id });
  const request = operation.request;
  const anchor = `op-${operation.key.replace(/[^\w-]/g, '-')}`;
  return (
    <section className="ref-op" data-op={operation.key} aria-labelledby={anchor}>
      <div className="ref-op-text">
        <h2 id={anchor}>{operation.title}</h2>
        <p className="ref-endpoint">
          <OperationBadge operation={operation} />
          <code>{placeOf(operation)}</code>
        </p>
        <p className="ref-opid">
          {operation.kind === 'rpc'
            ? 'Procedure'
            : operation.kind === 'file'
              ? 'File'
              : 'Operation'}{' '}
          <code>{operation.name}</code>
          {operation.message && (
            <>
              {' '}
              · message <code>{operation.message}</code>
            </>
          )}
        </p>
        {operation.description && <MarkdownText text={operation.description} />}
        {operation.summary &&
          operation.kind !== 'file' &&
          operation.summary.replace(/\.$/, '') !== operation.title && (
            <MarkdownText text={operation.summary} />
          )}

        <div className={`ref-callers${operation.uses.length === 0 ? ' is-unused' : ''}`}>
          <h3>{usersHeading(operation)}</h3>
          {operation.uses.length === 0 ? (
            <p>
              Unused: no interaction in the dataset uses this operation. It may be called from
              outside the dataset.
            </p>
          ) : (
            <ul>
              {operation.uses.map((use) => (
                <li key={use.interactionId}>
                  <Party id={use.user} href={component(use.user)} />
                  {use.environments.map((name) => (
                    <span key={name} className="chip">
                      {name}
                    </span>
                  ))}
                  {use.provider !== operation.providers[0] && (
                    <span className="muted">
                      on <Party id={use.provider} href={component(use.provider)} />
                    </span>
                  )}
                  {use.steps.map((step) => (
                    <span key={`${step.flowId}/${step.stepId}`} className="ref-flowref">
                      {step.flowName} · step {step.number}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>

        {operation.parameters.length > 0 && (
          <div className="ref-block">
            <h3>{operation.kind === 'http' ? 'Parameters' : 'Headers'}</h3>
            <table className="ct-table ref-params">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">In</th>
                  <th scope="col">Type</th>
                  <th scope="col">Description</th>
                </tr>
              </thead>
              <tbody>
                {operation.parameters.map((field) => (
                  <tr key={`${field.location}:${field.name}`}>
                    <td>
                      <code>{field.name}</code>
                      {field.required && <span className="ft-required"> required</span>}
                    </td>
                    <td>{field.location}</td>
                    <td>
                      <code className="ft-type">{field.type}</code>
                    </td>
                    <td>{field.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {request && (
          <div className="ref-block">
            <h3>{request.label}</h3>
            <p className="ref-payload-meta">
              {request.mediaType && <code>{request.mediaType}</code>}
              <span>
                {request.list && request.role !== 'record' ? 'a list of ' : ''}
                {request.definition ? (
                  <button
                    type="button"
                    className="ft-definition ft-type"
                    onClick={() => request.definition && onDefinition(request.definition)}
                  >
                    {request.definition}
                  </button>
                ) : (
                  <code className="ft-type">{request.type}</code>
                )}
              </span>
              {request.required !== undefined && (
                <span className={request.required ? 'ft-required' : 'muted'}>
                  {request.required ? 'required' : 'optional'}
                </span>
              )}
            </p>
            {request.description && <p className="muted">{request.description}</p>}
            <FieldTree fields={request.fields} openDepth={1} onDefinition={onDefinition} />
          </div>
        )}

        {operation.responses.length > 0 && (
          <div className="ref-block">
            <h3>{operation.kind === 'rpc' ? 'Returns' : 'Responses'}</h3>
            <ul className="ref-responses">
              {operation.responses.map((outcome) => (
                <li key={outcome.status}>
                  <details open={!/^[45]/.test(outcome.status)}>
                    <summary>
                      {operation.kind === 'http' && (
                        <span className={`status status-${outcome.status.charAt(0)}`}>
                          {outcome.status}
                        </span>
                      )}{' '}
                      {outcome.description ?? ''}{' '}
                      {outcome.payload && (
                        <code className="ft-type">
                          {outcome.payload.list
                            ? `array of ${outcome.payload.definition ?? 'object'}`
                            : outcome.payload.type}
                        </code>
                      )}
                    </summary>
                    {outcome.payload ? (
                      <FieldTree
                        fields={outcome.payload.fields}
                        openDepth={0}
                        onDefinition={onDefinition}
                      />
                    ) : (
                      <p className="muted">No body.</p>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Samples document={document} operation={operation} />
    </section>
  );
}

function Samples({
  document,
  operation,
}: {
  document: ContractDocumentFacts;
  operation: ContractOperation;
}) {
  const examples = operation.request?.examples ?? [];
  const [example, setExample] = useState(0);
  const [status, setStatus] = useState(operation.responses[0]?.status);
  const [source, setSource] = useState(false);
  const request = requestSample(operation, example);
  const outcome = operation.responses.find((item) => item.status === status);
  const lines = operationSourceLines(document, operation);
  return (
    <div className="ref-op-code">
      <div className="ref-sample">
        <p className="ref-sample-label">
          {operation.kind === 'file'
            ? 'The file'
            : operation.kind === 'receive'
              ? 'Received'
              : 'Request'}
          <span>
            {request.written ? 'example from the document' : 'example made from the schema'}
          </span>
        </p>
        {examples.length > 1 && (
          <div className="ref-tabs" role="group" aria-label="Examples">
            {examples.map((item, index) => (
              <button
                key={item.name ?? index}
                type="button"
                aria-pressed={index === example}
                title={item.summary}
                onClick={() => setExample(index)}
              >
                {item.name ?? `Example ${index + 1}`}
              </button>
            ))}
          </div>
        )}
        <SampleCode sample={request} />
        {examples[example]?.summary && (
          <p className="ref-sample-note">{examples[example]?.summary}</p>
        )}
      </div>
      {operation.responses.length > 0 && (
        <div className="ref-sample">
          <p className="ref-sample-label">
            {operation.kind === 'rpc' ? 'Returns' : 'Response'}
            <span>example made from the schema</span>
          </p>
          {operation.responses.length > 1 && (
            <div className="ref-tabs" role="group" aria-label="Responses">
              {operation.responses.map((item) => (
                <button
                  key={item.status}
                  type="button"
                  aria-pressed={item.status === status}
                  onClick={() => setStatus(item.status)}
                >
                  {item.status}
                </button>
              ))}
            </div>
          )}
          {outcome && <SampleCode sample={responseSample(outcome)} />}
        </div>
      )}
      {lines && (
        <div className="ref-sample">
          <button
            type="button"
            className="ref-source-toggle"
            aria-expanded={source}
            onClick={() => setSource(!source)}
          >
            {source ? 'Hide' : 'Show'} the source, lines {lines.start}
            {'–'}
            {lines.end}
          </button>
          {source && (
            <SourceText
              text={document.content
                .split('\n')
                .slice(lines.start - 1, lines.end)
                .join('\n')}
              start={lines.start}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SourceText({ text, start }: { text: string; start: number }) {
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <pre className="sample-code ref-source-text">
      {lines.map((line, index) => (
        <span key={index} className="ref-line">
          <span className="ref-line-number" aria-hidden="true">
            {start + index}
          </span>
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}
