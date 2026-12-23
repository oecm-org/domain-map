import {
  contractFieldKey,
  contractPayloads,
  type ContractDefinition,
  type ContractField,
  type ContractFieldName,
  type ContractOperation,
} from '@domain-map/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ContractPanel, OperationBadge } from '../ContractPanel.tsx';
import type { ContractRendererProps } from '../renderer.ts';
import { useContracts, type ContractScope } from '../scope.ts';
import './payloads.css';
import { Hint } from '../../components/Hint.tsx';
import { count } from '../../components/count.ts';

/** What the tree shows: one payload of an operation, or a named definition of a document. */
type Subject =
  | { type: 'payload'; operationKey: string; index: number }
  | { type: 'definition'; documentId: string; name: string };

/** The payload a reader most likely wants first: the body sent, else the first one. */
function firstBody(operation: ContractOperation): number {
  const index = contractPayloads(operation).findIndex(
    (payload) => payload.place !== 'Parameters' && payload.fields.length > 0,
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

/** Field names that match a search, the most used first. */
function searchFields(scope: ContractScope, text: string, limit: number): ContractFieldName[] {
  const needle = contractFieldKey(text.trim());
  return scope.fields
    .filter((group) => needle === '' || group.key.includes(needle))
    .slice(0, limit);
}

/**
 * The payloads by operation: a list of every operation with its parameters, request and
 * answers; the chosen payload as a tree with the type, limits and description of every field
 * and how often it occurs elsewhere; and for a chosen field, every place it is used.
 */
export default function PayloadExplorer({
  documentId,
  selection,
  selectionHref,
  onSelect,
  state,
}: ContractRendererProps) {
  const scope = useContracts();
  const fieldsByKey = useMemo(
    () => new Map(scope.fields.map((group) => [group.key, group])),
    [scope],
  );
  const subject = subjectOf(scope, documentId, selection, state);
  const field = state['field'] && fieldsByKey.has(state['field']) ? state['field'] : undefined;
  const focus = state['focus'];

  const with_ = (changes: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...state, ...changes }))
      if (value !== undefined) merged[key] = value;
    return merged;
  };
  const open = (next: Subject, focusPath?: string) => {
    if (next.type === 'payload')
      onSelect(
        { type: 'operation', key: next.operationKey },
        {
          state: with_({ payload: String(next.index), definition: undefined, focus: focusPath }),
        },
      );
    else
      onSelect(
        { type: 'document', id: next.documentId },
        { state: with_({ payload: undefined, definition: next.name, focus: focusPath }) },
      );
  };
  const pickField = (key: string | undefined) =>
    onSelect(selection, { state: with_({ field: key }), replace: true });

  return (
    <div className="sx-view">
      <div className="sx-bar">
        <FieldSearch scope={scope} onPick={pickField} />
        <span className="hint">
          {count(scope.fields.length, 'field')} · {count(scope.operations.size, 'operation')}
        </span>
      </div>
      <div className="workspace sx-workspace">
        <PayloadList subject={subject} onOpen={open} />
        <div className="sx-main">
          {subject ? (
            <TreeCard
              key={
                subject.type === 'payload'
                  ? `p:${subject.operationKey}:${subject.index}`
                  : `d:${subject.documentId}:${subject.name}`
              }
              subject={subject}
              field={field}
              focus={focus}
              fieldsByKey={fieldsByKey}
              onPickField={pickField}
              onOpen={open}
            />
          ) : (
            <p className="sx-none">No payloads</p>
          )}
          <UsageCard
            group={field ? fieldsByKey.get(field) : undefined}
            subject={subject}
            onPickField={pickField}
            onOpen={open}
          />
        </div>
        <ContractPanel selection={selection} selectionHref={selectionHref} />
      </div>
    </div>
  );
}

/** The subject the address names, or the first payload with a body. */
function subjectOf(
  scope: ContractScope,
  documentId: string | undefined,
  selection: ContractRendererProps['selection'],
  state: ContractRendererProps['state'],
): Subject | undefined {
  if (selection?.type === 'operation') {
    const operation = scope.operations.get(selection.key);
    if (operation) {
      const count = contractPayloads(operation).length;
      const index = Number(state['payload']);
      return {
        type: 'payload',
        operationKey: operation.key,
        index:
          Number.isInteger(index) && index >= 0 && index < count ? index : firstBody(operation),
      };
    }
  }
  const document = documentId === undefined ? undefined : scope.document(documentId);
  const definition = state['definition'];
  if (document && definition && document.definitions.some((item) => item.name === definition))
    return { type: 'definition', documentId: document.id, name: definition };
  const operations = document ? document.operations : [...scope.operations.values()];
  const first =
    operations.find((operation) =>
      contractPayloads(operation).some((item) => item.fields.length),
    ) ?? operations[0];
  return first ? { type: 'payload', operationKey: first.key, index: firstBody(first) } : undefined;
}

function PayloadList({
  subject,
  onOpen,
}: {
  subject: Subject | undefined;
  onOpen(subject: Subject): void;
}) {
  const scope = useContracts();
  const [mode, setMode] = useState<'operations' | 'definitions'>(
    subject?.type === 'definition' ? 'definitions' : 'operations',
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
      {scope.documents.map((document) => (
        <section key={document.id} className="sx-group" data-item={`document:${document.id}`}>
          <h2 data-item-label>{document.name}</h2>
          {mode === 'operations' ? (
            <ul>
              {document.operations.map((operation) => (
                <li key={operation.key} data-item={`operation:${operation.key}`}>
                  <p className="sx-operation">
                    <OperationBadge operation={operation} />
                    <span data-item-label>{operation.name}</span>
                  </p>
                  <ul className="sx-payloads">
                    {contractPayloads(operation).map((payload, index) => {
                      const here: Subject = {
                        type: 'payload',
                        operationKey: operation.key,
                        index,
                      };
                      const current = subject !== undefined && sameSubject(here, subject);
                      return (
                        <li key={payload.place}>
                          <button
                            type="button"
                            className="sx-payload"
                            aria-current={current ? 'true' : undefined}
                            {...(index === 0 ? { 'data-item-target': '' } : {})}
                            onClick={() => onOpen(here)}
                          >
                            <span>{payload.place}</span>
                            {payload.payload?.type && <code>{payload.payload.type}</code>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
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
                      aria-current={
                        subject !== undefined && sameSubject(here, subject) ? 'true' : undefined
                      }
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

/** Every path in a tree that has children, for expanding all of it. */
function branchPaths(fields: readonly ContractField[], root: readonly string[]): string[] {
  const result: string[] = [];
  const walk = (list: readonly ContractField[], path: readonly string[]) => {
    for (const field of list) {
      const here = [...path, field.name];
      if (field.children.length > 0 && !field.circular) {
        result.push(here.join('/'));
        walk(field.children, here);
      }
    }
  };
  walk(fields, root);
  return result;
}

function TreeCard({
  subject,
  field,
  focus,
  fieldsByKey,
  onPickField,
  onOpen,
}: {
  subject: Subject;
  field: string | undefined;
  focus: string | undefined;
  fieldsByKey: ReadonlyMap<string, ContractFieldName>;
  onPickField(key: string | undefined): void;
  onOpen(subject: Subject): void;
}) {
  const scope = useContracts();
  const operation =
    subject.type === 'payload' ? scope.operations.get(subject.operationKey) : undefined;
  const payload = operation
    ? contractPayloads(operation)[subject.type === 'payload' ? subject.index : 0]
    : undefined;
  const document = scope.document(
    operation?.documentId ?? (subject.type === 'definition' ? subject.documentId : ''),
  );
  const definition: ContractDefinition | undefined =
    subject.type === 'definition'
      ? document?.definitions.find((item) => item.name === subject.name)
      : undefined;
  const fields = useMemo(() => payload?.fields ?? definition?.fields ?? [], [payload, definition]);
  // A tree opens fully; payloads are small enough to read whole.
  const [open, setOpen] = useState<Set<string>>(() => new Set(branchPaths(fields, [])));
  const scroller = useRef<HTMLDivElement>(null);

  // A place picked elsewhere opens the branches above it before it is scrolled to.
  const [revealed, setRevealed] = useState(focus);
  if (focus !== revealed) {
    setRevealed(focus);
    if (focus) {
      const parts = focus.split('/');
      const above = parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
      setOpen((current) => new Set([...current, ...above]));
    }
  }

  useEffect(() => {
    if (!focus) return;
    const scrollerElement = scroller.current;
    const row = scrollerElement?.querySelector(`[data-path="${CSS.escape(focus)}"]`);
    if (!scrollerElement || !(row instanceof HTMLElement)) return;
    scrollerElement.scrollTop =
      row.getBoundingClientRect().top -
      scrollerElement.getBoundingClientRect().top +
      scrollerElement.scrollTop -
      scrollerElement.clientHeight / 3;
  }, [focus, fields]);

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
          {operation && (
            <>
              <span aria-hidden="true"> {'›'} </span>
              <OperationBadge operation={operation} /> <code>{operation.name}</code>
            </>
          )}
        </p>
        <h2>
          {payload ? payload.place : definition?.name}
          {(payload?.payload?.type || definition) && (
            <code className="sx-type">{payload ? payload.payload?.type : definition?.kind}</code>
          )}
        </h2>
        {(payload?.payload?.description || definition?.description) && (
          <p className="sx-note">{payload?.payload?.description ?? definition?.description}</p>
        )}
        <p className="sx-tools">
          <button type="button" onClick={() => setOpen(new Set(branchPaths(fields, [])))}>
            Expand all
          </button>
          <button type="button" onClick={() => setOpen(new Set())}>
            Collapse all
          </button>
          <Hint label="How to use the fields">Click a field to see where else it is used.</Hint>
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
            path={[]}
            open={open}
            onToggle={toggle}
            selectedKey={field}
            focus={focus}
            indexed={subject.type === 'payload'}
            fieldsByKey={fieldsByKey}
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
  fieldsByKey,
  onPickField,
  onOpenDefinition,
}: {
  fields: readonly ContractField[];
  path: string[];
  open: Set<string>;
  onToggle(path: string): void;
  selectedKey: string | undefined;
  focus: string | undefined;
  /** The tree is a payload, whose every row is one entry of the field index. */
  indexed: boolean;
  fieldsByKey: ReadonlyMap<string, ContractFieldName>;
  onPickField(key: string | undefined): void;
  onOpenDefinition(name: string): void;
}) {
  return (
    <ul className="sx-nodes" role="group">
      {fields.map((field) => {
        const here = [...path, field.name];
        const id = here.join('/');
        const key = contractFieldKey(field.name);
        // Every other place with this name, wherever it is, this row itself left out.
        const all = fieldsByKey.get(key)?.uses.length ?? 0;
        const elsewhere = indexed ? Math.max(0, all - 1) : all;
        const expanded = open.has(id);
        const hasChildren = field.children.length > 0 && !field.circular;
        return (
          <li
            key={`${field.location ?? ''}:${field.name}`}
            role="treeitem"
            aria-expanded={hasChildren ? expanded : undefined}
          >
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
                {field.circular && <span className="sx-chip">contains itself</span>}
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
                path={here}
                open={open}
                onToggle={onToggle}
                selectedKey={selectedKey}
                focus={focus}
                indexed={indexed}
                fieldsByKey={fieldsByKey}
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
  group,
  subject,
  onPickField,
  onOpen,
}: {
  group: ContractFieldName | undefined;
  subject: Subject | undefined;
  onPickField(key: string | undefined): void;
  onOpen(subject: Subject, focus?: string): void;
}) {
  const scope = useContracts();
  if (!group) return <Suggestions onPickField={onPickField} />;
  const common = mostCommon(group.uses.map((use) => use.field.type));
  const byDocument = new Map<string, ContractFieldName['uses']>();
  for (const use of group.uses) {
    byDocument.set(use.documentId, [...(byDocument.get(use.documentId) ?? []), use]);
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
            {'×'}
          </button>
        </h2>
        <p className="sx-summary">
          {group.uses.length} places in {byDocument.size}{' '}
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
            <h3>{scope.document(documentId)?.name}</h3>
            <table className="sx-table">
              <tbody>
                {list.map((use, index) => {
                  const operation = scope.operations.get(use.operationKey);
                  const payloadIndex = operation
                    ? contractPayloads(operation).findIndex((item) => item.place === use.place)
                    : -1;
                  const here: Subject = {
                    type: 'payload',
                    operationKey: use.operationKey,
                    index: Math.max(0, payloadIndex),
                  };
                  const current = subject !== undefined && sameSubject(here, subject);
                  return (
                    <tr key={index} className={current ? 'is-current' : undefined}>
                      <td className="sx-where">
                        <button type="button" onClick={() => onOpen(here, use.path.join('/'))}>
                          {operation && <OperationBadge operation={operation} />}
                          <code>{operation?.name}</code>
                        </button>
                        <span className="muted">{use.place}</span>
                      </td>
                      <td>
                        <code className="sx-path">
                          {highlight(use.path.join('.'), use.field.name)}
                        </code>
                      </td>
                      <td>
                        <code
                          className={`sx-type-cell${use.field.type !== common ? ' is-different' : ''}`}
                        >
                          {use.field.type}
                        </code>
                      </td>
                      <td className="muted">{use.field.required ? 'required' : 'optional'}</td>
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
  const scope = useContracts();
  const shared = scope.fields.filter((group) => group.documents.length > 1).slice(0, 14);
  return (
    <section className="sx-card sx-usage" aria-label="Fields shared between contracts">
      <header className="sx-card-head">
        <div className="title-line">
          <h2>Shared fields</h2>
          <Hint label="What shared fields are">
            Fields that several contracts carry. Pick one to see every payload with it, and whether
            its type agrees everywhere.
          </Hint>
        </div>
      </header>
      {shared.length === 0 ? (
        <p className="sx-none">None</p>
      ) : (
        <ul className="sx-suggestions">
          {shared.map((group) => (
            <li key={group.key}>
              <GroupButton group={group} onPick={onPickField} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GroupButton({ group, onPick }: { group: ContractFieldName; onPick(key: string): void }) {
  return (
    <button type="button" className="sx-group-button" onClick={() => onPick(group.key)}>
      <code>{group.names.join(' / ')}</code>
      <span className="muted">
        {group.uses.length} places · {group.documents.length} documents
      </span>
      {group.types.length > 1 && (
        <span className="sx-mismatch small">{group.types.length} types</span>
      )}
    </button>
  );
}

function FieldSearch({ scope, onPick }: { scope: ContractScope; onPick(key: string): void }) {
  const [text, setText] = useState('');
  const found = text.trim() ? searchFields(scope, text, 8) : [];
  return (
    <div className="search-box sx-search">
      <input
        className="search"
        type="search"
        placeholder="Find a field"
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
                  {group.uses.length} {'×'} in {group.documents.length}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
