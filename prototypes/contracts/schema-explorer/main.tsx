import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { payloadRoot } from '../../shared/contractlogic.ts';
import { createRoot } from 'react-dom/client';
import { ContractDetails, type ContractSelection } from '../../shared/ContractDetails.tsx';
import {
  catalog,
  contractDocument,
  fieldGroup,
  fieldKey,
  operation as findOperation,
  operations,
  searchFields,
  verbClass,
  type Definition,
  type Field,
  type FieldGroup,
  type Operation,
} from '../../shared/contracts.ts';
import { model } from '../../shared/data.ts';
import { pathText, walkFields } from '../../shared/schemas.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './explorer.css';

/** What the tree shows: one payload of an operation, or a named definition of a document. */
type Subject =
  | { type: 'payload'; operationKey: string; index: number }
  | { type: 'definition'; documentId: string; name: string };

interface View {
  subject: Subject;
  field?: string;
  /** The path to reveal and mark in the tree, after picking a place where a field is used. */
  focus?: string;
}

const FIRST: Subject = { type: 'payload', operationKey: 'public-api-openapi/startTopUp', index: 1 };

function readHash(): View {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  const payload = params.get('payload');
  const definition = params.get('definition');
  const field = params.get('field') ?? undefined;
  let subject: Subject = FIRST;
  if (payload) {
    const at = payload.lastIndexOf(':');
    const operationKey = at > 0 ? payload.slice(0, at) : payload;
    const index = at > 0 ? Number(payload.slice(at + 1)) : 0;
    if (findOperation(operationKey)) subject = { type: 'payload', operationKey, index };
  } else if (definition) {
    const [documentId = '', name = ''] = definition.split(':');
    if (contractDocument(documentId)) subject = { type: 'definition', documentId, name };
  }
  return { subject, ...(field && fieldGroup(field) ? { field } : {}) };
}

function App() {
  const [view, setView] = useState<View>(readHash);
  const [panel, setPanel] = useState<ContractSelection | undefined>(() =>
    panelFor(readHash().subject),
  );
  useEffect(() => {
    const onHash = () => {
      const next = readHash();
      setView(next);
      setPanel(panelFor(next.subject));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const open = (subject: Subject, focus?: string) => {
    setView((current) => ({ ...current, subject, ...(focus ? { focus } : { focus: undefined }) }));
    setPanel(panelFor(subject));
  };
  const pickField = (key: string | undefined) =>
    setView((current) => {
      const next: View = { subject: current.subject };
      if (key) next.field = key;
      if (current.focus) next.focus = current.focus;
      return next;
    });

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="sx-crumb">Schema explorer</span>
        <FieldSearch onPick={pickField} />
        <span className="hint">
          {catalog.fields.size} distinct field names in {operations.length} operations
        </span>
      </header>
      <div className="workspace sx-workspace">
        <PayloadList subject={view.subject} onOpen={open} />
        <main className="sx-main">
          {/* A new subject gets a new tree, opened fully in its first drawing. */}
          <TreeCard
            key={
              view.subject.type === 'payload'
                ? `p:${view.subject.operationKey}:${view.subject.index}`
                : `d:${view.subject.documentId}:${view.subject.name}`
            }
            view={view}
            onPickField={pickField}
            onOpen={open}
          />
          <UsageCard
            fieldKeyName={view.field}
            subject={view.subject}
            onPickField={pickField}
            onOpen={open}
          />
        </main>
        <ContractDetails
          selection={panel}
          onSelect={(next) => {
            setPanel(next);
            if (next.type === 'operation') {
              const item = findOperation(next.key);
              if (item) open({ type: 'payload', operationKey: item.key, index: firstBody(item) });
            }
          }}
        />
      </div>
    </div>
  );
}

function panelFor(subject: Subject): ContractSelection {
  return subject.type === 'payload'
    ? { type: 'operation', key: subject.operationKey }
    : { type: 'document', id: subject.documentId };
}

/** The payload a reader most likely wants first: the body sent, else the first one. */
function firstBody(item: Operation): number {
  const index = item.payloads.findIndex(
    (payload) => payload.role !== 'parameters' && payload.fields.length > 0,
  );
  return Math.max(0, index);
}

function sameSubject(a: Subject, b: Subject): boolean {
  return a.type === 'payload' && b.type === 'payload'
    ? a.operationKey === b.operationKey && a.index === b.index
    : a.type === 'definition' && b.type === 'definition'
      ? a.documentId === b.documentId && a.name === b.name
      : false;
}

function PayloadList({ subject, onOpen }: { subject: Subject; onOpen(subject: Subject): void }) {
  const [mode, setMode] = useState<'operations' | 'definitions'>(
    subject.type === 'definition' ? 'definitions' : 'operations',
  );
  return (
    <nav className="sx-list" aria-label="Payloads">
      <div className="segmented sx-mode" role="group" aria-label="List">
        <button
          type="button"
          aria-pressed={mode === 'operations'}
          onClick={() => setMode('operations')}
        >
          By operation
        </button>
        <button
          type="button"
          aria-pressed={mode === 'definitions'}
          onClick={() => setMode('definitions')}
        >
          Definitions
        </button>
      </div>
      {catalog.documents.map((document) => (
        <section key={document.id} className="sx-group">
          <h2>{document.name}</h2>
          {mode === 'operations' ? (
            <ul>
              {document.operations.map((key) => {
                const item = findOperation(key);
                if (!item) return null;
                return (
                  <li key={key}>
                    <p className="sx-operation">
                      <span className={verbClass(item)}>{item.verb}</span>
                      <span>{item.name}</span>
                    </p>
                    <ul className="sx-payloads">
                      {item.payloads.map((payload, index) => {
                        const here: Subject = { type: 'payload', operationKey: key, index };
                        return (
                          <li key={index}>
                            <button
                              type="button"
                              className="sx-payload"
                              aria-current={sameSubject(here, subject) ? 'true' : undefined}
                              onClick={() => onOpen(here)}
                            >
                              <span>
                                {payload.status ? `Response ${payload.status}` : payload.label}
                              </span>
                              {payload.type && <code>{payload.type}</code>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          ) : document.definitions.length === 0 ? (
            <p className="sx-none">No named definitions.</p>
          ) : (
            <ul className="sx-payloads">
              {document.definitions.map((definition) => {
                const here: Subject = {
                  type: 'definition',
                  documentId: document.id,
                  name: definition.name,
                };
                return (
                  <li key={definition.name}>
                    <button
                      type="button"
                      className="sx-payload"
                      aria-current={sameSubject(here, subject) ? 'true' : undefined}
                      onClick={() => onOpen(here)}
                    >
                      <code>{definition.name}</code>
                      <span className="muted">{definition.kind}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </nav>
  );
}

function definitionOf(subject: Extract<Subject, { type: 'definition' }>): Definition | undefined {
  return contractDocument(subject.documentId)?.definitions.find(
    (item) => item.name === subject.name,
  );
}

/** Every path in a tree that has children, for expanding all of it. */
function branchPaths(fields: readonly Field[], root: string[]): string[] {
  const result: string[] = [];
  walkFields(
    fields,
    (field, path) => {
      if (field.children.length > 0) result.push(path.join('/'));
    },
    root,
  );
  return result;
}

function TreeCard({
  view,
  onPickField,
  onOpen,
}: {
  view: View;
  onPickField(key: string | undefined): void;
  onOpen(subject: Subject): void;
}) {
  const { subject } = view;
  const item = subject.type === 'payload' ? findOperation(subject.operationKey) : undefined;
  const payload = item?.payloads[subject.type === 'payload' ? subject.index : 0];
  const definition = subject.type === 'definition' ? definitionOf(subject) : undefined;
  const document = contractDocument(
    item?.documentId ?? (subject.type === 'definition' ? subject.documentId : ''),
  );
  const fields = useMemo(() => payload?.fields ?? definition?.fields ?? [], [payload, definition]);
  // Paths start like those of the field index: inside the items of a list payload.
  const root = useMemo(() => (payload ? payloadRoot(payload) : []), [payload]);
  // A tree opens fully; payloads are small enough to read whole.
  const [open, setOpen] = useState<Set<string>>(() => new Set(branchPaths(fields, root)));
  const scroller = useRef<HTMLDivElement>(null);

  // A place picked in this tree opens the branches above it before it is scrolled to.
  const [revealed, setRevealed] = useState(view.focus);
  if (view.focus !== revealed) {
    setRevealed(view.focus);
    if (view.focus) {
      const parts = view.focus.split('/');
      const above = parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
      setOpen((current) => new Set([...current, ...above]));
    }
  }

  useEffect(() => {
    if (!view.focus) return;
    const row = scroller.current?.querySelector(`[data-path="${CSS.escape(view.focus)}"]`);
    row?.scrollIntoView({ block: 'center' });
  }, [view.focus, fields]);

  const toggle = (path: string) => {
    const next = new Set(open);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setOpen(next);
  };

  return (
    <section className="sx-card sx-tree-card" aria-label="Fields">
      <header className="sx-card-head">
        <p className="sx-trail">
          {document?.name}
          {item && (
            <>
              <span aria-hidden="true"> › </span>
              <span className={verbClass(item)}>{item.verb}</span> <code>{item.name}</code>
            </>
          )}
        </p>
        <h2>
          {payload
            ? payload.status
              ? `Response ${payload.status}`
              : payload.label
            : definition?.name}
          {(payload?.type || definition) && (
            <code className="sx-type">{payload ? payload.type : definition?.kind}</code>
          )}
        </h2>
        {(payload?.description || definition?.description) && (
          <p className="sx-note">{payload?.description ?? definition?.description}</p>
        )}
        <p className="sx-tools">
          <button type="button" onClick={() => setOpen(new Set(branchPaths(fields, root)))}>
            Expand all
          </button>
          <button type="button" onClick={() => setOpen(new Set())}>
            Collapse all
          </button>
          <span className="muted">Click a field to see where else it is used.</span>
        </p>
      </header>
      <div ref={scroller} className="sx-tree" role="tree" aria-label="Fields">
        {fields.length === 0 ? (
          <p className="sx-none">
            {definition?.values ? `Values: ${definition.values.join(', ')}` : 'No fields.'}
          </p>
        ) : (
          <FieldNodes
            fields={fields}
            path={root}
            open={open}
            onToggle={toggle}
            selectedKey={view.field}
            focus={view.focus}
            indexed={subject.type === 'payload'}
            onPickField={onPickField}
            onOpenDefinition={(name) => {
              if (document && document.definitions.some((entry) => entry.name === name))
                onOpen({ type: 'definition', documentId: document.id, name });
            }}
          />
        )}
      </div>
    </section>
  );
}

function FieldNodes({
  fields,
  path,
  open,
  onToggle,
  selectedKey,
  focus,
  indexed,
  onPickField,
  onOpenDefinition,
}: {
  fields: readonly Field[];
  path: string[];
  open: Set<string>;
  onToggle(path: string): void;
  selectedKey: string | undefined;
  focus: string | undefined;
  /** The tree is a payload, whose every row is one entry of the field index. */
  indexed: boolean;
  onPickField(key: string | undefined): void;
  onOpenDefinition(name: string): void;
}) {
  return (
    <ul className="sx-nodes" role="group">
      {fields.map((field) => {
        const here = [...path, field.name];
        const id = here.join('/');
        const key = fieldKey(field.name);
        // Every other place with this name, wherever it is, this row itself left out.
        const all = catalog.fields.get(key)?.length ?? 0;
        const elsewhere = indexed ? Math.max(0, all - 1) : all;
        const expanded = open.has(id);
        const hasChildren = field.children.length > 0;
        return (
          <li key={field.name} role="treeitem" aria-expanded={hasChildren ? expanded : undefined}>
            <div
              className={`sx-row${key === selectedKey ? ' is-selected' : ''}${focus === id ? ' is-focus' : ''}`}
              data-path={id}
            >
              {hasChildren ? (
                <button
                  type="button"
                  className="sx-toggle"
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} ${field.name}`}
                  onClick={() => onToggle(id)}
                >
                  {expanded ? '▾' : '▸'}
                </button>
              ) : (
                <span className="sx-toggle" aria-hidden="true" />
              )}
              <button
                type="button"
                className="sx-name"
                onClick={() => onPickField(key === selectedKey ? undefined : key)}
              >
                {field.name}
                {field.required && (
                  <span className="sx-required" title="required">
                    *
                  </span>
                )}
              </button>
              <span className="sx-row-type">
                {field.definition ? (
                  <button
                    type="button"
                    className="sx-definition"
                    onClick={() => onOpenDefinition(field.definition ?? '')}
                  >
                    {field.type}
                  </button>
                ) : (
                  <code>{field.type}</code>
                )}
                {field.location && <span className="sx-chip">in {field.location}</span>}
                {field.values && (
                  <span className="sx-values">
                    {field.values.map((value) => (
                      <code key={value}>{value}</code>
                    ))}
                  </span>
                )}
                {field.constraints.map((constraint) => (
                  <span key={constraint} className="sx-chip">
                    {constraint}
                  </span>
                ))}
                {field.recursive && <span className="sx-chip">contains itself</span>}
              </span>
              <button
                type="button"
                className={`sx-elsewhere${elsewhere === 0 ? ' is-none' : ''}`}
                onClick={() => onPickField(key)}
                title="Where else this field is used"
              >
                {elsewhere === 0 ? 'only here' : `${elsewhere} more`}
              </button>
              {field.description && <p className="sx-description">{field.description}</p>}
            </div>
            {hasChildren && expanded && (
              <FieldNodes
                fields={field.children}
                path={field.type.startsWith('array of') ? [...here, '[]'] : here}
                open={open}
                onToggle={onToggle}
                selectedKey={selectedKey}
                focus={focus}
                indexed={indexed}
                onPickField={onPickField}
                onOpenDefinition={onOpenDefinition}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function UsageCard({
  fieldKeyName,
  subject,
  onPickField,
  onOpen,
}: {
  fieldKeyName: string | undefined;
  subject: Subject;
  onPickField(key: string | undefined): void;
  onOpen(subject: Subject, focus?: string): void;
}) {
  const group = fieldKeyName ? fieldGroup(fieldKeyName) : undefined;
  if (!group) return <Suggestions onPickField={onPickField} />;
  const common = mostCommon(group.occurrences.map((occurrence) => occurrence.field.type));
  const byDocument = new Map<string, typeof group.occurrences>();
  for (const occurrence of group.occurrences) {
    const documentId = findOperation(occurrence.operationKey)?.documentId ?? '';
    byDocument.set(documentId, [...(byDocument.get(documentId) ?? []), occurrence]);
  }
  return (
    <section className="sx-card sx-usage" aria-label="Where the field is used">
      <header className="sx-card-head">
        <p className="sx-trail">Where it is used</p>
        <h2>
          {group.names.map((name, index) => (
            <span key={name}>
              {index > 0 && <span className="muted"> / </span>}
              <code className="sx-field-name">{name}</code>
            </span>
          ))}
          <button
            type="button"
            className="sx-clear"
            onClick={() => onPickField(undefined)}
            aria-label="Close"
          >
            ×
          </button>
        </h2>
        <p className="sx-summary">
          {group.occurrences.length} places in {byDocument.size}{' '}
          {byDocument.size === 1 ? 'document' : 'documents'}
          {group.types.length > 1 ? (
            <span className="sx-mismatch">
              {group.types.length} different types: {group.types.join(', ')}
            </span>
          ) : (
            <span className="sx-match">always {group.types[0]}</span>
          )}
          {group.names.length > 1 && (
            <span className="sx-spellings">spelled {group.names.length} ways</span>
          )}
        </p>
      </header>
      <div className="sx-usage-body">
        {[...byDocument].map(([documentId, list]) => (
          <div key={documentId} className="sx-usage-group">
            <h3>{contractDocument(documentId)?.name}</h3>
            <table className="sx-table">
              <colgroup>
                <col style={{ width: '42%' }} />
                <col style={{ width: '28%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '12%' }} />
              </colgroup>
              <tbody>
                {list.map((occurrence, index) => {
                  const item = findOperation(occurrence.operationKey);
                  const payload = item?.payloads[occurrence.payloadIndex];
                  const here: Subject = {
                    type: 'payload',
                    operationKey: occurrence.operationKey,
                    index: occurrence.payloadIndex,
                  };
                  const current = sameSubject(here, subject);
                  return (
                    <tr key={index} className={current ? 'is-current' : undefined}>
                      <td className="sx-where">
                        <button
                          type="button"
                          onClick={() => onOpen(here, occurrence.path.join('/'))}
                        >
                          {item && <span className={verbClass(item)}>{item.verb}</span>}
                          <code>{item?.name}</code>
                        </button>
                        <span className="muted">
                          {payload?.status ? `Response ${payload.status}` : payload?.label}
                        </span>
                      </td>
                      <td>
                        <code className="sx-path">
                          {highlight(pathText(occurrence.path), occurrence.field.name)}
                        </code>
                      </td>
                      <td>
                        <code
                          className={`sx-type-cell${occurrence.field.type !== common ? ' is-different' : ''}`}
                        >
                          {occurrence.field.type}
                        </code>
                      </td>
                      <td className="muted">
                        {occurrence.field.required === true
                          ? 'required'
                          : occurrence.field.required === false
                            ? 'optional'
                            : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}

function highlight(path: string, name: string) {
  const at = path.lastIndexOf(name);
  if (at < 0) return path;
  return (
    <>
      {path.slice(0, at)}
      <mark>{name}</mark>
      {path.slice(at + name.length)}
    </>
  );
}

function mostCommon(values: readonly string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function Suggestions({ onPickField }: { onPickField(key: string): void }) {
  const shared = searchFields('', 14).filter((group) => group.documents > 1);
  return (
    <section className="sx-card sx-usage" aria-label="Fields shared between contracts">
      <header className="sx-card-head">
        <p className="sx-trail">Where is a field used?</p>
        <h2>Fields that several contracts share</h2>
        <p className="sx-note">
          Pick one to see every payload that carries it, and whether its type agrees everywhere.
        </p>
      </header>
      <ul className="sx-suggestions">
        {shared.map((group) => (
          <li key={group.key}>
            <GroupButton group={group} onPick={onPickField} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GroupButton({ group, onPick }: { group: FieldGroup; onPick(key: string): void }) {
  return (
    <button type="button" className="sx-group-button" onClick={() => onPick(group.key)}>
      <code>{group.names.join(' / ')}</code>
      <span className="muted">
        {group.occurrences.length} places · {group.documents} documents
      </span>
      {group.types.length > 1 && (
        <span className="sx-mismatch small">{group.types.length} types</span>
      )}
    </button>
  );
}

function FieldSearch({ onPick }: { onPick(key: string): void }) {
  const [text, setText] = useState('');
  const found = text.trim() ? searchFields(text, 8) : [];
  return (
    <div className="search-box sx-search">
      <input
        className="search"
        type="search"
        placeholder="Where is a field used? Try movementId"
        aria-label="Find a field"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && found[0]) {
            onPick(found[0].key);
            setText('');
          }
        }}
      />
      {found.length > 0 && (
        <ul className="search-results">
          {found.map((group) => (
            <li key={group.key}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(group.key);
                }}
              >
                <code>{group.names.join(' / ')}</code>
                <span className="muted">
                  {group.occurrences.length} × in {group.documents}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
