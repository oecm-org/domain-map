import {
  readsData,
  writesData,
  type AccessFacts,
  type AccessMode,
  type EntityFacts,
  type FlowAccessFacts,
  type StoreFacts,
} from '@domain-map/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KindIcon } from '../../diagram/kinds.tsx';
import { DataDetails, FieldMark, ModeChip, TableIcon } from '../DataDetails.tsx';
import { DataSearch } from '../DataSearch.tsx';
import type { DataRendererProps, DataSelection } from '../renderer.ts';
import {
  dataSelectionFor,
  modeText,
  storeOfSelection,
  useDataScope,
  type DataScope,
} from '../scope.ts';
import './matrix.css';

/**
 * Beyond this many cells, the matrix shows the tables of one store at a time, with the
 * components or flows that touch them, instead of every table against every column.
 */
export const CELL_LIMIT = 30_000;

type ColumnsBy = 'components' | 'flows';

interface Column {
  id: string;
  name: string;
  /** The domain color slot, or 0 for flows. */
  slot: number;
  kind?: string;
  group: string;
}

interface Cell {
  mode?: AccessMode;
  /** Interaction or component names behind a direct cell. */
  detail: string[];
  /** For a cell reached through others: whom through. */
  through?: string[];
  via?: string;
}

/** The cells of the matrix, looked up by column and table. */
interface Cells {
  access: Map<string, AccessFacts>;
  flows(): Map<string, FlowAccessFacts>;
  reach: Map<string, Map<string, string[]>>;
}

const cellKey = (columnId: string, entityId: string) => `${columnId}|${entityId}`;

export default function Matrix({
  selection,
  selectionHref,
  onSelect,
  state,
  onStateChange,
}: DataRendererProps) {
  const scope = useDataScope();
  const grid = state['grid'] === 'fields' ? 'fields' : 'access';
  const columnsBy: ColumnsBy = state['columns'] === 'flows' ? 'flows' : 'components';
  const reach = state['reach'] === 'on';
  const onlyDifferences = state['differences'] === 'only';
  const change = (next: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...state, ...next }))
      if (value !== undefined) merged[key] = value;
    onStateChange(merged, { replace: true });
  };
  const [flash, setFlash] = useState<{ entityId: string; field?: string }>();
  const stage = useRef<HTMLDivElement>(null);

  const select = (next: DataSelection) => {
    setFlash(undefined);
    onSelect(next.type === 'component' ? dataSelectionFor(scope, next.id) : next);
  };
  const pickEntity = (entityId: string, field?: string) => {
    setFlash(field ? { entityId, field } : { entityId });
    // A table or field that does not differ has no row while only differences are shown.
    const next: Record<string, string> = { ...state };
    delete next['differences'];
    if (field) next['grid'] = 'fields';
    onSelect({ type: 'entity', id: entityId }, { state: next });
  };

  // Brings the picked or selected row into view once it is drawn.
  const selectedEntity = selection?.type === 'entity' ? selection.id : undefined;
  useEffect(() => {
    const target = flash ?? (selectedEntity ? { entityId: selectedEntity } : undefined);
    if (!target) return undefined;
    const selector = target.field
      ? `[data-row="${CSS.escape(`${target.entityId}.${target.field}`)}"]`
      : `[data-row="${CSS.escape(target.entityId)}"]`;
    stage.current?.querySelector(selector)?.scrollIntoView({ block: 'nearest' });
    if (!flash) return undefined;
    const timer = window.setTimeout(() => setFlash(undefined), 1600);
    return () => window.clearTimeout(timer);
  }, [flash, selectedEntity, grid]);

  const cells = useMemo(() => cellsOf(scope), [scope]);
  const shown = shownStores(scope, selection, columnsBy, reach);

  return (
    <div className="mx-view">
      <div className="data-toolbar">
        <span className="segmented" role="group" aria-label="Grid">
          <button
            type="button"
            aria-pressed={grid === 'access'}
            onClick={() => change({ grid: undefined })}
          >
            Who reads and writes
          </button>
          <button
            type="button"
            aria-pressed={grid === 'fields'}
            onClick={() => change({ grid: 'fields' })}
          >
            Fields in each snapshot
          </button>
        </span>
        {grid === 'access' ? (
          <>
            <span className="data-toolbar-group">
              Columns
              <span className="segmented" role="group" aria-label="Columns">
                <button
                  type="button"
                  aria-pressed={columnsBy === 'components'}
                  onClick={() => change({ columns: undefined })}
                >
                  Components
                </button>
                <button
                  type="button"
                  aria-pressed={columnsBy === 'flows'}
                  onClick={() => change({ columns: 'flows', reach: undefined })}
                >
                  Flows
                </button>
              </span>
            </span>
            {columnsBy === 'components' && (
              <label className="data-toggle">
                <input
                  type="checkbox"
                  checked={reach}
                  onChange={(event) => change({ reach: event.target.checked ? 'on' : undefined })}
                />
                Also who may reach it through them
              </label>
            )}
          </>
        ) : (
          <label className="data-toggle">
            <input
              type="checkbox"
              checked={onlyDifferences}
              onChange={(event) =>
                change({ differences: event.target.checked ? 'only' : undefined })
              }
            />
            Only what differs
          </label>
        )}
        <DataSearch onPick={(found) => pickEntity(found.entityId, found.field)} />
      </div>
      <div className="data-workspace">
        <div className="data-stage">
          <div className="mx-scroll" ref={stage}>
            {shown.stores.length === 0 ? (
              <StoreChooser scope={scope} selectionHref={selectionHref} />
            ) : grid === 'access' ? (
              <>
                {shown.partial && <PartialNote count={scope.stores.length} />}
                <AccessGrid
                  scope={scope}
                  cells={cells}
                  stores={shown.stores}
                  columnsBy={columnsBy}
                  reach={reach}
                  selection={selection}
                  flash={flash?.field ? undefined : flash?.entityId}
                  onSelect={select}
                />
              </>
            ) : (
              <>
                {shown.partial && <PartialNote count={scope.stores.length} />}
                <FieldGrid
                  scope={scope}
                  stores={shown.stores}
                  onlyDifferences={onlyDifferences}
                  selection={selection}
                  flash={flash}
                  onSelect={select}
                />
              </>
            )}
          </div>
        </div>
        <DataDetails selection={selection} selectionHref={selectionHref} />
      </div>
    </div>
  );
}

function cellsOf(scope: DataScope): Cells {
  // The flows of every interaction are worked out only when flows are shown.
  let flows: Map<string, FlowAccessFacts> | undefined;
  return {
    access: new Map(
      scope.access.map((item) => [cellKey(item.componentId, item.entityId), item] as const),
    ),
    flows: () =>
      (flows ??= new Map(
        scope.flowAccess.map((item) => [cellKey(item.flowId, item.entityId), item] as const),
      )),
    reach: new Map(),
  };
}

function reachOf(scope: DataScope, cells: Cells, entityId: string): Map<string, string[]> {
  let known = cells.reach.get(entityId);
  if (!known) {
    known = new Map(scope.entityReach(entityId).map((item) => [item.componentId, item.through]));
    cells.reach.set(entityId, known);
  }
  return known;
}

/**
 * The stores the matrix shows: all of them when the matrix stays small, otherwise the store of
 * the selection, or the stores of the tables a selected component touches, or none.
 */
function shownStores(
  scope: DataScope,
  selection: DataSelection | undefined,
  columnsBy: ColumnsBy,
  reach: boolean,
): { stores: readonly StoreFacts[]; partial: boolean } {
  const columnCount =
    columnsBy === 'flows'
      ? scope.model.flows.size
      : scope.users.length + (reach ? scope.model.components.size - scope.users.length : 0);
  if (scope.entities.length * columnCount <= CELL_LIMIT)
    return { stores: scope.stores, partial: false };
  const storeId = storeOfSelection(scope, selection);
  if (storeId) {
    const store = scope.store(storeId);
    return { stores: store ? [store] : [], partial: true };
  }
  if (selection?.type === 'component') {
    const touched = new Set(
      scope.componentAccess(selection.id).map((item) => scope.entity(item.entityId)?.storeId),
    );
    return { stores: scope.stores.filter((store) => touched.has(store.id)), partial: true };
  }
  return { stores: [], partial: true };
}

function PartialNote({ count }: { count: number }) {
  return (
    <p className="mx-note">
      This dataset has {count} data stores, too many for one matrix, so it shows the store you are
      on. Pick another one in the list or in the details.
    </p>
  );
}

function StoreChooser({
  scope,
  selectionHref,
}: {
  scope: DataScope;
  selectionHref: DataRendererProps['selectionHref'];
}) {
  return (
    <div className="mx-chooser">
      <p className="mx-note">
        This dataset has {scope.stores.length} data stores and {scope.entities.length} tables, too
        many for one matrix. Pick a store to see who reads and writes its tables.
      </p>
      <ul>
        {scope.stores.map((store) => (
          <li key={store.id} data-item={`store:${store.id}`}>
            <a
              href={selectionHref({ type: 'store', id: store.id })}
              data-item-label
              data-item-target
            >
              {store.name}
            </a>{' '}
            <span className="muted">
              {store.engine} · {store.entities.length} tables · {store.users.length} users
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function componentColumns(
  scope: DataScope,
  stores: readonly StoreFacts[],
  reach: boolean,
  cells: Cells,
): Column[] {
  const entityIds = new Set(stores.flatMap((store) => store.entities));
  const used = new Set(
    scope.access.filter((item) => entityIds.has(item.entityId)).map((item) => item.componentId),
  );
  if (reach) {
    for (const entityId of entityIds) {
      for (const componentId of reachOf(scope, cells, entityId).keys()) used.add(componentId);
    }
  }
  const groups = [
    ...[...scope.model.domains.values()].map((domain) => ({ id: domain.id, name: domain.name })),
    { id: '', name: 'Not in a domain' },
  ];
  return groups.flatMap((group) =>
    [...scope.model.components.values()]
      .filter((component) => used.has(component.id) && (component.domainId ?? '') === group.id)
      .map((component) => ({
        id: component.id,
        name: component.name,
        slot: scope.slotOf(component.id),
        kind: component.kind,
        group: group.name,
      })),
  );
}

function flowColumns(scope: DataScope, stores: readonly StoreFacts[]): Column[] {
  const entityIds = new Set(stores.flatMap((store) => store.entities));
  const used = new Set(
    scope.flowAccess.filter((item) => entityIds.has(item.entityId)).map((item) => item.flowId),
  );
  return [...scope.model.flows.values()]
    .filter((flow) => used.has(flow.id))
    .map((flow) => ({ id: flow.id, name: flow.name, slot: 0, group: 'Flows' }));
}

function cellFor(
  scope: DataScope,
  cells: Cells,
  columnsBy: ColumnsBy,
  reach: boolean,
  entityId: string,
  columnId: string,
): Cell {
  if (columnsBy === 'flows') {
    const cell = cells.flows().get(cellKey(columnId, entityId));
    if (!cell) return { detail: [] };
    return {
      mode: cell.mode,
      detail: cell.components.map(scope.componentName),
      ...(cell.via ? { via: cell.via } : {}),
    };
  }
  const direct = cells.access.get(cellKey(columnId, entityId));
  if (direct) return { mode: direct.mode, detail: direct.interactions.map((item) => item.name) };
  if (reach) {
    const through = reachOf(scope, cells, entityId).get(columnId);
    if (through) return { detail: [], through: through.map(scope.componentName) };
  }
  return { detail: [] };
}

/** A warning a row earns: nobody writes it, nobody reads it, or several write it. */
function rowCheck(facts: EntityFacts): { text: string; tone: 'warn' | 'note' } | undefined {
  const writers = facts.access.filter((item) => writesData(item.mode));
  const readers = facts.access.filter((item) => readsData(item.mode));
  if (writers.length === 0) return { text: 'Nobody writes it', tone: 'warn' };
  if (readers.length === 0) return { text: 'Nobody reads it', tone: 'warn' };
  if (writers.length > 1) return { text: `${writers.length} writers`, tone: 'note' };
  return undefined;
}

function AccessGrid({
  scope,
  cells,
  stores,
  columnsBy,
  reach,
  selection,
  flash,
  onSelect,
}: {
  scope: DataScope;
  cells: Cells;
  stores: readonly StoreFacts[];
  columnsBy: ColumnsBy;
  reach: boolean;
  selection: DataSelection | undefined;
  flash: string | undefined;
  onSelect(selection: DataSelection): void;
}) {
  const shown = useMemo(
    () =>
      columnsBy === 'flows'
        ? flowColumns(scope, stores)
        : componentColumns(scope, stores, reach, cells),
    [scope, stores, columnsBy, reach, cells],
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
  const entityIds = stores.flatMap((store) => store.entities);
  const total = (columnId: string) =>
    entityIds.filter(
      (entityId) => cellFor(scope, cells, columnsBy, false, entityId, columnId).mode !== undefined,
    ).length;

  if (shown.length === 0) {
    return (
      <p className="mx-note">
        {columnsBy === 'flows'
          ? 'No flow reads or writes these tables.'
          : 'No recorded interaction reads or writes these tables.'}
      </p>
    );
  }

  return (
    <table className="mx-matrix" aria-label="Who reads and writes each table">
      <thead>
        <tr className="mx-groups">
          <th className="mx-corner" rowSpan={2} scope="col">
            <span className="mx-corner-rows">Tables {'↓'}</span>
            <span className="mx-corner-columns">
              {columnsBy === 'flows' ? 'Flows' : 'Components'} {'→'}
            </span>
          </th>
          {groups.map((group, index) => (
            <th
              key={`${group.name}-${index}`}
              colSpan={group.span}
              className={`mx-group mx-slot-${group.slot}`}
              scope="colgroup"
            >
              {group.name}
            </th>
          ))}
          <th className="mx-check-head" rowSpan={2} scope="col">
            Check
          </th>
        </tr>
        <tr className="mx-columns">
          {shown.map((column) => (
            <th
              key={column.id}
              scope="col"
              className={`mx-column${hover.column === column.id || selectedColumn === column.id ? ' mx-is-hot' : ''}`}
              {...(columnsBy === 'components'
                ? {
                    'data-item': `component:${column.id}`,
                    'aria-current': selectedColumn === column.id ? 'true' : undefined,
                  }
                : {})}
            >
              <button
                type="button"
                data-item-target
                onClick={() =>
                  columnsBy === 'components'
                    ? onSelect({ type: 'component', id: column.id })
                    : undefined
                }
                disabled={columnsBy === 'flows'}
                title={
                  columnsBy === 'flows'
                    ? scope.model.flows.get(column.id)?.description
                    : scope.model.components.get(column.id)?.purpose
                }
              >
                {column.kind && <KindIcon kind={column.kind} size={16} />}
                <span data-item-label>{column.name}</span>
              </button>
            </th>
          ))}
        </tr>
      </thead>
      {stores.map((store) => (
        <tbody key={store.id}>
          <tr className="mx-store-row">
            <th
              scope="rowgroup"
              colSpan={shown.length + 2}
              className={`mx-slot-${scope.slotOf(store.componentId)}`}
              data-item={`store:${store.id}`}
              aria-current={
                selection?.type === 'store' && selection.id === store.id ? 'true' : undefined
              }
            >
              <button
                type="button"
                data-item-target
                onClick={() => onSelect({ type: 'store', id: store.id })}
              >
                <KindIcon kind="data-store" size={16} /> <span data-item-label>{store.name}</span>
              </button>
              <span className="muted"> · {store.engine}</span>
            </th>
          </tr>
          {store.entities.map((entityId) => {
            const facts = scope.entity(entityId);
            if (!facts) return null;
            const check = rowCheck(facts);
            const hot = hover.row === entityId || selectedRow === entityId;
            return (
              <tr
                key={entityId}
                data-row={entityId}
                className={`${hot ? 'mx-is-hot' : ''}${flash === entityId ? ' mx-is-flash' : ''}`}
              >
                <th
                  scope="row"
                  className="mx-row-head"
                  data-item={`entity:${entityId}`}
                  aria-current={selectedRow === entityId ? 'true' : undefined}
                >
                  <button
                    type="button"
                    data-item-target
                    onClick={() => onSelect({ type: 'entity', id: entityId })}
                  >
                    <TableIcon size={15} />
                    <code data-item-label>
                      {facts.namespace && <span className="muted">{facts.namespace}.</span>}
                      {facts.name}
                    </code>
                  </button>
                  <span className="mx-row-sub">{facts.fields.length} fields</span>
                </th>
                {shown.map((column) => {
                  const cell = cellFor(scope, cells, columnsBy, reach, entityId, column.id);
                  const crossed = hover.column === column.id || selectedColumn === column.id;
                  const who = columnsBy === 'flows' ? column.name : scope.componentName(column.id);
                  const label = cell.mode
                    ? `${who} ${modeText(cell.mode)} ${facts.name}`
                    : cell.through
                      ? `${who} may reach ${facts.name} through ${cell.through.join(', ')} (derived from its calls)`
                      : `${who} does not touch ${facts.name}`;
                  return (
                    <td
                      key={column.id}
                      className={`mx-cell${crossed ? ' mx-is-hot' : ''}${cell.mode ? ` mx-has-${cell.mode}` : ''}${cell.through ? ' mx-is-reach' : ''}`}
                      onMouseEnter={() => setHover({ row: entityId, column: column.id })}
                      onMouseLeave={() => setHover({})}
                    >
                      {(cell.mode || cell.through) && (
                        <button
                          type="button"
                          aria-label={label}
                          title={[
                            label,
                            ...cell.detail,
                            cell.via ? `In its subflow ${cell.via}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n')}
                          onClick={() => onSelect({ type: 'entity', id: entityId })}
                        >
                          {cell.mode ? (
                            <>
                              <ModeChip mode={cell.mode} />
                              {cell.via && <span className="mx-cell-via">sub</span>}
                            </>
                          ) : (
                            <span className="mx-cell-reach">via {cell.through?.join(', ')}</span>
                          )}
                        </button>
                      )}
                    </td>
                  );
                })}
                <td className="mx-check">
                  {check && (
                    <span className={`data-chip${check.tone === 'warn' ? ' data-is-warn' : ''}`}>
                      {check.text}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
      <tfoot>
        <tr>
          <th scope="row" className="mx-row-head mx-foot">
            Tables it touches
          </th>
          {shown.map((column) => (
            <td key={column.id} className="mx-foot">
              {total(column.id) || ''}
            </td>
          ))}
          <td className="mx-foot" />
        </tr>
      </tfoot>
    </table>
  );
}

/** Every field, key and index of every table against the snapshots of its store. */
function FieldGrid({
  scope,
  stores,
  onlyDifferences,
  selection,
  flash,
  onSelect,
}: {
  scope: DataScope;
  stores: readonly StoreFacts[];
  onlyDifferences: boolean;
  selection: DataSelection | undefined;
  flash: { entityId: string; field?: string } | undefined;
  onSelect(selection: DataSelection): void;
}) {
  return (
    <div className="mx-field-grids">
      {stores.map((store) => (
        <table
          key={store.id}
          className="mx-matrix mx-fields"
          aria-label={`Fields of the ${store.name} in each snapshot`}
        >
          <thead>
            <tr className="mx-store-row">
              <th
                colSpan={2 + store.snapshots.length}
                className={`mx-slot-${scope.slotOf(store.componentId)}`}
                scope="colgroup"
                data-item={`store:${store.id}`}
                aria-current={
                  selection?.type === 'store' && selection.id === store.id ? 'true' : undefined
                }
              >
                <button
                  type="button"
                  data-item-target
                  onClick={() => onSelect({ type: 'store', id: store.id })}
                >
                  <KindIcon kind="data-store" size={16} /> <span data-item-label>{store.name}</span>
                </button>
                <span className="muted"> · {store.engine}</span>
              </th>
            </tr>
            <tr className="mx-columns">
              <th scope="col" className="mx-corner">
                Field
              </th>
              <th scope="col" className="mx-column mx-is-plain">
                <span>Key</span>
              </th>
              {store.snapshots.map((snapshot) => (
                <th
                  key={snapshot.id}
                  scope="col"
                  className="mx-column mx-snapshot"
                  title={snapshot.description}
                >
                  <span>
                    <strong>{snapshot.label}</strong>
                    <span className="mx-row-sub">{snapshot.note}</span>
                  </span>
                </th>
              ))}
              {store.snapshots.length === 0 && (
                <th scope="col" className="mx-column mx-snapshot">
                  <span>No snapshot</span>
                </th>
              )}
            </tr>
          </thead>
          {store.entities.map((entityId) => (
            <EntityFieldRows
              key={entityId}
              scope={scope}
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
  scope,
  entityId,
  onlyDifferences,
  selected,
  flash,
  onSelect,
}: {
  scope: DataScope;
  entityId: string;
  onlyDifferences: boolean;
  selected: boolean;
  flash: string | undefined;
  onSelect(selection: DataSelection): void;
}) {
  const facts = scope.entity(entityId);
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
    <tbody className={selected ? 'mx-is-selected' : undefined}>
      <tr className="mx-entity-row" data-row={entityId}>
        <th
          colSpan={2}
          scope="rowgroup"
          data-item={`entity:${entityId}`}
          aria-current={selected ? 'true' : undefined}
        >
          <button
            type="button"
            data-item-target
            onClick={() => onSelect({ type: 'entity', id: entityId })}
          >
            <TableIcon size={15} />
            <code data-item-label>
              {facts.namespace && <span className="muted">{facts.namespace}.</span>}
              {facts.name}
            </code>
          </button>
          {differs && <span className="data-chip data-is-warn mx-differs">differs</span>}
        </th>
        {snapshots.map((snapshot) => (
          <td
            key={snapshot.id}
            className={`mx-presence${facts.describedIn.includes(snapshot.id) ? '' : ' mx-is-absent'}`}
          >
            {facts.describedIn.includes(snapshot.id) ? '' : 'Not in this snapshot'}
          </td>
        ))}
      </tr>
      {fields.map((field) => (
        <tr
          key={field.name}
          data-row={`${entityId}.${field.name}`}
          className={flash === field.name ? 'mx-is-flash' : undefined}
        >
          <th scope="row" className="mx-row-head mx-field">
            <code>{field.name}</code>
            {field.description && <span className="mx-row-sub">{field.description}</span>}
          </th>
          <td className="mx-key-cell">
            <FieldMark primary={field.primary} pointsTo={field.pointsTo !== undefined} />
            {field.pointsTo && (
              <span className="mx-row-sub">
                {'→'} {scope.entityName(field.pointsTo.entityId)}
              </span>
            )}
          </td>
          {snapshots.map((snapshot) => {
            if (!facts.describedIn.includes(snapshot.id))
              return <td key={snapshot.id} className="mx-presence mx-is-absent" />;
            if (!facts.fieldsListedIn.includes(snapshot.id))
              return (
                <td key={snapshot.id} className="mx-presence mx-is-absent">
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
                className={`mx-presence${here ? '' : ' mx-is-missing'}${changed ? ' mx-is-changed' : ''}`}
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
        <tr key={item.id} className="mx-extra-row">
          <th scope="row" className="mx-row-head mx-field" colSpan={2}>
            <span className="muted">{item.label}</span>
          </th>
          {snapshots.map((snapshot) => {
            if (!facts.describedIn.includes(snapshot.id))
              return <td key={snapshot.id} className="mx-presence mx-is-absent" />;
            const here = item.in.includes(snapshot.id);
            const partial = item.in.length < facts.describedIn.length;
            return (
              <td
                key={snapshot.id}
                className={`mx-presence${here ? '' : ' mx-is-missing'}${here && partial ? ' mx-is-changed' : ''}`}
              >
                {here ? (partial ? 'only here' : '✓') : 'missing'}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );
}
