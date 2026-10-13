import { StrictMode, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ComponentLink,
  ContractDetails,
  DocumentIcon,
  type ContractSelection,
} from '../../shared/ContractDetails.tsx';
import {
  catalog,
  componentName,
  contractDocument,
  documentsByProvider,
  flowName,
  operation as findOperation,
  operations,
  roleText,
  unused,
  verbClass,
  type ContractDocument,
  type Definition,
  type Field,
  type Operation,
  type Payload,
} from '../../shared/contracts.ts';
import { model } from '../../shared/data.ts';
import { MarkdownText } from '../../shared/Markdown.tsx';
import { ExampleValue, PayloadShape } from '../../shared/Shape.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './reference.css';

type Page =
  | { page: 'overview' }
  | { page: 'uncovered' }
  | { page: 'document'; id: string; operation?: string };

/** A part of the address, decoded; a broken escape is kept as it is. */
function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function readHash(): Page {
  const [kind, id, operation] = location.hash.replace(/^#\/?/, '').split('/').map(decode);
  if (kind === 'doc' && id && contractDocument(id))
    return { page: 'document', id, ...(operation ? { operation } : {}) };
  if (kind === 'uncovered') return { page: 'uncovered' };
  return { page: 'overview' };
}

function hashOf(page: Page): string {
  if (page.page === 'document')
    return `#/doc/${encodeURIComponent(page.id)}${page.operation ? `/${encodeURIComponent(page.operation)}` : ''}`;
  return `#/${page.page}`;
}

function App() {
  const [page, setPage] = useState<Page>(readHash);
  const [selection, setSelection] = useState<ContractSelection | undefined>(() =>
    selectionFor(readHash()),
  );
  const scroller = useRef<HTMLElement>(null);

  useEffect(() => {
    const onHash = () => {
      const next = readHash();
      setPage(next);
      const selected = selectionFor(next);
      if (selected) setSelection(selected);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // An operation in the address scrolls into view; a new page starts at the top.
  const pageKey = page.page === 'document' ? page.id : page.page;
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const target =
      page.page === 'document' && page.operation
        ? document.getElementById(anchorOf(page.operation))
        : undefined;
    if (target) target.scrollIntoView({ block: 'start' });
    else element.scrollTo({ top: 0 });
  }, [pageKey, page]);

  const go = (next: Page) => {
    const hash = hashOf(next);
    if (location.hash !== hash) {
      location.hash = hash;
      return;
    }
    // The address stays the same, so no hashchange follows: go there directly.
    setPage({ ...next });
    const selected = selectionFor(next);
    if (selected) setSelection(selected);
  };

  // Links in the panel lead to the matching place in the reference.
  const select = (next: ContractSelection) => {
    setSelection(next);
    if (next.type === 'operation') {
      const item = findOperation(next.key);
      if (item) go({ page: 'document', id: item.documentId, operation: item.name });
    } else if (next.type === 'document') {
      go({ page: 'document', id: next.id });
    } else if (next.type === 'call') {
      go({ page: 'uncovered' });
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="ref-crumb">API reference</span>
        <span className="hint">
          {catalog.documents.length} documents · {operations.length} operations ·{' '}
          {catalog.uncovered.length} calls without a contract
        </span>
      </header>
      <div className="workspace ref-workspace">
        <Navigation page={page} onGo={go} />
        <main ref={scroller} className="ref-page" aria-label="Reference">
          {page.page === 'overview' && <Overview onGo={go} onSelect={setSelection} />}
          {page.page === 'uncovered' && <Uncovered onSelect={setSelection} />}
          {page.page === 'document' && (
            <DocumentPage
              id={page.id}
              current={page.operation}
              onSelect={select}
              onPick={setSelection}
            />
          )}
        </main>
        <ContractDetails selection={selection} onSelect={select} />
      </div>
    </div>
  );
}

function selectionFor(page: Page): ContractSelection | undefined {
  if (page.page !== 'document') return undefined;
  if (!page.operation) return { type: 'document', id: page.id };
  const item = operations.find(
    (candidate) => candidate.documentId === page.id && candidate.name === page.operation,
  );
  return item ? { type: 'operation', key: item.key } : { type: 'document', id: page.id };
}

function anchorOf(name: string): string {
  return `op-${name.replace(/[^\w-]/g, '-')}`;
}

function Navigation({ page, onGo }: { page: Page; onGo(page: Page): void }) {
  const [filter, setFilter] = useState('');
  const wanted = filter.trim().toLowerCase();
  const matches = (item: Operation) =>
    !wanted ||
    [item.name, item.address, item.summary ?? '', item.verb]
      .join(' ')
      .toLowerCase()
      .includes(wanted);
  const current = page.page === 'document' ? page.id : undefined;
  // While filtering, only the documents and groups with a matching operation stay.
  const groups = documentsByProvider
    .map((group) => ({
      ...group,
      documents: group.documents
        .map((document) => ({
          document,
          items: document.operations.flatMap((key) => findOperation(key) ?? []).filter(matches),
        }))
        .filter((entry) => !wanted || entry.items.length > 0),
    }))
    .filter((group) => group.documents.length > 0);
  return (
    <nav className="ref-nav" aria-label="Contracts">
      <input
        className="search ref-filter"
        type="search"
        placeholder="Filter operations"
        aria-label="Filter operations"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      <ul className="ref-nav-top">
        <li>
          <NavLink
            to={{ page: 'overview' }}
            onGo={onGo}
            current={page.page === 'overview'}
            className="ref-nav-item"
          >
            Overview
          </NavLink>
        </li>
        <li>
          <NavLink
            to={{ page: 'uncovered' }}
            onGo={onGo}
            current={page.page === 'uncovered'}
            className="ref-nav-item"
          >
            Calls without a contract
            <span className="ref-count danger">{catalog.uncovered.length}</span>
          </NavLink>
        </li>
      </ul>
      {groups.length === 0 && (
        <p className="ref-nav-none">No operation matches “{filter.trim()}”.</p>
      )}
      {groups.map((group) => (
        <section key={group.providerId} className="ref-nav-group">
          <h2>
            {componentName(group.providerId)}
            {isChannel(group.providerId) && <span className="ref-nav-kind"> · channel</span>}
          </h2>
          <ul>
            {group.documents.map(({ document, items }) => {
              const open = wanted !== '' || document.id === current;
              return (
                <li key={document.id}>
                  <NavLink
                    to={{ page: 'document', id: document.id }}
                    onGo={onGo}
                    current={
                      document.id === current && !(page.page === 'document' && page.operation)
                    }
                    className="ref-nav-item ref-nav-document"
                  >
                    {document.name}
                    <span className="ref-format">{shortFormat(document)}</span>
                  </NavLink>
                  {open && (
                    <ul className="ref-nav-operations">
                      {items.map((item) => (
                        <li key={item.key}>
                          <NavLink
                            to={{ page: 'document', id: document.id, operation: item.name }}
                            onGo={onGo}
                            current={
                              page.page === 'document' &&
                              page.id === document.id &&
                              page.operation === item.name
                            }
                            className="ref-nav-item ref-nav-operation"
                          >
                            <span className={verbClass(item)}>{item.verb}</span>
                            <span className="ref-nav-name">{item.name}</span>
                            {item.uses.length === 0 && (
                              <span className="ref-unused-dot" title="Nobody uses it" />
                            )}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

/** A link within the reference; following it again scrolls back to its place. */
function NavLink({
  to,
  onGo,
  current,
  className,
  children,
}: {
  to: Page;
  onGo(page: Page): void;
  current: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <a
      href={hashOf(to)}
      className={className}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        event.preventDefault();
        onGo(to);
      }}
    >
      {children}
    </a>
  );
}

function isChannel(id: string): boolean {
  const kind = model.components.get(id)?.kind;
  return kind === 'channel' || kind === 'broker';
}

function shortFormat(document: ContractDocument): string {
  return (
    { openapi: 'OpenAPI', asyncapi: 'AsyncAPI', protobuf: 'gRPC', markdown: 'Text' }[
      document.format as string
    ] ?? document.format
  );
}

function Overview({
  onGo,
  onSelect,
}: {
  onGo(page: Page): void;
  onSelect(selection: ContractSelection): void;
}) {
  const used = operations.length - unused.length;
  return (
    <article className="ref-article">
      <header className="ref-head">
        <p className="ref-eyebrow">Contracts</p>
        <h1>Every documented interface</h1>
        <p className="ref-lead">
          {catalog.documents.length} documents describe {operations.length} operations: HTTP APIs,
          gRPC procedures, messages on channels and a file format. {used} of them are used by an
          interaction in the dataset; {unused.length} nobody uses, and {catalog.uncovered.length}{' '}
          calls between components have no contract at all.
        </p>
      </header>
      <table className="ref-table">
        <thead>
          <tr>
            <th scope="col">Document</th>
            <th scope="col">Served by</th>
            <th scope="col">Operations</th>
            <th scope="col">Used by</th>
          </tr>
        </thead>
        <tbody>
          {catalog.documents.map((document) => {
            const items = document.operations.flatMap((key) => findOperation(key) ?? []);
            const users = [...new Set(items.flatMap((item) => item.uses.map((use) => use.user)))];
            const idle = items.filter((item) => item.uses.length === 0).length;
            return (
              <tr key={document.id}>
                <td>
                  <button
                    type="button"
                    className="ref-link"
                    onClick={() => onGo({ page: 'document', id: document.id })}
                  >
                    {document.name}
                  </button>
                  <span className="ref-sub">
                    {document.formatLabel}
                    {document.version && ` · ${document.version}`}
                  </span>
                </td>
                <td>
                  {document.format === 'asyncapi' && <span className="ref-sub">Channel</span>}
                  {document.providers.map(componentName).join(', ')}
                </td>
                <td>
                  <span className="ref-ops">
                    {items.map((item) => (
                      <span key={item.key} className={verbClass(item)} title={item.name}>
                        {item.verb}
                      </span>
                    ))}
                  </span>
                  {idle > 0 && <span className="ref-sub warn">{idle} nobody uses</span>}
                </td>
                <td>
                  {users.map((user, index) => (
                    <span key={user}>
                      {index > 0 && ', '}
                      <button
                        type="button"
                        className="ref-link quiet"
                        onClick={() => onSelect({ type: 'component', id: user })}
                      >
                        {componentName(user)}
                      </button>
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="ref-note">
        <button type="button" className="ref-link" onClick={() => onGo({ page: 'uncovered' })}>
          {catalog.uncovered.length} calls without a contract
        </button>{' '}
        are listed on their own page.
      </p>
    </article>
  );
}

function Uncovered({ onSelect }: { onSelect(selection: ContractSelection): void }) {
  return (
    <article className="ref-article">
      <header className="ref-head">
        <p className="ref-eyebrow">Gaps</p>
        <h1>Calls without a contract</h1>
        <p className="ref-lead">
          These calls and messages between components point at no documented operation. Accesses to
          databases ({catalog.dataAccess.length}) are left out: the data structures describe them.
        </p>
      </header>
      <table className="ref-table">
        <thead>
          <tr>
            <th scope="col">Call</th>
            <th scope="col">From → to</th>
            <th scope="col">In flows</th>
            <th scope="col">Why</th>
          </tr>
        </thead>
        <tbody>
          {catalog.uncovered.map((call) => (
            <tr key={call.interactionId}>
              <td>
                <button
                  type="button"
                  className="ref-link"
                  onClick={() => onSelect({ type: 'call', id: call.interactionId })}
                >
                  {call.name}
                </button>
                <span className="ref-sub">{call.protocol}</span>
              </td>
              <td>
                {componentName(call.from)} → {componentName(call.to)}
              </td>
              <td>{call.flows.map(flowName).join(', ') || <span className="muted">none</span>}</td>
              <td className="muted">{call.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

function DocumentPage({
  id,
  current,
  onSelect,
  onPick,
}: {
  id: string;
  current: string | undefined;
  onSelect(selection: ContractSelection): void;
  /** Selects without moving the reference. */
  onPick(selection: ContractSelection): void;
}) {
  const document = contractDocument(id);
  const items = useMemo(
    () => document?.operations.flatMap((key) => findOperation(key) ?? []) ?? [],
    [document],
  );
  if (!document) return null;
  const idle = items.filter((item) => item.uses.length === 0).length;
  return (
    <article className="ref-article">
      <header className="ref-head">
        <p className="ref-eyebrow">
          <DocumentIcon size={15} /> {document.formatLabel}
          {document.version && ` · version ${document.version}`}
        </p>
        <h1>{document.name}</h1>
        {document.description && <p className="ref-lead">{document.description}</p>}
        <dl className="ref-facts">
          <div>
            <dt>{document.format === 'asyncapi' ? 'Channel' : 'Served by'}</dt>
            <dd>
              {document.providers.map((provider) => (
                <ComponentLink key={provider} id={provider} onSelect={onPick} />
              ))}
            </dd>
          </div>
          <div>
            <dt>Operations</dt>
            <dd>
              {items.length}
              {idle > 0 && <span className="warn"> · {idle} nobody uses</span>}
            </dd>
          </div>
          {document.source && (
            <div>
              <dt>From</dt>
              <dd>{document.source}</dd>
            </div>
          )}
        </dl>
      </header>
      {document.format === 'markdown' ? (
        <>
          {items.map((item) => (
            <section key={item.key} id={anchorOf(item.name)} className="ref-op ref-op-file">
              <div className="ref-op-text">
                <OperationTitle operation={item} onPick={onPick} current={current === item.name} />
                <UsedBy operation={item} onPick={onPick} />
              </div>
            </section>
          ))}
          <MarkdownText text={document.content} className="ref-markdown" />
        </>
      ) : (
        items.map((item) => (
          <OperationSection
            key={item.key}
            operation={item}
            current={current === item.name}
            onPick={onPick}
          />
        ))
      )}
      {document.definitions.length > 0 && (
        <section className="ref-definitions" aria-labelledby="ref-definitions">
          <h2 id="ref-definitions">Definitions</h2>
          <p className="ref-note">
            The named types the operations above use, as the document defines them.
          </p>
          {document.definitions.map((definition) => (
            <DefinitionBlock key={definition.name} definition={definition} onSelect={onSelect} />
          ))}
        </section>
      )}
    </article>
  );
}

function OperationTitle({
  operation,
  current,
  onPick,
}: {
  operation: Operation;
  current: boolean;
  onPick(selection: ContractSelection): void;
}) {
  return (
    <>
      <h2 className={`ref-op-title${current ? ' is-current' : ''}`}>
        <button type="button" onClick={() => onPick({ type: 'operation', key: operation.key })}>
          <span className={verbClass(operation)}>{operation.verb}</span>
          <code>{operation.address}</code>
        </button>
      </h2>
      <p className="ref-op-name">
        <code>{operation.name}</code>
        {operation.summary && operation.kind !== 'file' && <span> {operation.summary}</span>}
      </p>
    </>
  );
}

function UsedBy({
  operation,
  onPick,
}: {
  operation: Operation;
  onPick(selection: ContractSelection): void;
}) {
  if (operation.uses.length === 0) {
    return (
      <p className="ref-unused">
        <strong>Nobody uses this operation.</strong> No interaction in the dataset points at it.
      </p>
    );
  }
  return (
    <ul className="ref-used-by" aria-label="Used by">
      {operation.uses.map((use) => (
        <li key={use.interactionId}>
          <ComponentLink id={use.user} onSelect={onPick} />{' '}
          <span className="muted">{roleText(use)}</span>
          {use.flows.length > 0 && (
            <span className="ref-flows"> in {use.flows.map(flowName).join(', ')}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function OperationSection({
  operation,
  current,
  onPick,
}: {
  operation: Operation;
  current: boolean;
  onPick(selection: ContractSelection): void;
}) {
  const sent = operation.payloads.filter((payload) => payload.role !== 'response');
  const answers = operation.payloads.filter((payload) => payload.role === 'response');
  const shown = [
    ...sent.filter((payload) => payload.role !== 'parameters'),
    ...answers.filter((payload) => payload.fields.length > 0).slice(0, 1),
  ];
  return (
    <section
      id={anchorOf(operation.name)}
      className={`ref-op${operation.uses.length === 0 ? ' is-unused' : ''}`}
    >
      <div className="ref-op-text">
        <OperationTitle operation={operation} current={current} onPick={onPick} />
        <UsedBy operation={operation} onPick={onPick} />
        {operation.description && <p className="ref-description">{operation.description}</p>}
        {sent.map((payload, index) => (
          <div key={index} className="ref-payload">
            <h3>
              {payload.label}
              {payload.type && <code className="ref-type">{payload.type}</code>}
              {payload.mediaType && <span className="muted"> {payload.mediaType}</span>}
            </h3>
            {payload.description && <p className="ref-note">{payload.description}</p>}
            <FieldTable fields={payload.fields} parameters={payload.role === 'parameters'} />
          </div>
        ))}
        {answers.length > 0 && (
          <div className="ref-payload">
            <h3>Responses</h3>
            <ul className="ref-responses">
              {answers.map((payload) => (
                <Response key={payload.label} payload={payload} />
              ))}
            </ul>
          </div>
        )}
      </div>
      {shown.length > 0 && (
        <aside className="ref-op-code" aria-label="Shape">
          {shown.map((payload, index) => (
            <ShapeBlock key={index} payload={payload} />
          ))}
        </aside>
      )}
    </section>
  );
}

function ShapeBlock({ payload }: { payload: Payload }) {
  const [example, setExample] = useState(0);
  const examples = payload.examples ?? [];
  const chosen = examples[example];
  return (
    <div className="ref-code">
      <p className="ref-code-head">
        <span>
          {payload.role === 'response' ? payload.label : payload.label.replace(/ .*$/, '')}
        </span>
        {examples.length > 0 && (
          <span className="ref-code-tabs" role="group" aria-label="Example">
            <button type="button" aria-pressed={example === -1} onClick={() => setExample(-1)}>
              Shape
            </button>
            {examples.map((item, index) => (
              <button
                key={index}
                type="button"
                aria-pressed={example === index}
                onClick={() => setExample(index)}
              >
                {item.name ?? `Example ${index + 1}`}
              </button>
            ))}
          </span>
        )}
      </p>
      {chosen ? (
        <>
          {chosen.summary && <p className="ref-code-note">{chosen.summary}</p>}
          <ExampleValue value={chosen.value} />
        </>
      ) : (
        <PayloadShape payload={payload} />
      )}
    </div>
  );
}

function Response({ payload }: { payload: Payload }) {
  const head = (
    <span className="ref-response-head">
      <span className={`status status-${payload.status?.charAt(0) ?? 'x'}`}>{payload.status}</span>
      <span>{payload.description}</span>
      {payload.type && <code className="ref-type">{payload.type}</code>}
    </span>
  );
  if (payload.fields.length === 0) return <li className="ref-response">{head}</li>;
  return (
    <li className="ref-response">
      <details open={payload.status?.startsWith('2')}>
        <summary>{head}</summary>
        <FieldTable fields={payload.fields} />
      </details>
    </li>
  );
}

function FieldTable({ fields, parameters = false }: { fields: Field[]; parameters?: boolean }) {
  if (fields.length === 0) return <p className="ref-note">No fields.</p>;
  return (
    <div className="ref-fields" role="table" aria-label="Fields">
      {fields.map((field) => (
        <FieldRow key={field.name} field={field} depth={0} parameters={parameters} />
      ))}
    </div>
  );
}

function FieldRow({
  field,
  depth,
  parameters,
}: {
  field: Field;
  depth: number;
  parameters: boolean;
}) {
  const [open, setOpen] = useState(false);
  const notes: ReactNode[] = [];
  if (parameters && field.location) notes.push(`in ${field.location}`);
  notes.push(...field.constraints);
  return (
    <>
      <div className="ref-field" role="row" style={{ paddingLeft: `${depth * 18}px` }}>
        <div className="ref-field-name" role="cell">
          {field.children.length > 0 ? (
            <button
              type="button"
              className="ref-toggle"
              aria-expanded={open}
              aria-label={`${open ? 'Hide' : 'Show'} the fields of ${field.name}`}
              onClick={() => setOpen(!open)}
            >
              {open ? '▾' : '▸'}
            </button>
          ) : (
            <span className="ref-toggle-space" />
          )}
          <span className="ref-field-label">
            <code>{field.name}</code>
            {field.required === true && <span className="ref-required">required</span>}
          </span>
        </div>
        <div className="ref-field-info" role="cell">
          <code className="ref-type">{field.type}</code>
          {field.description && <span className="ref-field-description">{field.description}</span>}
          {field.values && (
            <span className="ref-values">
              {field.values.map((value) => (
                <code key={value}>{value}</code>
              ))}
            </span>
          )}
          {notes.length > 0 && <span className="ref-constraints">{notes.join(' · ')}</span>}
        </div>
      </div>
      {open &&
        field.children.map((child) => (
          <FieldRow key={child.name} field={child} depth={depth + 1} parameters={false} />
        ))}
    </>
  );
}

function DefinitionBlock({
  definition,
  onSelect,
}: {
  definition: Definition;
  onSelect(selection: ContractSelection): void;
}) {
  return (
    <section className="ref-definition" id={`def-${definition.name}`}>
      <h3>
        <code>{definition.name}</code> <span className="muted">{definition.kind}</span>
      </h3>
      {definition.description && <p className="ref-note">{definition.description}</p>}
      {definition.values ? (
        <p className="ref-values">
          {definition.values.map((value) => (
            <code key={value}>{value}</code>
          ))}
        </p>
      ) : (
        <FieldTable fields={definition.fields} />
      )}
      <p className="ref-note">
        {definition.usedBy.length === 0 ? (
          'No operation uses it.'
        ) : (
          <>
            Used in{' '}
            {definition.usedBy.map((key, index) => {
              const item = findOperation(key);
              return (
                <span key={key}>
                  {index > 0 && ', '}
                  <button
                    type="button"
                    className="ref-link quiet mono"
                    onClick={() => onSelect({ type: 'operation', key })}
                  >
                    {item?.name ?? key}
                  </button>
                </span>
              );
            })}
          </>
        )}
      </p>
    </section>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
