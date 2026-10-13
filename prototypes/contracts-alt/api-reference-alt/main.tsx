import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ContractPanel,
  FormatBadge,
  OperationBadge,
  Party,
  type ContractSelection,
} from '../../shared/ContractPanel.tsx';
import {
  contracts,
  documentOf,
  fieldKey,
  payloadsOf,
  placeOf,
  sourceLines,
  usersHeading,
  type ContractDocument,
  type Family,
  type Field,
  type Operation,
} from '../../shared/contracts-alt.ts';
import { requestSample, responseSample, SampleCode } from '../../shared/ContractSamples.tsx';
import { MarkdownBlocks, MarkdownText } from '../../shared/ContractText.tsx';
import { model } from '../../shared/data.ts';
import { FieldTree } from '../../shared/FieldTree.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './reference.css';

const FAMILIES: { family: Family; title: string }[] = [
  { family: 'HTTP API', title: 'HTTP APIs' },
  { family: 'gRPC', title: 'gRPC services' },
  { family: 'Events', title: 'Events' },
  { family: 'File format', title: 'File formats' },
  { family: 'Other', title: 'Other' },
];

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What a search matches in an operation: its names, its place or one of its fields. */
function matchOf(operation: Operation, query: string): string | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle) return '';
  const document = documentOf(operation);
  const texts = [operation.name, operation.title, placeOf(operation), document?.name ?? ''];
  if (texts.some((text) => text.toLowerCase().includes(needle))) return '';
  const key = fieldKey(needle);
  const walk = (fields: readonly Field[]): string | undefined => {
    for (const field of fields) {
      if (fieldKey(field.name).includes(key)) return field.name;
      const inner = field.circular ? undefined : walk(field.children);
      if (inner) return inner;
    }
    return undefined;
  };
  for (const { fields } of payloadsOf(operation)) {
    const found = walk(fields);
    if (found) return `field ${found}`;
  }
  return undefined;
}

function App() {
  const [docId, setDocId] = useState(contracts.documents[0]?.id ?? '');
  const [focus, setFocus] = useState<ContractSelection>();
  const [current, setCurrent] = useState<string>();
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<{ kind: 'op' | 'def'; id: string }>();
  const content = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const document = documentOf(docId);

  const openOperation = (key: string) => {
    const operation = contracts.operations.get(key);
    if (!operation) return;
    setDocId(operation.documentId);
    setPending({ kind: 'op', id: key });
    setFocus(undefined);
  };
  const openDocument = (id: string) => {
    setDocId(id);
    setFocus(undefined);
    content.current?.scrollTo({ top: 0 });
  };

  // After a document is shown, scroll to the operation or definition that was asked for.
  useEffect(() => {
    if (!pending) return;
    const selector =
      pending.kind === 'op'
        ? `[data-op="${CSS.escape(pending.id)}"]`
        : `[data-def="${CSS.escape(pending.id)}"]`;
    content.current
      ?.querySelector(selector)
      ?.scrollIntoView({ block: 'start', behavior: REDUCED ? 'auto' : 'smooth' });
    setPending(undefined);
  }, [pending, docId]);

  // The operation at the top of the page is the one the panel describes.
  useEffect(() => {
    const root = content.current;
    if (!root) return;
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
  }, [docId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || (event.target as HTMLElement).closest('input, textarea')) return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const matches = useMemo(() => {
    const result = new Map<string, string>();
    for (const operation of contracts.operations.values()) {
      const found = matchOf(operation, query);
      if (found !== undefined) result.set(operation.key, found);
    }
    return result;
  }, [query]);

  if (!document) return null;
  const selection: ContractSelection =
    focus ?? (current ? { type: 'operation', key: current } : { type: 'document', id: docId });
  const searching = query.trim() !== '';
  const firstMatch = [...matches.keys()][0];

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="hint">
          API reference · {contracts.documents.length} documents · {contracts.operations.size}{' '}
          operations
        </span>
      </header>
      <div className="workspace reference">
        <nav className="ref-nav" aria-label="Documents and operations">
          <form
            className="ref-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              if (firstMatch) openOperation(firstMatch);
            }}
          >
            <input
              ref={search}
              id="ref-search"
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
          {FAMILIES.map(({ family, title }) => {
            const documents = contracts.documents.filter(
              (item) =>
                item.family === family &&
                (!searching || item.operations.some((operation) => matches.has(operation.key))),
            );
            if (documents.length === 0) return null;
            return (
              <section key={family} className="nav-family">
                <h2>{title}</h2>
                {documents.map((item) => (
                  <div key={item.id} className="nav-doc">
                    <button
                      type="button"
                      className="nav-doc-title"
                      aria-current={item.id === docId ? 'page' : undefined}
                      onClick={() => openDocument(item.id)}
                    >
                      <span>{item.name}</span>
                      {item.version && <span className="nav-version">{item.version}</span>}
                    </button>
                    {(item.id === docId || searching) && (
                      <ul>
                        {item.operations
                          .filter((operation) => !searching || matches.has(operation.key))
                          .map((operation) => (
                            <li key={operation.key}>
                              <button
                                type="button"
                                className="nav-op"
                                aria-current={operation.key === current ? 'true' : undefined}
                                onClick={() => openOperation(operation.key)}
                              >
                                <OperationBadge operation={operation} />
                                <span className="nav-op-text">
                                  {operation.title}
                                  {searching && matches.get(operation.key) && (
                                    <small>{matches.get(operation.key)}</small>
                                  )}
                                </span>
                                {operation.uses.length === 0 && (
                                  <span className="nav-unused" title="No interaction uses it">
                                    unused
                                  </span>
                                )}
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
          {contracts.gaps.length > 0 && (
            <section className="nav-family nav-gaps">
              <h2>Without a contract</h2>
              <ul>
                {contracts.gaps.map((gap) => (
                  <li key={gap.interactionId}>
                    <button
                      type="button"
                      className="nav-op"
                      aria-current={
                        focus?.type === 'gap' && focus.id === gap.interactionId ? 'true' : undefined
                      }
                      onClick={() => setFocus({ type: 'gap', id: gap.interactionId })}
                    >
                      <span className="op-badge op-none">NONE</span>
                      <span className="nav-op-text">
                        {gap.name}
                        <small>
                          {model.components.get(gap.from)?.name} →{' '}
                          {model.components.get(gap.to)?.name}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>
        <main className="ref-content" ref={content} tabIndex={-1}>
          <DocumentPage
            key={document.id}
            document={document}
            onOpenOperation={openOperation}
            onSelect={setFocus}
            onDefinition={(name) => setPending({ kind: 'def', id: name })}
          />
        </main>
        <ContractPanel
          selection={selection}
          onSelect={(next) => {
            if (next.type === 'operation') openOperation(next.key);
            else if (next.type === 'document') openDocument(next.id);
            else setFocus(next);
          }}
          actions={
            focus?.type === 'component' || focus?.type === 'gap'
              ? [{ label: 'Back to the page', run: () => setFocus(undefined) }]
              : undefined
          }
        />
      </div>
    </div>
  );
}

function DocumentPage({
  document,
  onOpenOperation,
  onSelect,
  onDefinition,
}: {
  document: ContractDocument;
  onOpenOperation(key: string): void;
  onSelect(selection: ContractSelection): void;
  onDefinition(name: string): void;
}) {
  const component = (id: string) => onSelect({ type: 'component', id });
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
        <h1>{document.name}</h1>
        <p className="ref-doc-meta">
          {document.version && <span>Version {document.version}</span>}
          <span>
            {document.family === 'Events' ? 'Carried by' : 'Offered by'}{' '}
            {document.providers.map((id, index) => (
              <span key={id}>
                {index > 0 && ', '}
                <Party id={id} onSelect={component} />
              </span>
            ))}
          </span>
        </p>
        {document.description && document.format !== 'markdown' && (
          <MarkdownText className="ref-lead" text={document.description} />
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
                  <button
                    type="button"
                    className="ref-overview-op"
                    onClick={() => onOpenOperation(operation.key)}
                  >
                    <OperationBadge operation={operation} />
                    <code>{placeOf(operation)}</code>
                  </button>
                </td>
                <td>{operation.title}</td>
                <td>
                  {operation.uses.length === 0 ? (
                    <span className="chip warn">nobody</span>
                  ) : (
                    [...new Set(operation.uses.map((use) => use.user))]
                      .map((id) => model.components.get(id)?.name ?? id)
                      .join(', ')
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {unused.length > 0 && (
          <p className="ref-callout">
            {unused.length === 1 ? 'One operation is' : `${unused.length} operations are`} not used
            by any interaction in the dataset:{' '}
            {unused.map((operation) => operation.name).join(', ')}.
          </p>
        )}
      </section>

      {document.operations.map((operation) => (
        <OperationSection
          key={operation.key}
          document={document}
          operation={operation}
          onSelect={onSelect}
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
                      : 'schema'}
                  {' · '}
                  {definition.usedBy.length === 0
                    ? 'not used by an operation'
                    : `in ${definition.usedBy.length} operation${definition.usedBy.length === 1 ? '' : 's'}`}
                </span>
              </h3>
              {definition.description && <p className="muted">{definition.description}</p>}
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

function OperationSection({
  document,
  operation,
  onSelect,
  onDefinition,
}: {
  document: ContractDocument;
  operation: Operation;
  onSelect(selection: ContractSelection): void;
  onDefinition(name: string): void;
}) {
  const component = (id: string) => onSelect({ type: 'component', id });
  const request = operation.request;
  return (
    <section className="ref-op" data-op={operation.key} aria-labelledby={`op-${operation.key}`}>
      <div className="ref-op-text">
        <h2 id={`op-${operation.key}`}>{operation.title}</h2>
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
              No interaction in the dataset uses this operation. It may be called from outside the
              dataset, or by nobody any more.
            </p>
          ) : (
            <ul>
              {operation.uses.map((use) => (
                <li key={use.interactionId}>
                  <Party id={use.user} onSelect={component} />
                  {use.environments.map((name) => (
                    <span key={name} className="chip">
                      {name}
                    </span>
                  ))}
                  {use.provider !== operation.providers[0] && (
                    <span className="muted">
                      on <Party id={use.provider} onSelect={component} />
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

function Samples({ document, operation }: { document: ContractDocument; operation: Operation }) {
  const examples = operation.request?.examples ?? [];
  const [example, setExample] = useState(0);
  const [status, setStatus] = useState(operation.responses[0]?.status);
  const [source, setSource] = useState(false);
  const request = requestSample(operation, example);
  const outcome = operation.responses.find((item) => item.status === status);
  const lines = sourceLines(document, operation);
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
            {source ? 'Hide' : 'Show'} the source, lines {lines.start}–{lines.end}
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

const root = window.document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
