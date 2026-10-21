import {
  readsData,
  writesData,
  type AccessFacts,
  type LinkFacts,
  type StoreFacts,
} from '@domain-map/core';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { layoutInWorker } from '../../diagram/elk.ts';
import { KindIcon } from '../../diagram/kinds.tsx';
import { recall, remember } from '../../diagram/memory.ts';
import { roundedPath, type Box, type Point } from '../../diagram/paths.ts';
import { registerController } from '../../diagram/registry.ts';
import { usePanZoom } from '../../diagram/usePanZoom.ts';
import { crowFoot } from '../crowfoot.ts';
import { DataDetails, FieldGlyph } from '../DataDetails.tsx';
import { DataSearch } from '../DataSearch.tsx';
import type { DataRendererProps, DataSelection } from '../renderer.ts';
import {
  dataSelectionFor,
  modeText,
  storeOfSelection,
  useDataScope,
  type DataScope,
} from '../scope.ts';
import { PartialNote, StoreChooser, storesInView } from '../StoreChooser.tsx';
import './er.css';
import {
  accessKey,
  layoutEr,
  PILL,
  shownRows,
  TABLE,
  type ErLayout,
  type ErOptions,
  type PlacedFrame,
  type PlacedTable,
} from './layout.ts';
import { Bubble } from '../../diagram/Bubble.tsx';

/** Up to this many tables, the diagram shows every store; beyond it, one store at a time. */
export const ER_TABLE_LIMIT = 120;

type State = 'normal' | 'lit' | 'dim' | 'selected';

interface Focus {
  tables: Set<string>;
  pills: Set<string>;
  links: Set<string>;
  access: Set<string>;
  selected?: string;
}

function focusOf(scope: DataScope, selection: DataSelection | undefined): Focus | undefined {
  if (!selection) return undefined;
  const focus: Focus = {
    tables: new Set(),
    pills: new Set(),
    links: new Set(),
    access: new Set(),
    selected: selection.id,
  };
  const addAccess = (item: AccessFacts) => {
    focus.pills.add(item.componentId);
    focus.tables.add(item.entityId);
    focus.access.add(accessKey(item.componentId, item.entityId));
  };
  if (selection.type === 'entity') {
    focus.tables.add(selection.id);
    const facts = scope.entity(selection.id);
    for (const link of [...(facts?.links ?? []), ...(facts?.linkedFrom ?? [])]) {
      focus.links.add(link.id);
      focus.tables.add(link.fromEntityId);
      focus.tables.add(link.toEntityId);
    }
    for (const item of facts?.access ?? []) addAccess(item);
  } else if (selection.type === 'component') {
    focus.pills.add(selection.id);
    for (const item of scope.componentAccess(selection.id)) addAccess(item);
  } else {
    const store = scope.store(selection.id);
    for (const id of store?.entities ?? []) focus.tables.add(id);
    for (const id of store?.entities ?? [])
      for (const item of scope.entity(id)?.access ?? []) addAccess(item);
    for (const link of scope.links) {
      if (focus.tables.has(link.fromEntityId) && focus.tables.has(link.toEntityId)) {
        focus.links.add(link.id);
      }
    }
  }
  return focus;
}

function stateOf(focus: Focus | undefined, set: keyof Omit<Focus, 'selected'>, id: string): State {
  if (!focus) return 'normal';
  if (focus.selected === id) return 'selected';
  return focus[set].has(id) ? 'lit' : 'dim';
}

type Laid = { status: 'pending' } | { status: 'ready'; layout: ErLayout } | { status: 'failed' };

/** The layout of some stores, kept while the dataset is open, so views can switch back. */
function useErLayout(scope: DataScope, options: ErOptions): Laid {
  const key = `er.layout:${options.keysOnly ? 'keys' : 'all'}:${options.showUsers ? 'users' : 'none'}:${options.stores.map((store) => store.id).join(',')}`;
  const [laid, setLaid] = useState<{ key: string; laid: Laid }>(() => {
    const known = recall<ErLayout>(scope.model, key);
    return { key, laid: known ? { status: 'ready', layout: known } : { status: 'pending' } };
  });
  useEffect(() => {
    const known = recall<ErLayout>(scope.model, key);
    if (known) {
      setLaid({ key, laid: { status: 'ready', layout: known } });
      return undefined;
    }
    let live = true;
    setLaid({ key, laid: { status: 'pending' } });
    layoutEr(scope, layoutInWorker, options).then(
      (layout) => {
        remember(scope.model, key, layout);
        if (live) setLaid({ key, laid: { status: 'ready', layout } });
      },
      () => {
        if (live) setLaid({ key, laid: { status: 'failed' } });
      },
    );
    return () => {
      live = false;
    };
    // The key names everything the layout depends on.
  }, [scope, key]);
  return laid.key === key ? laid.laid : { status: 'pending' };
}

export default function ErDiagram({
  selection,
  selectionHref,
  onSelect,
  state,
  onStateChange,
}: DataRendererProps) {
  const scope = useDataScope();
  const keysOnly = state['fields'] === 'keys';
  const showUsers = state['users'] !== 'hidden';
  const change = (next: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...state, ...next }))
      if (value !== undefined) merged[key] = value;
    onStateChange(merged, { replace: true });
  };
  const shown = storesInView(scope, selection, scope.entities.length <= ER_TABLE_LIMIT);
  const laid = useErLayout(scope, { stores: shown.stores, keysOnly, showUsers });
  const layout = laid.status === 'ready' ? laid.layout : undefined;
  const view = usePanZoom(layout?.bounds, { maxScale: 1.15 });
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(scope.stores.map((store) => [store.id, store.snapshots[0]?.id ?? ''])),
  );
  const [flash, setFlash] = useState<{ entityId: string; field: string }>();
  const canvas = useRef<HTMLDivElement>(null);

  const boxOf = (item: string): Box | undefined => {
    if (!layout) return undefined;
    const [type, id = ''] = item.split(':');
    if (type === 'entity') {
      const table = layout.tables.get(id);
      return table
        ? {
            x: table.x - 160,
            y: table.y - 60,
            width: table.width + 320,
            height: table.height + 120,
          }
        : undefined;
    }
    if (type === 'component') return layout.pills.get(id);
    return layout.stores.find((frame) => frame.id === id);
  };

  // Shows the selected table, store or component when it is out of view, and the selection of
  // an address when the diagram is first drawn.
  const selectedItem = selection ? `${selection.type}:${selection.id}` : undefined;
  const first = useRef(true);
  useEffect(() => {
    if (!layout) return;
    const box = selectedItem ? boxOf(selectedItem) : undefined;
    const initial = first.current;
    first.current = false;
    if (!box) return;
    const current = view.view();
    const inView =
      current !== undefined &&
      box.x >= current.x &&
      box.y >= current.y &&
      box.x + box.width <= current.x + current.width &&
      box.y + box.height <= current.y + current.height;
    if (initial || !inView) view.fit(box, !initial);
    // Only a new layout or a new selection should move the view.
  }, [layout, selectedItem]);

  // Lets the journeys bring an item into view.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (item) => {
        const box = boxOf(item);
        if (box) view.fit(box, false);
      },
    });
  });

  const focus = useMemo(() => focusOf(scope, selection), [scope, selection]);
  const select = (next: DataSelection) => {
    setFlash(undefined);
    onSelect(next.type === 'component' ? dataSelectionFor(scope, next.id) : next);
  };
  const showTable = (entityId: string, field?: string) => {
    setFlash(field ? { entityId, field } : undefined);
    // A field that "Keys only" hides needs all fields.
    const hidden =
      field !== undefined &&
      keysOnly &&
      !shownRows(scope, entityId, true).some((row) => row.name === field);
    const next: Record<string, string> = { ...state };
    if (hidden) delete next['fields'];
    onSelect({ type: 'entity', id: entityId }, { state: next });
  };
  const selectedStore = storeOfSelection(scope, selection);

  return (
    <div className="er-view">
      <div className="data-toolbar">
        <span className="data-toolbar-group">
          Fields
          <span className="segmented" role="group" aria-label="Fields">
            <button
              type="button"
              aria-pressed={!keysOnly}
              onClick={() => change({ fields: undefined })}
            >
              All
            </button>
            <button
              type="button"
              aria-pressed={keysOnly}
              onClick={() => change({ fields: 'keys' })}
            >
              Keys only
            </button>
          </span>
        </span>
        <label className="data-toggle">
          <input
            type="checkbox"
            checked={showUsers}
            onChange={(event) => change({ users: event.target.checked ? undefined : 'hidden' })}
          />
          Readers and writers
        </label>
        <DataSearch onPick={(found) => showTable(found.entityId, found.field)} />
        <span className="data-hint">
          Click a table, a database or a component. Switch a database’s snapshot in its header.
        </span>
      </div>
      {shown.partial && shown.stores.length > 0 && <PartialNote scope={scope} what="diagram" />}
      <div className="data-workspace">
        <div className="data-stage">
          {shown.stores.length === 0 ? (
            <StoreChooser scope={scope} what="diagram" selectionHref={selectionHref} />
          ) : (
            <div className="data-canvas" ref={canvas}>
              {laid.status === 'pending' && (
                <p className="dm-status" role="status">
                  Laying out the tables...
                </p>
              )}
              {laid.status === 'failed' && (
                <p className="dm-status dm-failed" role="alert">
                  The diagram could not be laid out. The list view shows the same tables.
                </p>
              )}
              <svg
                ref={view.svg}
                aria-label="Entity-relationship diagram of the data stores"
                onClick={(event) => {
                  // Empty space is the bare canvas or the background of a database frame.
                  const target = event.target as Element;
                  if (target === event.currentTarget || target.classList.contains('er-store-box')) {
                    setFlash(undefined);
                    onSelect(
                      shown.partial && shown.stores[0]
                        ? { type: 'store', id: shown.stores[0].id }
                        : undefined,
                    );
                  }
                }}
              >
                <Markers />
                <g ref={view.layer}>
                  {layout && (
                    <Diagram
                      scope={scope}
                      laid={layout}
                      stores={shown.stores}
                      focus={focus}
                      chosen={chosen}
                      flash={flash}
                      onChoose={(storeId, snapshotId) =>
                        setChosen((current) => ({ ...current, [storeId]: snapshotId }))
                      }
                      onSelect={select}
                    />
                  )}
                </g>
              </svg>
              <Legend />
              <div className="data-zoom">
                <button type="button" aria-label="Zoom in" onClick={() => view.zoomBy(1.25)}>
                  +
                </button>
                <button type="button" aria-label="Zoom out" onClick={() => view.zoomBy(0.8)}>
                  {'−'}
                </button>
                <button type="button" aria-label="Show everything" onClick={() => view.fit()}>
                  {'⤢'}
                </button>
              </div>
            </div>
          )}
        </div>
        <DataDetails
          selection={selection}
          selectionHref={selectionHref}
          snapshotId={selectedStore ? chosen[selectedStore] : undefined}
        />
      </div>
    </div>
  );
}

function Markers() {
  return (
    <defs>
      {(['read', 'write'] as const).map((mode) => (
        <marker
          key={mode}
          id={`er-arrow-${mode}`}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 Z" className={`er-arrow-head er-is-${mode}`} />
        </marker>
      ))}
    </defs>
  );
}

function Diagram({
  scope,
  laid,
  stores,
  focus,
  chosen,
  flash,
  onChoose,
  onSelect,
}: {
  scope: DataScope;
  laid: ErLayout;
  stores: readonly StoreFacts[];
  focus: Focus | undefined;
  chosen: Record<string, string>;
  flash: { entityId: string; field: string } | undefined;
  onChoose(storeId: string, snapshotId: string): void;
  onSelect(selection: DataSelection): void;
}) {
  const [hovered, setHovered] = useState<{ entityId: string; field: string }>();
  const links = useMemo(() => scope.links.filter((link) => laid.links.has(link.id)), [scope, laid]);
  const access = useMemo(
    () =>
      scope.access.filter((item) => laid.access.has(accessKey(item.componentId, item.entityId))),
    [scope, laid],
  );
  // Every link from or to the hovered field, and the rows at both ends of each.
  const hoveredLinks = useMemo(() => {
    if (!hovered) return [];
    return links.filter(
      (link) =>
        (link.fromEntityId === hovered.entityId && link.fromFields.includes(hovered.field)) ||
        (link.toEntityId === hovered.entityId && link.toFields.includes(hovered.field)),
    );
  }, [hovered, links]);
  const linkedRows = useMemo(() => {
    const rows = new Set<string>();
    for (const link of hoveredLinks) {
      link.fromFields.forEach((field) => rows.add(`${link.fromEntityId}.${field}`));
      link.toFields.forEach((field) => rows.add(`${link.toEntityId}.${field}`));
    }
    return rows;
  }, [hoveredLinks]);
  const storeOf = (entityId: string) => scope.entity(entityId)?.storeId ?? '';

  return (
    <>
      {laid.stores.map((frame) => {
        const store = stores.find((item) => item.id === frame.id);
        return store ? (
          <StoreView
            key={frame.id}
            scope={scope}
            frame={frame}
            store={store}
            selected={focus?.selected === store.id}
            chosen={chosen[store.id] ?? ''}
            onChoose={(snapshotId) => onChoose(store.id, snapshotId)}
            onSelect={() => onSelect({ type: 'store', id: store.id })}
          />
        ) : null;
      })}
      {access.map((item) => {
        const key = accessKey(item.componentId, item.entityId);
        const route = laid.access.get(key);
        return route ? (
          <AccessView
            key={key}
            scope={scope}
            item={item}
            points={route.points}
            state={stateOf(focus, 'access', key)}
          />
        ) : null;
      })}
      {links.map((link) => {
        const route = laid.links.get(link.id);
        if (!route) return null;
        const snapshotId = chosen[storeOf(link.fromEntityId)] ?? '';
        return (
          <LinkView
            key={link.id}
            scope={scope}
            link={link}
            points={route.points}
            {...(route.label ? { labelAt: route.label } : {})}
            present={
              link.in.includes(snapshotId) ||
              !scope.entity(link.fromEntityId)?.describedIn.includes(snapshotId)
            }
            state={hoveredLinks.includes(link) ? 'selected' : stateOf(focus, 'links', link.id)}
          />
        );
      })}
      {[...laid.tables.values()].map((table) => (
        <TableView
          key={table.id}
          scope={scope}
          table={table}
          snapshotId={chosen[storeOf(table.id)] ?? ''}
          state={stateOf(focus, 'tables', table.id)}
          flashField={flash?.entityId === table.id ? flash.field : undefined}
          linkedRows={linkedRows}
          onSelect={() => onSelect({ type: 'entity', id: table.id })}
          onHover={(field) =>
            setHovered(field === undefined ? undefined : { entityId: table.id, field })
          }
        />
      ))}
      {[...laid.pills].map(([id, box]) => (
        <PillView
          key={id}
          scope={scope}
          id={id}
          box={box}
          state={stateOf(focus, 'pills', id)}
          onSelect={() => onSelect({ type: 'component', id })}
        />
      ))}
    </>
  );
}

function onEnter(run: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      run();
    }
  };
}

function StoreView({
  scope,
  frame,
  store,
  selected,
  chosen,
  onChoose,
  onSelect,
}: {
  scope: DataScope;
  frame: PlacedFrame;
  store: StoreFacts;
  selected: boolean;
  chosen: string;
  onChoose(snapshotId: string): void;
  onSelect(): void;
}) {
  const slot = scope.slotOf(store.componentId);
  // Tabs for the snapshots, right-aligned in the header; widths from the label length.
  let right = frame.x + frame.width - 18;
  const tabs = [...store.snapshots].reverse().map((snapshot) => {
    const width = snapshot.label.length * 7.2 + 26;
    right -= width;
    const tab = { snapshot, x: right, width };
    right -= 6;
    return tab;
  });
  return (
    <g className={`er-store er-s${slot}${selected ? ' er-is-selected' : ''}`}>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.width}
        height={frame.height}
        rx={16}
        className="er-store-box"
      />
      <g
        className="er-store-head"
        role="button"
        tabIndex={0}
        aria-label={`${store.name}, ${store.engine}`}
        data-item={`store:${store.id}`}
        aria-current={selected ? 'true' : undefined}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
        onKeyDown={onEnter(onSelect)}
      >
        <rect
          x={frame.x + 12}
          y={frame.y + 12}
          width={Math.max(140, store.name.length * 11 + 60)}
          height={52}
          className="er-store-hit"
          data-item-target
        />
        <g transform={`translate(${frame.x + 20},${frame.y + 18})`} className="er-store-icon">
          <KindIcon kind="data-store" size={26} />
        </g>
        <text x={frame.x + 56} y={frame.y + 36} className="er-store-name" data-item-label>
          {store.name}
        </text>
        <text x={frame.x + 56} y={frame.y + 56} className="er-store-meta">
          {store.engine} · {store.entities.length} tables
        </text>
      </g>
      {tabs.length > 1 ? (
        <g role="group" aria-label={`Structure of the ${store.name} from`}>
          <text x={(tabs.at(-1)?.x ?? 0) - 10} y={frame.y + 35} className="er-tabs-label">
            Structure from
          </text>
          {tabs.map(({ snapshot, x, width }) => (
            <g
              key={snapshot.id}
              className={`er-tab${snapshot.id === chosen ? ' er-is-on' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={snapshot.id === chosen}
              onClick={(event) => {
                event.stopPropagation();
                onChoose(snapshot.id);
              }}
              onKeyDown={onEnter(() => onChoose(snapshot.id))}
            >
              <title>{`${snapshot.label}: ${snapshot.note}${snapshot.description ? `. ${snapshot.description}` : ''}`}</title>
              <rect x={x} y={frame.y + 18} width={width} height={26} rx={13} />
              <text x={x + width / 2} y={frame.y + 35.5}>
                {snapshot.label}
              </text>
            </g>
          ))}
        </g>
      ) : (
        <text
          x={frame.x + frame.width - 20}
          y={frame.y + 35}
          className="er-tabs-label er-is-single"
        >
          {store.snapshots[0]?.description && <title>{store.snapshots[0].description}</title>}
          Structure from {store.snapshots[0]?.label ?? 'nowhere'}
        </text>
      )}
    </g>
  );
}

function TableView({
  scope,
  table,
  snapshotId,
  state,
  flashField,
  linkedRows,
  onSelect,
  onHover,
}: {
  scope: DataScope;
  table: PlacedTable;
  snapshotId: string;
  state: State;
  flashField: string | undefined;
  linkedRows: Set<string>;
  onSelect(): void;
  onHover(field: string | undefined): void;
}) {
  const facts = scope.entity(table.id);
  if (!facts) return null;
  const described = facts.describedIn.includes(snapshotId);
  const reference = facts.describedIn[0] ?? '';
  const snapshot = facts.snapshots.find((item) => item.id === snapshotId);
  const difference = facts.differences.find((item) => item.snapshotId === snapshotId);
  const slot = scope.slotOf(facts.storeComponentId);
  const head = TABLE.header;
  const users = facts.access;
  const read = users.some((item) => readsData(item.mode));
  const written = users.some((item) => writesData(item.mode));
  return (
    <g
      className={`er-table er-s${slot} er-is-${state}${described || !snapshot ? '' : ' er-is-absent'}`}
      data-item={`entity:${table.id}`}
      aria-current={state === 'selected' ? 'true' : undefined}
      transform={`translate(${table.x},${table.y})`}
      role="button"
      tabIndex={0}
      aria-label={`Table ${facts.qualifiedName}, ${facts.fields.length} fields`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onKeyDown={onEnter(onSelect)}
    >
      {facts.description && <title>{facts.description}</title>}
      <rect width={table.width} height={table.height} rx={9} className="er-table-box" />
      <path
        d={`M0,${head} V9 Q0,0 9,0 H${table.width - 9} Q${table.width},0 ${table.width},9 V${head} Z`}
        className="er-table-head"
      />
      <line x1={0} x2={table.width} y1={head} y2={head} className="er-table-rule" />
      <text x={14} y={27} className="er-table-name" data-item-label>
        {facts.namespace && <tspan className="er-table-ns">{facts.namespace}.</tspan>}
        <tspan>{facts.name}</tspan>
      </text>
      <g className="er-table-modes" transform={`translate(${table.width - 12},14)`}>
        {read && (
          <g transform="translate(-22,0)" className="er-mode-badge er-is-read">
            <title>
              Read by{' '}
              {users
                .filter((item) => readsData(item.mode))
                .map((item) => scope.componentName(item.componentId))
                .join(', ')}
            </title>
            <rect width={22} height={16} rx={4} />
            <text x={11} y={12}>
              R
            </text>
          </g>
        )}
        {written && (
          <g transform={`translate(${read ? -48 : -22},0)`} className="er-mode-badge er-is-write">
            <title>
              Written by{' '}
              {users
                .filter((item) => writesData(item.mode))
                .map((item) => scope.componentName(item.componentId))
                .join(', ')}
            </title>
            <rect width={22} height={16} rx={4} />
            <text x={11} y={12}>
              W
            </text>
          </g>
        )}
      </g>
      {described && difference && difference.items.length > 0 && (
        <g
          className="er-table-diff"
          transform={`translate(${table.width - 12 - (read && written ? 52 : read || written ? 26 : 0) - 34},14)`}
        >
          <title>{`What the ${snapshot?.label ?? 'snapshot'} says differently:\n${difference.items.join('\n')}`}</title>
          <rect width={30} height={16} rx={4} />
          <text x={15} y={12}>
            {'≠'}
            {difference.items.length}
          </text>
        </g>
      )}
      {table.rows.map((field, index) => {
        const here = field.in[snapshotId];
        const missing = described && facts.fieldsListedIn.includes(snapshotId) && !here;
        const changed =
          described &&
          here &&
          snapshotId !== reference &&
          field.differences.some((item) => item.snapshotId === snapshotId);
        const shownType = here?.type ?? field.type;
        const nullable = here ? (here.nullable ?? true) : field.nullable;
        const y = head + index * TABLE.row;
        const lit = linkedRows.has(`${table.id}.${field.name}`);
        // A snapshot that describes the table but not the link has no such key or relation.
        const target = field.pointsTo;
        const pointsHere = target !== undefined && (!described || target.in.includes(snapshotId));
        return (
          <g
            key={field.name}
            className={`er-row${field.primary ? ' er-is-key' : ''}${missing ? ' er-is-missing' : ''}${changed ? ' er-is-changed' : ''}${flashField === field.name ? ' er-is-flash' : ''}${lit ? ' er-is-linked' : ''}`}
            transform={`translate(0,${y})`}
            onMouseEnter={() => onHover(field.name)}
            onMouseLeave={() => onHover(undefined)}
          >
            <title>
              {[
                `${field.name}: ${shownType}${nullable ? ', can be null' : ', not null'}`,
                field.description,
                target
                  ? pointsHere
                    ? `Points to ${scope.entityName(target.entityId)}.${target.field}${target.enforced ? '' : ' (not enforced)'}`
                    : `No key or relation to ${scope.entityName(target.entityId)}.${target.field} in the ${snapshot?.label ?? 'snapshot'}`
                  : undefined,
                missing ? `Not in the ${snapshot?.label ?? 'snapshot'}` : undefined,
              ]
                .filter(Boolean)
                .join('\n')}
            </title>
            <rect x={1} width={table.width - 2} height={TABLE.row} className="er-row-hit" />
            <FieldGlyph primary={field.primary} pointsTo={pointsHere} x={12} y={5} size={13} />
            <text x={32} y={16} className="er-row-name">
              {field.name}
            </text>
            <text x={table.width - 12} y={16} className="er-row-type">
              {missing ? 'missing' : `${shownType}${nullable ? '?' : ''}`}
            </text>
          </g>
        );
      })}
      {table.rows.length === 0 && (
        <text x={14} y={head + 20} className="er-row-type er-is-empty">
          {facts.fields.length === 0 ? 'No snapshot lists its fields' : 'No keys'}
        </text>
      )}
      {!described && snapshot && (
        <g
          className="er-table-absent"
          transform={`translate(16,${head + (table.height - head) / 2 - 16})`}
        >
          <rect width={table.width - 32} height={32} rx={6} />
          <text x={(table.width - 32) / 2} y={20.5}>
            Not in the {snapshot.label}
          </text>
        </g>
      )}
    </g>
  );
}

function PillView({
  scope,
  id,
  box,
  state,
  onSelect,
}: {
  scope: DataScope;
  id: string;
  box: Box;
  state: State;
  onSelect(): void;
}) {
  const component = scope.model.components.get(id);
  const used = scope.componentAccess(id);
  const written = used.filter((item) => writesData(item.mode)).length;
  const read = used.filter((item) => readsData(item.mode)).length;
  const summary = [written ? `writes ${written}` : '', read ? `reads ${read}` : '']
    .filter(Boolean)
    .join(', ');
  return (
    <g
      className={`er-pill er-s${scope.slotOf(id)} er-is-${state}`}
      data-item={`component:${id}`}
      aria-current={state === 'selected' ? 'true' : undefined}
      transform={`translate(${box.x},${box.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${component?.name ?? id}: ${summary}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onKeyDown={onEnter(onSelect)}
    >
      {component?.purpose && <title>{component.purpose}</title>}
      <rect width={PILL.width} height={PILL.height} rx={PILL.height / 2} className="er-pill-box" />
      <g transform="translate(14,12)" className="er-pill-icon">
        <KindIcon kind={component?.kind ?? 'service'} size={22} />
      </g>
      <text x={46} y={20} className="er-pill-name" data-item-label>
        {component?.name ?? id}
      </text>
      <text x={46} y={36} className="er-pill-meta">
        {summary} {summary && (written + read === 1 ? 'table' : 'tables')}
      </text>
    </g>
  );
}

function AccessView({
  scope,
  item,
  points,
  state,
}: {
  scope: DataScope;
  item: AccessFacts;
  points: Point[];
  state: State;
}) {
  return (
    <g className={`er-access er-is-${item.mode} er-is-${state}`}>
      <title>
        {`${scope.componentName(item.componentId)} ${modeText(item.mode)} ${scope.entityName(item.entityId)}\n${item.interactions.map((interaction) => `${interaction.name} (${interaction.protocol})`).join('\n')}`}
      </title>
      <path
        d={roundedPath(points, 10)}
        {...(writesData(item.mode) ? { markerEnd: 'url(#er-arrow-write)' } : {})}
        {...(readsData(item.mode) ? { markerStart: 'url(#er-arrow-read)' } : {})}
      />
    </g>
  );
}

/** Crow's foot ends: one bar for one, a foot for many; the referenced end always shows one. */
function LinkView({
  scope,
  link,
  points,
  labelAt,
  present,
  state,
}: {
  scope: DataScope;
  link: LinkFacts;
  points: Point[];
  labelAt?: Point;
  present: boolean;
  state: State;
}) {
  const first = points[0];
  const second = points[1];
  const last = points.at(-1);
  const before = points.at(-2);
  if (!first || !second || !last || !before) return null;
  const glyphs = crowFoot(first, second, before, last, link.cardinality);
  const middle = points[Math.floor(points.length / 2)] ?? first;
  const middleBefore = points[Math.floor(points.length / 2) - 1] ?? first;
  const label = link.enforced
    ? undefined
    : link.crossStore
      ? `${link.basis} · across databases`
      : link.basis;
  return (
    <g
      className={`er-link${link.enforced ? ' er-is-key' : ' er-is-relation'}${present ? '' : ' er-is-missing'} er-is-${state}`}
    >
      <title>
        {`${scope.entityName(link.fromEntityId)}.${link.fromFields.join(', ')} → ${scope.entityName(link.toEntityId)}.${link.toFields.join(', ')}\n${link.enforced ? 'Foreign key' : `Relation, ${link.basis}, not enforced`} · ${link.cardinality.replaceAll('-', ' ')}${link.description ? `\n${link.description}` : ''}${present ? '' : '\nNot in the chosen snapshot'}`}
      </title>
      <path d={roundedPath(points, 8)} className="er-link-line" />
      <path d={roundedPath(points, 8)} className="er-link-hit" />
      <path d={glyphs} className="er-link-glyph" />
      {label && (
        <text
          x={labelAt?.x ?? (middle.x + middleBefore.x) / 2 + (middle.x === middleBefore.x ? 8 : 0)}
          y={labelAt?.y ?? (middle.y + middleBefore.y) / 2 - (middle.x === middleBefore.x ? 0 : 6)}
          className="er-link-label"
        >
          {label}
        </text>
      )}
    </g>
  );
}

function Legend() {
  return (
    <Bubble label="Legend" className="data-legend" above>
      <ul>
        <li>
          <svg width="22" height="14" aria-hidden="true">
            <FieldGlyph primary pointsTo={false} x={4} y={0} size={14} />
          </svg>
          Primary key
        </li>
        <li>
          <svg width="22" height="14" aria-hidden="true">
            <FieldGlyph primary={false} pointsTo x={4} y={0} size={14} />
          </svg>
          Points to another table
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="er-legend-link">
            <path d="M2,7 H38 M8,1 V13 M12,1 V13 M26,7 L38,1 M26,7 L38,13 M24,1 V13" />
          </svg>
          One to many, by a foreign key
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="er-legend-link er-is-relation">
            <path d="M2,7 H38" />
          </svg>
          Relation that nothing enforces
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="er-legend-access er-is-write">
            <path d="M2,7 H32 M30,2 L38,7 L30,12" />
          </svg>
          Writes into the table
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="er-legend-access er-is-read">
            <path d="M8,7 H38 M10,2 L2,7 L10,12" />
          </svg>
          Reads from the table
        </li>
        <li>
          <span className="er-legend-text">
            <s>field</s>
          </span>
          Missing in the chosen snapshot
        </li>
        <li>
          <span className="er-legend-text">{'≠'}3</span>
          Differs from the first snapshot (hover for what)
        </li>
        <li>
          <span className="er-legend-text er-is-plain">uuid?</span>
          Can be null
        </li>
      </ul>
    </Bubble>
  );
}
