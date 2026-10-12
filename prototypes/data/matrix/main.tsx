import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { domains, model, slotOf } from '../../shared/data.ts';
import {
  DataDetails,
  dataSelectionFor,
  FieldMark,
  ModeChip,
  TableIcon,
  type DataSelection,
} from '../../shared/DataDetails.tsx';
import { DataSearch } from '../../shared/DataSearch.tsx';
import {
  access,
  componentName,
  entity,
  entityReach,
  flowAccess,
  modeText,
  reads,
  stores,
  writes,
  type EntityFacts,
  type Mode,
  type StoreFacts,
} from '../../shared/entities.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/data.css';
import './matrix.css';

type Tab = 'access' | 'fields';
type Columns = 'components' | 'flows';

interface Column {
  id: string;
  name: string;
  /** The domain color slot, or a neutral one for flows. */
  slot: number;
  kind?: string;
  group: string;
}

interface Cell {
  mode?: Mode;
  /** Interaction or component names behind a direct cell. */
  detail: string[];
  /** For a cell reached through others: whom through. */
  through?: string[];
  via?: string;
}

const flowList = [...model.flows.values()];

function App() {
  const [tab, setTab] = useState<Tab>('access');
  const [columns, setColumns] = useState<Columns>('components');
  const [reach, setReach] = useState(false);
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [selection, setSelection] = useState<DataSelection>();
  const [flash, setFlash] = useState<{ entityId: string; field?: string }>();
  const select = (next: DataSelection) => {
    setFlash(undefined);
    setSelection(next.type === 'component' ? dataSelectionFor(next.id) : next);
  };
  const pickEntity = (entityId: string, field?: string) => {
    setSelection({ type: 'entity', id: entityId });
    setFlash(field ? { entityId, field } : { entityId });
    // A table or field that does not differ has no row while only differences are shown.
    setOnlyDifferences(false);
    if (field) setTab('fields');
  };

  // Brings the picked row into view once it is drawn, and ends the flash with its animation.
  useEffect(() => {
    if (!flash) return;
    const selector = flash.field
      ? `[data-row="${flash.entityId}.${flash.field}"]`
      : `[data-row="${flash.entityId}"]`;
    document.querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = window.setTimeout(() => setFlash(undefined), 1600);
    return () => window.clearTimeout(timer);
  }, [flash]);

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="segmented" role="group" aria-label="Grid">
          <button type="button" aria-pressed={tab === 'access'} onClick={() => setTab('access')}>
            Who reads and writes
          </button>
          <button type="button" aria-pressed={tab === 'fields'} onClick={() => setTab('fields')}>
            Fields in each snapshot
          </button>
        </span>
        {tab === 'access' ? (
          <>
            <span className="topbar-group">
              Columns
              <span className="segmented" role="group" aria-label="Columns">
                <button
                  type="button"
                  aria-pressed={columns === 'components'}
                  onClick={() => setColumns('components')}
                >
                  Components
                </button>
                <button
                  type="button"
                  aria-pressed={columns === 'flows'}
                  onClick={() => setColumns('flows')}
                >
                  Flows
                </button>
              </span>
            </span>
            {columns === 'components' && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={reach}
                  onChange={(event) => setReach(event.target.checked)}
                />
                Also who may reach it through them
              </label>
            )}
          </>
        ) : (
          <label className="toggle">
            <input
              type="checkbox"
              checked={onlyDifferences}
              onChange={(event) => setOnlyDifferences(event.target.checked)}
            />
            Only what differs
          </label>
        )}
        <DataSearch onPick={(found) => pickEntity(found.entityId, found.field)} />
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="grid-scroll">
            {tab === 'access' ? (
              <AccessGrid
                columns={columns}
                reach={reach}
                selection={selection}
                flash={flash?.field ? undefined : flash?.entityId}
                onSelect={select}
              />
            ) : (
              <FieldGrid
                onlyDifferences={onlyDifferences}
                selection={selection}
                flash={flash}
                onSelect={select}
              />
            )}
          </div>
        </div>
        <DataDetails selection={selection} onSelect={select} />
      </div>
    </div>
  );
}

function componentColumns(reach: boolean): Column[] {
  const used = new Set(access.map((item) => item.componentId));
  if (reach) {
    for (const entityId of stores.flatMap((store) => store.entities)) {
      for (const item of entityReach(entityId)) used.add(item.componentId);
    }
  }
  const groups = [
    ...domains.map((domain) => ({ id: domain.id, name: domain.name })),
    { id: '', name: 'Not in a domain' },
  ];
  return groups.flatMap((group) =>
    [...model.components.values()]
      .filter((component) => used.has(component.id) && (component.domainId ?? '') === group.id)
      .map((component) => ({
        id: component.id,
        name: component.name,
        slot: slotOf(component.id),
        kind: component.kind,
        group: group.name,
      })),
  );
}

function flowColumns(): Column[] {
  return flowList.map((flow) => ({ id: flow.id, name: flow.name, slot: 0, group: 'Flows' }));
}

function cellFor(columns: Columns, reach: boolean, entityId: string, columnId: string): Cell {
  if (columns === 'flows') {
    const cell = flowAccess.find((item) => item.flowId === columnId && item.entityId === entityId);
    if (!cell) return { detail: [] };
    return {
      mode: cell.mode,
      detail: cell.components.map(componentName),
      ...(cell.via ? { via: cell.via } : {}),
    };
  }
  const direct = access.find((item) => item.componentId === columnId && item.entityId === entityId);
  if (direct) {
    return { mode: direct.mode, detail: direct.interactions.map((item) => item.name) };
  }
  if (reach) {
    const reached = entityReach(entityId).find((item) => item.componentId === columnId);
    if (reached) return { detail: [], through: reached.through.map(componentName) };
  }
  return { detail: [] };
}

/** A warning a row earns: nobody writes it, nobody reads it, or several write it. */
function rowCheck(facts: EntityFacts): { text: string; tone: 'warn' | 'note' } | undefined {
  const writers = facts.access.filter((item) => writes(item.mode));
  const readers = facts.access.filter((item) => reads(item.mode));
  if (writers.length === 0) return { text: 'Nobody writes it', tone: 'warn' };
  if (readers.length === 0) return { text: 'Nobody reads it', tone: 'warn' };
  if (writers.length > 1) return { text: `${writers.length} writers`, tone: 'note' };
  return undefined;
}

function AccessGrid({
  columns,
  reach,
  selection,
  flash,
  onSelect,
}: {
  columns: Columns;
  reach: boolean;
  selection: DataSelection | undefined;
  flash: string | undefined;
  onSelect(selection: DataSelection): void;
}) {
  const shown = useMemo(
    () => (columns === 'flows' ? flowColumns() : componentColumns(reach)),
    [columns, reach],
  );
  const groups = useMemo(() => {
    const list: { name: string; slot: number; span: number }[] = [];
    for (const column of shown) {
      const last = list.at(-1);
      if (last && last.name === column.group) last.span += 1;
      else list.push({ name: column.group, slot: column.slot, span: 1 });
    }
    return list;
  }, [shown]);
  const [hover, setHover] = useState<{ row?: string; column?: string }>({});
  const selectedRow = selection?.type === 'entity' ? selection.id : undefined;
  const selectedColumn = selection?.type === 'component' ? selection.id : undefined;
  const total = (columnId: string) =>
    stores
      .flatMap((store) => store.entities)
      .filter((entityId) => cellFor(columns, false, entityId, columnId).mode !== undefined).length;

  return (
    <table className="matrix" aria-label="Who reads and writes each table">
      <thead>
        <tr className="matrix-groups">
          <th className="corner" rowSpan={2} scope="col">
            <span className="corner-rows">Tables ↓</span>
            <span className="corner-columns">
              {columns === 'flows' ? 'Flows →' : 'Components →'}
            </span>
          </th>
          {groups.map((group) => (
            <th
              key={group.name}
              colSpan={group.span}
              className={`group s${group.slot}`}
              scope="colgroup"
            >
              {group.name}
            </th>
          ))}
          <th className="check-head" rowSpan={2} scope="col">
            Check
          </th>
        </tr>
        <tr className="matrix-columns">
          {shown.map((column) => (
            <th
              key={column.id}
              scope="col"
              className={`column s${column.slot}${hover.column === column.id || selectedColumn === column.id ? ' is-hot' : ''}`}
            >
              <button
                type="button"
                onClick={() =>
                  columns === 'components'
                    ? onSelect({ type: 'component', id: column.id })
                    : undefined
                }
                disabled={columns === 'flows'}
                title={
                  columns === 'flows'
                    ? model.flows.get(column.id)?.description
                    : model.components.get(column.id)?.purpose
                }
              >
                {column.kind && <KindIcon kind={column.kind} size={16} />}
                <span>{column.name}</span>
              </button>
            </th>
          ))}
        </tr>
      </thead>
      {stores.map((store) => (
        <StoreRows
          key={store.id}
          store={store}
          shown={shown}
          columns={columns}
          reach={reach}
          hover={hover}
          selectedRow={selectedRow}
          selectedColumn={selectedColumn}
          flash={flash}
          onHover={setHover}
          onSelect={onSelect}
        />
      ))}
      <tfoot>
        <tr>
          <th scope="row" className="row-head foot">
            Tables it touches
          </th>
          {shown.map((column) => (
            <td key={column.id} className="foot">
              {total(column.id) || ''}
            </td>
          ))}
          <td className="foot" />
        </tr>
      </tfoot>
    </table>
  );
}

function StoreRows({
  store,
  shown,
  columns,
  reach,
  hover,
  selectedRow,
  selectedColumn,
  flash,
  onHover,
  onSelect,
}: {
  store: StoreFacts;
  shown: Column[];
  columns: Columns;
  reach: boolean;
  hover: { row?: string; column?: string };
  selectedRow: string | undefined;
  selectedColumn: string | undefined;
  flash: string | undefined;
  onHover(hover: { row?: string; column?: string }): void;
  onSelect(selection: DataSelection): void;
}) {
  return (
    <tbody>
      <tr className="store-row">
        <th scope="rowgroup" colSpan={shown.length + 2} className={`s${slotOf(store.componentId)}`}>
          <button type="button" onClick={() => onSelect({ type: 'store', id: store.id })}>
            <KindIcon kind="data-store" size={16} /> {store.name}
          </button>
          <span className="muted"> · {store.engine}</span>
        </th>
      </tr>
      {store.entities.map((entityId) => {
        const facts = entity(entityId);
        if (!facts) return null;
        const check = rowCheck(facts);
        const hot = hover.row === entityId || selectedRow === entityId;
        return (
          <tr
            key={entityId}
            data-row={entityId}
            className={`${hot ? 'is-hot' : ''}${flash === entityId ? ' is-flash' : ''}`}
          >
            <th scope="row" className="row-head">
              <button type="button" onClick={() => onSelect({ type: 'entity', id: entityId })}>
                <TableIcon size={15} />
                <code>
                  {facts.namespace && <span className="muted">{facts.namespace}.</span>}
                  {facts.name}
                </code>
              </button>
              <span className="row-sub">{facts.fields.length} fields</span>
            </th>
            {shown.map((column) => {
              const cell = cellFor(columns, reach, entityId, column.id);
              const crossed = hover.column === column.id || selectedColumn === column.id;
              const label = cell.mode
                ? `${columns === 'flows' ? column.name : componentName(column.id)} ${modeText(cell.mode)} ${facts.name}`
                : cell.through
                  ? `${componentName(column.id)} may reach ${facts.name} through ${cell.through.join(', ')} (derived from its calls)`
                  : `${columns === 'flows' ? column.name : componentName(column.id)} does not touch ${facts.name}`;
              return (
                <td
                  key={column.id}
                  className={`cell${crossed ? ' is-hot' : ''}${cell.mode ? ` has-${cell.mode}` : ''}${cell.through ? ' is-reach' : ''}`}
                  onMouseEnter={() => onHover({ row: entityId, column: column.id })}
                  onMouseLeave={() => onHover({})}
                >
                  {(cell.mode || cell.through) && (
                    <button
                      type="button"
                      aria-label={label}
                      title={[label, ...cell.detail, cell.via ? `In its subflow ${cell.via}` : '']
                        .filter(Boolean)
                        .join('\n')}
                      onClick={() => onSelect({ type: 'entity', id: entityId })}
                    >
                      {cell.mode ? (
                        <>
                          <ModeChip mode={cell.mode} />
                          {cell.via && <span className="cell-via">sub</span>}
                        </>
                      ) : (
                        <span className="cell-reach">via {cell.through?.join(', ')}</span>
                      )}
                    </button>
                  )}
                </td>
              );
            })}
            <td className="check">
              {check && (
                <span className={`chip ${check.tone === 'warn' ? 'warn' : ''}`}>{check.text}</span>
              )}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}

/** Every field, key and index of every table against the snapshots of its store. */
function FieldGrid({
  onlyDifferences,
  selection,
  flash,
  onSelect,
}: {
  onlyDifferences: boolean;
  selection: DataSelection | undefined;
  flash: { entityId: string; field?: string } | undefined;
  onSelect(selection: DataSelection): void;
}) {
  return (
    <div className="field-grids">
      {stores.map((store) => (
        <table
          key={store.id}
          className="matrix fields"
          aria-label={`Fields of the ${store.name} in each snapshot`}
        >
          <thead>
            <tr className="store-row">
              <th
                colSpan={2 + store.snapshots.length}
                className={`s${slotOf(store.componentId)}`}
                scope="colgroup"
              >
                <button type="button" onClick={() => onSelect({ type: 'store', id: store.id })}>
                  <KindIcon kind="data-store" size={16} /> {store.name}
                </button>
                <span className="muted"> · {store.engine}</span>
              </th>
            </tr>
            <tr className="matrix-columns">
              <th scope="col" className="corner">
                Field
              </th>
              <th scope="col" className="column is-plain">
                <span>Key</span>
              </th>
              {store.snapshots.map((snapshot) => (
                <th
                  key={snapshot.id}
                  scope="col"
                  className="column snapshot"
                  title={snapshot.description}
                >
                  <span>
                    <strong>{snapshot.label}</strong>
                    <span className="row-sub">{snapshot.note}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          {store.entities.map((entityId) => (
            <EntityFieldRows
              key={entityId}
              entityId={entityId}
              onlyDifferences={onlyDifferences}
              selected={selection?.type === 'entity' && selection.id === entityId}
              flash={flash?.entityId === entityId ? (flash.field ?? '') : undefined}
              onSelect={onSelect}
            />
          ))}
        </table>
      ))}
    </div>
  );
}

function EntityFieldRows({
  entityId,
  onlyDifferences,
  selected,
  flash,
  onSelect,
}: {
  entityId: string;
  onlyDifferences: boolean;
  selected: boolean;
  flash: string | undefined;
  onSelect(selection: DataSelection): void;
}) {
  const facts = entity(entityId);
  if (!facts) return null;
  const snapshots = facts.snapshots;
  const reference = facts.describedIn[0];
  const fields = facts.fields.filter((field) => !onlyDifferences || field.differences.length > 0);
  const extras = [
    ...facts.keys
      .filter((key) => key.kind === 'foreign' || key.kind === 'unique')
      .map((key) => ({
        id: `key:${key.kind}:${key.fields.join(',')}`,
        label:
          key.kind === 'foreign'
            ? `foreign key ${key.fields.join(', ')}`
            : `unique ${key.fields.join(', ')}`,
        in: key.in,
      })),
    ...facts.indexes.map((index) => ({
      id: `index:${index.name}:${index.fields.join(',')}:${index.unique}`,
      label: `${index.unique ? 'unique index' : 'index'} ${index.name} (${index.fields.join(', ')})`,
      in: index.in,
    })),
  ].filter((item) => !onlyDifferences || item.in.length < facts.describedIn.length);
  const differs = facts.differences.some((item) => item.items.length > 0);
  if (
    onlyDifferences &&
    fields.length === 0 &&
    extras.length === 0 &&
    facts.describedIn.length === snapshots.length
  ) {
    return null;
  }
  return (
    <tbody className={selected ? 'is-selected' : undefined}>
      <tr className="entity-row" data-row={entityId}>
        <th colSpan={2} scope="rowgroup">
          <button type="button" onClick={() => onSelect({ type: 'entity', id: entityId })}>
            <TableIcon size={15} />
            <code>
              {facts.namespace && <span className="muted">{facts.namespace}.</span>}
              {facts.name}
            </code>
          </button>
          {differs && <span className="chip warn">differs</span>}
        </th>
        {snapshots.map((snapshot) => (
          <td
            key={snapshot.id}
            className={`presence${facts.describedIn.includes(snapshot.id) ? '' : ' is-absent'}`}
          >
            {facts.describedIn.includes(snapshot.id) ? '' : 'Not in this snapshot'}
          </td>
        ))}
      </tr>
      {fields.map((field) => (
        <tr
          key={field.name}
          data-row={`${entityId}.${field.name}`}
          className={flash === field.name ? 'is-flash' : undefined}
        >
          <th scope="row" className="row-head field">
            <code>{field.name}</code>
            {field.description && <span className="row-sub">{field.description}</span>}
          </th>
          <td className="key-cell">
            <FieldMark primary={field.primary} pointsTo={field.pointsTo !== undefined} />
            {field.pointsTo && (
              <span className="row-sub">→ {entity(field.pointsTo.entityId)?.name}</span>
            )}
          </td>
          {snapshots.map((snapshot) => {
            if (!facts.describedIn.includes(snapshot.id))
              return <td key={snapshot.id} className="presence is-absent" />;
            if (!facts.fieldsListedIn.includes(snapshot.id))
              return (
                <td key={snapshot.id} className="presence is-absent">
                  fields not listed
                </td>
              );
            const here = field.in[snapshot.id];
            const changed =
              here &&
              reference &&
              snapshot.id !== reference &&
              field.differences.some((item) => item.snapshotId === snapshot.id);
            return (
              <td
                key={snapshot.id}
                className={`presence${here ? '' : ' is-missing'}${changed ? ' is-changed' : ''}`}
              >
                {here ? (
                  <>
                    <code>{here.type}</code>
                    <span className="muted">{(here.nullable ?? true) ? ' null' : ' not null'}</span>
                    {here.default && <span className="muted"> = {here.default}</span>}
                  </>
                ) : (
                  'missing'
                )}
              </td>
            );
          })}
        </tr>
      ))}
      {extras.map((item) => (
        <tr key={item.id} className="extra-row">
          <th scope="row" className="row-head field" colSpan={2}>
            <span className="muted">{item.label}</span>
          </th>
          {snapshots.map((snapshot) => {
            if (!facts.describedIn.includes(snapshot.id))
              return <td key={snapshot.id} className="presence is-absent" />;
            const here = item.in.includes(snapshot.id);
            return (
              <td
                key={snapshot.id}
                className={`presence${here ? '' : ' is-missing'}${here && item.in.length < facts.describedIn.length ? ' is-changed' : ''}`}
              >
                {here ? (item.in.length < facts.describedIn.length ? 'only here' : '✓') : 'missing'}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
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
