import {
  contractFieldKey as fieldKey,
  type ContractDefinition as Definition,
  type ContractField as Field,
  type ContractFieldName as FieldName,
  type ContractFieldUse as FieldUse,
} from '@domain-map/core';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ContractPanel, FormatBadge, OperationBadge } from '../ContractPanel.tsx';
import { FieldHead, FieldTree } from '../FieldTree.tsx';
import type { ContractRendererProps, ContractSelection } from '../renderer.ts';
import { useContracts, type ContractScope } from '../scope.ts';
import './fields.css';
import {
  ancestors,
  fieldItemKey,
  matching,
  treeOf,
  type Item,
  type Node,
  type TreeIndex,
} from './tree.ts';

type Mode = 'contracts' | 'definitions' | 'names';
type Picked = { type: 'item'; key: string } | { type: 'name'; key: string };

const MODES: { value: Mode; label: string }[] = [
  { value: 'contracts', label: 'By contract' },
  { value: 'definitions', label: 'By definition' },
  { value: 'names', label: 'All field names' },
];

/** A column of a text file holds a string; it differs from no other string. */
function comparable(type: string): string {
  return type === 'text column' ? 'string' : type;
}

/** The types of a field name that really differ. */
function distinctTypes(name: FieldName): string[] {
  return [...new Set(name.types.map(comparable))];
}

/** Definitions with the same name in more than one document, such as Money or Posting. */
function namesakesOf(scope: ContractScope): Map<string, Definition[]> {
  const byName = new Map<string, Definition[]>();
  for (const definition of scope.definitions.values()) {
    const key = fieldKey(definition.name);
    byName.set(key, [...(byName.get(key) ?? []), definition]);
  }
  return byName;
}

/** The contract the panel describes for whatever is picked. */
function panelFor(
  scope: ContractScope,
  index: TreeIndex,
  picked: Picked,
): ContractSelection | undefined {
  if (picked.type === 'name') {
    const first = scope.fields.find((item) => item.key === picked.key)?.uses[0];
    return first ? { type: 'operation', key: first.operationKey } : undefined;
  }
  const node = index.items.get(picked.key)?.node;
  if (!node) return undefined;
  switch (node.kind) {
    case 'document':
      return { type: 'document', id: node.document.id };
    case 'operation':
    case 'payload':
      return { type: 'operation', key: node.operation.key };
    case 'definition':
      return { type: 'document', id: node.definition.documentId };
    case 'field':
      return node.operation
        ? { type: 'operation', key: node.operation.key }
        : { type: 'document', id: node.documentId };
  }
}

/** Scrolls a list, and only it, to an element inside it. */
function scrollInside(root: HTMLElement | null, element: Element | null): void {
  if (!root || !element) return;
  const box = element.getBoundingClientRect();
  const area = root.getBoundingClientRect();
  if (box.top >= area.top && box.bottom <= area.bottom) return;
  root.scrollTop += box.top - area.top - area.height / 3;
}

/**
 * Every payload as a tree by contract, down to the last field; a search over field names
 * whatever their spelling; the fields that travel through many contracts; and the names used
 * with different types.
 */
export default function FieldIndex({
  documentId,
  selection,
  selectionHref,
  onSelect,
  state,
}: ContractRendererProps) {
  const scope = useContracts();
  const index = treeOf(scope);
  const namesakes = useMemo(() => namesakesOf(scope), [scope]);
  const [mode, setMode] = useState<Mode>(
    state['item']?.startsWith('df:') ? 'definitions' : 'contracts',
  );
  const [query, setQuery] = useState('');
  const picked: Picked | undefined = state['item']
    ? { type: 'item', key: state['item'] }
    : state['name']
      ? { type: 'name', key: state['name'] }
      : undefined;
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const open = new Set(index.contractRoots);
    if (picked?.type === 'item') for (const key of ancestors(index, picked.key)) open.add(key);
    return open;
  });
  const search = useRef<HTMLInputElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const roots = mode === 'definitions' ? index.definitionRoots : index.contractRoots;
  const found = useMemo(() => matching(index, roots, query), [index, roots, query]);
  const names = useMemo(() => {
    const needle = fieldKey(query.trim());
    return needle ? scope.fields.filter((item) => item.key.includes(needle)) : scope.fields;
  }, [scope, query]);

  const pick = (next: Picked) => {
    const nextState: Record<string, string> = { ...state };
    delete nextState['item'];
    delete nextState['name'];
    nextState[next.type === 'item' ? 'item' : 'name'] = next.key;
    onSelect(panelFor(scope, index, next) ?? selection, { state: nextState });
  };

  /** Shows a field where an operation uses it: in the contract tree, opened down to it. */
  const reveal = (key: string) => {
    setMode(key.startsWith('df:') || key.startsWith('def:') ? 'definitions' : 'contracts');
    setQuery('');
    setExpanded((current) => new Set([...current, ...ancestors(index, key)]));
    pick({ type: 'item', key });
  };

  // The picked row comes into view in the tree.
  const pickedItem = picked?.type === 'item' ? picked.key : undefined;
  useEffect(() => {
    if (!pickedItem) return;
    const root = left.current;
    scrollInside(root, root?.querySelector(`[data-tree-key="${CSS.escape(pickedItem)}"]`) ?? null);
  }, [pickedItem, mode]);

  // A document named by the address is opened in the tree.
  useEffect(() => {
    if (documentId === undefined) return;
    setExpanded((current) => new Set([...current, `d:${documentId}`]));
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

  const exact = scope.fields.find((item) => item.key === fieldKey(query.trim()));

  return (
    <div className="fi-view">
      <div className="fi-bar">
        <div className="segmented" role="group" aria-label="Arrange by">
          {MODES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={mode === item.value}
              onClick={() => {
                setMode(item.value);
                if (item.value === 'definitions')
                  setExpanded((current) => new Set([...current, ...index.definitionRoots]));
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <form
          className="explorer-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const name = exact ?? names[0];
            if (name) pick({ type: 'name', key: name.key });
          }}
        >
          <input
            ref={search}
            className="search"
            type="search"
            value={query}
            placeholder="Where is a field used? Try movementId  /"
            aria-label="Find a field by name"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query.trim() && (
            <span className="explorer-count" aria-live="polite">
              {names.length === 0
                ? 'No field has that name'
                : `${names.length} field name${names.length === 1 ? '' : 's'} · Enter shows where`}
            </span>
          )}
        </form>
      </div>
      <div className="workspace explorer">
        <div className="explorer-left" ref={left}>
          {mode === 'names' ? (
            <NamesTable
              names={names}
              selected={picked?.type === 'name' ? picked.key : undefined}
              onPick={(key) => pick({ type: 'name', key })}
            />
          ) : (
            <TreeView
              index={index}
              roots={roots}
              expanded={query.trim() ? found.open : expanded}
              hits={found.hits}
              searching={query.trim() !== ''}
              selected={picked?.type === 'item' ? picked.key : undefined}
              onToggle={(key) => {
                if (query.trim()) return;
                setExpanded((current) => {
                  const next = new Set(current);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                });
              }}
              onSelect={(key) => pick({ type: 'item', key })}
              query={query}
            />
          )}
        </div>
        <div className="explorer-main">
          <Inspector
            index={index}
            namesakes={namesakes}
            picked={picked}
            onReveal={reveal}
            onName={(key) => pick({ type: 'name', key })}
          />
        </div>
        <ContractPanel
          selection={selection}
          selectionHref={selectionHref}
          empty="Pick a field or an operation; the contract it belongs to is described here."
        />
      </div>
    </div>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = fieldKey(query.trim());
  if (!needle) return <>{text}</>;
  // Match on the letters only, so wallet_id is found by "walletid" as well.
  const letters: number[] = [];
  let compact = '';
  [...text].forEach((char, position) => {
    if (/[\s_-]/.test(char)) return;
    letters.push(position);
    compact += char.toLowerCase();
  });
  const at = compact.indexOf(needle);
  if (at < 0) return <>{text}</>;
  const start = letters[at] ?? 0;
  const end = (letters[at + needle.length - 1] ?? start) + 1;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

/** The item a tree row stands for, for the journeys. */
function itemOf(node: Node): string | undefined {
  switch (node.kind) {
    case 'document':
      return `document:${node.document.id}`;
    case 'operation':
      return `operation:${node.operation.key}`;
    default:
      return undefined;
  }
}

function TreeView({
  index,
  roots,
  expanded,
  hits,
  searching,
  selected,
  onToggle,
  onSelect,
  query,
}: {
  index: TreeIndex;
  roots: readonly string[];
  expanded: ReadonlySet<string>;
  hits: ReadonlySet<string>;
  searching: boolean;
  selected: string | undefined;
  onToggle(key: string): void;
  onSelect(key: string): void;
  query: string;
}) {
  const [focused, setFocused] = useState<string>();
  const list = useRef<HTMLUListElement>(null);
  const rows = useMemo(() => {
    const visible: Item[] = [];
    const visit = (key: string) => {
      const item = index.items.get(key);
      if (!item) return;
      // While searching, only the branches with a match are shown.
      if (searching && !hits.has(key) && !expanded.has(key)) return;
      visible.push(item);
      if (expanded.has(key)) item.children.forEach(visit);
    };
    roots.forEach(visit);
    return visible;
  }, [index, roots, expanded, hits, searching]);
  const active = focused && rows.some((row) => row.key === focused) ? focused : rows[0]?.key;

  const move = (key: string | undefined) => {
    if (!key) return;
    setFocused(key);
    list.current
      ?.querySelector<HTMLElement>(`[data-tree-key="${CSS.escape(key)}"]`)
      ?.focus({ preventScroll: false });
  };

  return (
    <ul
      ref={list}
      className="tree"
      role="tree"
      aria-label="Payloads and their fields"
      onKeyDown={(event) => {
        const position = rows.findIndex((row) => row.key === active);
        const row = rows[position];
        if (!row) return;
        const open = expanded.has(row.key);
        switch (event.key) {
          case 'ArrowDown':
            move(rows[position + 1]?.key);
            break;
          case 'ArrowUp':
            move(rows[position - 1]?.key);
            break;
          case 'ArrowRight':
            if (row.children.length > 0 && !open) onToggle(row.key);
            else move(row.children[0]);
            break;
          case 'ArrowLeft':
            if (open) onToggle(row.key);
            else move(row.parent);
            break;
          case 'Home':
            move(rows[0]?.key);
            break;
          case 'End':
            move(rows.at(-1)?.key);
            break;
          case 'Enter':
          case ' ':
            onSelect(row.key);
            break;
          default:
            return;
        }
        event.preventDefault();
      }}
    >
      {rows.map((row) => {
        const open = expanded.has(row.key);
        const item = itemOf(row.node);
        return (
          <li
            key={row.key}
            data-tree-key={row.key}
            {...(item ? { 'data-item': item } : {})}
            role="treeitem"
            aria-level={row.level}
            aria-expanded={row.children.length > 0 ? open : undefined}
            aria-selected={row.key === selected}
            aria-current={row.key === selected ? 'true' : undefined}
            tabIndex={row.key === active ? 0 : -1}
            className={`tree-row kind-${row.node.kind}${hits.has(row.key) ? ' is-hit' : ''}`}
            style={{ paddingLeft: 8 + (row.level - 1) * 16 }}
            onFocus={() => setFocused(row.key)}
            onClick={() => {
              onSelect(row.key);
              if (row.children.length > 0 && (row.node.kind !== 'field' || !open))
                onToggle(row.key);
            }}
          >
            <span className="tree-twisty" aria-hidden="true">
              {row.children.length > 0 ? (open ? '▾' : '▸') : ''}
            </span>
            <RowContent node={row.node} query={query} />
          </li>
        );
      })}
    </ul>
  );
}

function RowContent({ node, query }: { node: Node; query: string }) {
  const scope = useContracts();
  switch (node.kind) {
    case 'document':
      return (
        <span className="tree-content">
          <FormatBadge document={node.document} />
          <strong data-item-label>{node.document.name}</strong>
        </span>
      );
    case 'operation':
      return (
        <span className="tree-content">
          <OperationBadge operation={node.operation} />
          <code className="tree-name" data-item-label>
            {node.operation.name}
          </code>
          {node.operation.uses.length === 0 && <span className="tree-flag">unused</span>}
        </span>
      );
    case 'payload':
      return (
        <span className="tree-content">
          <span className="tree-place">{node.place}</span>
          {node.payload && (
            <span className="tree-type">
              {node.payload.list && node.payload.role !== 'record' ? 'list of ' : ''}
              {node.payload.definition ?? node.payload.type}
            </span>
          )}
        </span>
      );
    case 'definition':
      return (
        <span className="tree-content">
          <code className="tree-name tree-definition">
            <Highlight text={node.definition.name} query={query} />
          </code>
          <span className="tree-type">
            {node.definition.usedBy.length === 0
              ? 'not used'
              : `${node.definition.usedBy.length} operation${node.definition.usedBy.length === 1 ? '' : 's'}`}
          </span>
        </span>
      );
    case 'field': {
      const name = scope.fields.find((item) => item.key === fieldKey(node.field.name));
      const elsewhere = name ? name.documents.length : 0;
      return (
        <span className="tree-content">
          <code className="tree-name">
            <Highlight text={node.field.name} query={query} />
          </code>
          {node.field.required && (
            <span className="tree-required" title="required">
              *
            </span>
          )}
          <span className={`tree-type${node.field.definition ? ' is-named' : ''}`}>
            {node.field.type}
          </span>
          {elsewhere > 1 && (
            <span className="tree-shared" title={`In ${elsewhere} contracts`}>
              {elsewhere} contracts
            </span>
          )}
        </span>
      );
    }
  }
}

function NamesTable({
  names,
  selected,
  onPick,
}: {
  names: FieldName[];
  selected: string | undefined;
  onPick(key: string): void;
}) {
  return (
    <table className="ct-table names-table">
      <caption className="visually-hidden">Every field name and where it occurs</caption>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Places</th>
          <th scope="col">Contracts</th>
          <th scope="col">Types</th>
        </tr>
      </thead>
      <tbody>
        {names.map((name) => (
          <tr key={name.key} aria-selected={name.key === selected}>
            <td>
              <button type="button" className="names-pick" onClick={() => onPick(name.key)}>
                {name.names.join(' · ')}
              </button>
            </td>
            <td>{name.uses.length}</td>
            <td>{name.documents.length}</td>
            <td>
              <span className={`names-types${distinctTypes(name).length > 1 ? ' is-mixed' : ''}`}>
                {name.types.join(' | ')}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Inspector({
  index,
  namesakes,
  picked,
  onReveal,
  onName,
}: {
  index: TreeIndex;
  namesakes: ReadonlyMap<string, Definition[]>;
  picked: Picked | undefined;
  onReveal(key: string): void;
  onName(key: string): void;
}) {
  const scope = useContracts();
  if (!picked) return <Overview onName={onName} />;
  if (picked.type === 'name') {
    return (
      <div className="inspector">
        <WhereUsed nameKey={picked.key} onReveal={onReveal} current={undefined} />
      </div>
    );
  }
  const item = index.items.get(picked.key);
  if (!item) return <Overview onName={onName} />;
  const node = item.node;
  const trail = ancestors(index, item.key)
    .map((key) => index.items.get(key)?.node)
    .filter((value): value is Node => value !== undefined);
  return (
    <div className="inspector">
      <Breadcrumb trail={[...trail, node]} />
      {node.kind === 'field' && (
        <>
          <FieldCard field={node.field} />
          {node.field.definition && (
            <DefinitionUse
              name={node.field.definition}
              documentId={node.documentId}
              namesakes={namesakes}
              onReveal={onReveal}
            />
          )}
          <WhereUsed
            nameKey={fieldKey(node.field.name)}
            onReveal={onReveal}
            current={item.key}
            field={node.field}
          />
        </>
      )}
      {node.kind === 'definition' && (
        <>
          <section className="inspector-card">
            <h2>
              <code>{node.definition.name}</code>
            </h2>
            <p className="muted">
              {node.definition.kind === 'record' ? 'Lines of a file' : 'A definition'} in{' '}
              {scope.document(node.definition.documentId)?.name}
              {node.definition.description ? ` · ${node.definition.description}` : ''}
            </p>
            <FieldTree fields={node.definition.fields} openDepth={1} />
          </section>
          <DefinitionUse
            name={node.definition.name}
            documentId={node.definition.documentId}
            namesakes={namesakes}
            onReveal={onReveal}
          />
        </>
      )}
      {(node.kind === 'operation' || node.kind === 'payload' || node.kind === 'document') && (
        <section className="inspector-card">
          <h2>
            {node.kind === 'document'
              ? node.document.name
              : node.kind === 'payload'
                ? node.place
                : node.operation.title}
          </h2>
          <p className="muted">
            Open it in the tree on the left, or search for a field name above to see every place it
            occurs.
          </p>
          {node.kind === 'payload' && <FieldTree fields={node.fields} openDepth={1} />}
        </section>
      )}
    </div>
  );
}

function Breadcrumb({ trail }: { trail: Node[] }) {
  const parts = trail.map((node) => {
    switch (node.kind) {
      case 'document':
        return node.document.name;
      case 'operation':
        return node.operation.name;
      case 'payload':
        return node.place;
      case 'definition':
        return node.definition.name;
      case 'field':
        return node.field.name;
    }
  });
  return (
    <p className="breadcrumb" aria-label="Where it is">
      {parts.map((part, position) => (
        <span key={position}>
          {position > 0 && <span aria-hidden="true"> {'›'} </span>}
          {position === parts.length - 1 ? <strong>{part}</strong> : part}
        </span>
      ))}
    </p>
  );
}

function FieldCard({ field }: { field: Field }) {
  return (
    <section className="inspector-card field-card">
      <h2>
        <code>{field.name}</code>
      </h2>
      <p className="field-card-head">
        <FieldHead field={{ ...field, name: '' }} />
      </p>
      {field.description && <p>{field.description}</p>}
      {field.values && (
        <p className="ft-values">
          <span className="muted">Allowed values</span>
          {field.values.map((value) => (
            <code key={value}>{value}</code>
          ))}
        </p>
      )}
      {field.children.length > 0 && !field.circular && (
        <details open>
          <summary>Fields inside</summary>
          <FieldTree fields={field.children} openDepth={0} />
        </details>
      )}
    </section>
  );
}

/** Where a definition is used, and other documents that define something of the same name. */
function DefinitionUse({
  name,
  documentId,
  namesakes,
  onReveal,
}: {
  name: string;
  documentId: string;
  namesakes: ReadonlyMap<string, Definition[]>;
  onReveal(key: string): void;
}) {
  const scope = useContracts();
  const definition = scope.definitions.get(`${documentId}#${name}`);
  const others = (namesakes.get(fieldKey(name)) ?? []).filter((item) => item !== definition);
  if (!definition && others.length === 0) return null;
  const all = [...(definition ? [definition] : []), ...others];
  const rows = [
    ...new Set(all.flatMap((item) => item.fields.map((field) => fieldKey(field.name)))),
  ];
  return (
    <section className="inspector-card">
      <h3>
        The definition <code>{name}</code>
      </h3>
      {definition && (
        <p>
          {scope.document(documentId)?.name} uses it in{' '}
          {definition.usedBy.length === 0
            ? 'no operation.'
            : definition.usedBy.map((key, position) => {
                const operation = scope.operations.get(key);
                return (
                  <span key={key}>
                    {position > 0 && ', '}
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => onReveal(`o:${key}`)}
                    >
                      {operation?.name ?? key}
                    </button>
                  </span>
                );
              })}
        </p>
      )}
      {others.length > 0 && (
        <>
          <p>
            {others.length === 1
              ? 'Another contract defines'
              : `${others.length} other contracts define`}{' '}
            <code>{name}</code> as well. Side by side:
          </p>
          <div className="compare-scroll">
            <table className="ct-table compare">
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  {all.map((item) => (
                    <th key={item.key} scope="col">
                      {scope.document(item.documentId)?.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const cells = all.map((item) =>
                    item.fields.find((field) => fieldKey(field.name) === row),
                  );
                  const types = new Set(
                    cells.map((cell) => (cell ? `${cell.type}${cell.required ? '*' : ''}` : '')),
                  );
                  return (
                    <tr key={row} className={types.size > 1 ? 'is-different' : undefined}>
                      <th scope="row">
                        <code>{cells.find(Boolean)?.name ?? row}</code>
                      </th>
                      {cells.map((cell, position) => (
                        <td key={position}>
                          {cell ? (
                            <>
                              <code>{cell.type}</code>
                              {cell.required && <span className="ft-required"> required</span>}
                              {cell.constraints.filter((limit) => !limit.startsWith('field '))
                                .length > 0 && (
                                <span className="ft-limit">
                                  {' '}
                                  {cell.constraints
                                    .filter((limit) => !limit.startsWith('field '))
                                    .join(', ')}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="muted">missing</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** Every place a field name occurs, across contracts, with how its type and need differ. */
function WhereUsed({
  nameKey,
  current,
  field,
  onReveal,
}: {
  nameKey: string;
  current: string | undefined;
  field?: Field;
  onReveal(key: string): void;
}) {
  const scope = useContracts();
  const entry = scope.fields.find((item) => item.key === nameKey);
  if (!entry) return null;
  const types = new Map<string, number>();
  for (const use of entry.uses) types.set(use.field.type, (types.get(use.field.type) ?? 0) + 1);
  const differing = distinctTypes(entry).length;
  const reference = field ?? entry.uses[0]?.field;
  return (
    <section className="inspector-card where-used" aria-labelledby="where-used">
      <h2 id="where-used">
        Where <code>{entry.names.join(' / ')}</code> is used
      </h2>
      <p className="where-summary">
        <span>
          {entry.uses.length} place{entry.uses.length === 1 ? '' : 's'} in {entry.documents.length}{' '}
          contract{entry.documents.length === 1 ? '' : 's'}
        </span>
        {entry.names.length > 1 && <span className="chip">spelled {entry.names.length} ways</span>}
        {[...types].map(([type, count]) => (
          <span key={type} className={`chip${differing > 1 ? ' warn' : ''}`}>
            {type} {'×'}
            {count}
          </span>
        ))}
      </p>
      {differing > 1 && (
        <p className="where-note">
          The same name carries {differing} different types. Rows whose type differs from the one
          picked are marked.
        </p>
      )}
      <UseGroups uses={entry.uses} current={current} reference={reference} onReveal={onReveal} />
      <Mentions nameKey={nameKey} current={current} onReveal={onReveal} />
    </section>
  );
}

/** Words of a field name, such as "movement id" for movementId or movement_id. */
function words(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .trim();
}

/**
 * Fields with another name whose description speaks of this one, such as merchant_reference,
 * "the wallet's movement ID".
 */
function Mentions({
  nameKey,
  current,
  onReveal,
}: {
  nameKey: string;
  current: string | undefined;
  onReveal(key: string): void;
}) {
  const scope = useContracts();
  const entry = scope.fields.find((item) => item.key === nameKey);
  const phrase = entry ? words(entry.names[0] ?? '') : '';
  if (!entry || !phrase.includes(' ')) return null;
  const uses = scope.fields
    .filter((item) => item.key !== nameKey)
    .flatMap((item) => item.uses)
    .filter((use) => use.field.description?.toLowerCase().includes(phrase));
  if (uses.length === 0) return null;
  return (
    <div className="mentions">
      <h3>Described as {phrase}, under another name</h3>
      <UseGroups
        uses={uses}
        current={current}
        reference={undefined}
        onReveal={onReveal}
        described
      />
    </div>
  );
}

function UseGroups({
  uses,
  current,
  reference,
  onReveal,
  described = false,
}: {
  uses: FieldUse[];
  current: string | undefined;
  reference: Field | undefined;
  onReveal(key: string): void;
  described?: boolean;
}) {
  const scope = useContracts();
  const byDocument = new Map<string, FieldUse[]>();
  for (const use of uses)
    byDocument.set(use.documentId, [...(byDocument.get(use.documentId) ?? []), use]);
  return (
    <>
      {[...byDocument].map(([documentId, list]) => {
        const document = scope.document(documentId);
        return (
          <div key={documentId} className="where-group">
            <h3>
              {document && <FormatBadge document={document} />} {document?.name ?? documentId}
            </h3>
            <ul>
              {list.map((use) => {
                const key = fieldItemKey(use.operationKey, use.place, use.path);
                const operation = scope.operations.get(use.operationKey);
                const differs =
                  reference !== undefined &&
                  comparable(use.field.type) !== comparable(reference.type);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={`where-row${differs ? ' is-different' : ''}`}
                      aria-current={key === current ? 'true' : undefined}
                      onClick={() => onReveal(key)}
                    >
                      {operation && <OperationBadge operation={operation} />}
                      <span className="where-text">
                        <span>
                          <code>{operation?.name}</code>{' '}
                          <span className="muted">· {use.place}</span>
                        </span>
                        <span className="where-path">
                          {use.path.map((part, position) => (
                            <span key={position}>
                              {position > 0 && <span className="muted"> {'›'} </span>}
                              {position === use.path.length - 1 ? <strong>{part}</strong> : part}
                            </span>
                          ))}
                        </span>
                        {described && use.field.description && (
                          <span className="where-description">
                            {'“'}
                            {use.field.description}
                            {'”'}
                          </span>
                        )}
                      </span>
                      <span className="where-type">
                        <code>{use.field.type}</code>
                        <small>{use.field.required ? 'required' : 'optional'}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

function Overview({ onName }: { onName(key: string): void }) {
  const scope = useContracts();
  const shared = scope.fields.filter((item) => item.documents.length > 2).slice(0, 12);
  const mixed = scope.fields.filter((item) => distinctTypes(item).length > 1);
  const list = (items: FieldName[], note: (item: FieldName) => ReactNode) => (
    <ul className="overview-list">
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" className="link-button" onClick={() => onName(item.key)}>
            {item.names.join(' / ')}
          </button>{' '}
          <span className="muted">{note(item)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="inspector">
      <section className="inspector-card">
        <h2>Every payload, field by field</h2>
        <p>
          The tree on the left holds every request, response, message and file line of the{' '}
          {scope.documents.length} contracts, down to the last field. Search a field name to see
          every contract that carries it, whatever the spelling: <code>walletId</code> and{' '}
          <code>wallet_id</code> are one field here.
        </p>
      </section>
      <section className="inspector-card">
        <h3>Fields that travel through many contracts</h3>
        {shared.length === 0 ? (
          <p className="muted">No field name occurs in more than two contracts.</p>
        ) : (
          list(shared, (item) => `${item.uses.length} places in ${item.documents.length} contracts`)
        )}
      </section>
      <section className="inspector-card">
        <h3>Same name, different types</h3>
        {mixed.length === 0 ? (
          <p className="muted">Every field name has one type.</p>
        ) : (
          list(mixed, (item) => item.types.join(' | '))
        )}
      </section>
    </div>
  );
}
