import { StrictMode, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { model, slotOf } from '../../shared/data.ts';
import {
  DataDetails,
  dataSelectionFor,
  FieldGlyph,
  type DataSelection,
} from '../../shared/DataDetails.tsx';
import { DataSearch } from '../../shared/DataSearch.tsx';
import {
  access,
  componentAccess,
  componentName,
  entity,
  entityName,
  links,
  modeText,
  reads,
  stores,
  writes,
  type AccessFacts,
  type LinkFacts,
  type StoreFacts,
} from '../../shared/entities.ts';
import { crowFoot } from '../../shared/crowfoot.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import { roundedPath, type Point } from '../../shared/paths.ts';
import { usePanZoom } from '../../shared/usePanZoom.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/data.css';
import './er.css';
import {
  accessKey,
  layoutEr,
  PILL,
  shownRows,
  TABLE,
  type ErLayout,
  type PlacedFrame,
  type PlacedTable,
} from './layout.ts';

type State = 'normal' | 'lit' | 'dim' | 'selected';

interface Focus {
  tables: Set<string>;
  pills: Set<string>;
  links: Set<string>;
  access: Set<string>;
  selected?: string;
}

function focusOf(selection: DataSelection | undefined): Focus | undefined {
  if (!selection || selection.type === 'domain') return undefined;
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
    for (const link of links) {
      if (link.fromEntityId !== selection.id && link.toEntityId !== selection.id) continue;
      focus.links.add(link.id);
      focus.tables.add(link.fromEntityId);
      focus.tables.add(link.toEntityId);
    }
    for (const item of access) if (item.entityId === selection.id) addAccess(item);
  } else if (selection.type === 'component') {
    focus.pills.add(selection.id);
    for (const item of componentAccess(selection.id)) addAccess(item);
  } else {
    const store = stores.find((item) => item.id === selection.id);
    for (const id of store?.entities ?? []) focus.tables.add(id);
    for (const item of access) if (focus.tables.has(item.entityId)) addAccess(item);
    for (const link of links) {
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

function App() {
  const [keysOnly, setKeysOnly] = useState(false);
  const [showUsers, setShowUsers] = useState(true);
  const [laid, setLaid] = useState<ErLayout>();
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(stores.map((store) => [store.id, store.snapshots[0]?.id ?? ''])),
  );
  const [selection, setSelection] = useState<DataSelection>();
  const [flash, setFlash] = useState<{ entityId: string; field: string }>();
  const view = usePanZoom(laid?.bounds, { maxScale: 1.15 });

  useEffect(() => {
    let live = true;
    void layoutEr({ keysOnly, showUsers }).then((result) => {
      if (live) setLaid(result);
    });
    return () => {
      live = false;
    };
  }, [keysOnly, showUsers]);

  const fitTable = (layout: ErLayout, entityId: string) => {
    const table = layout.tables.get(entityId);
    if (table) {
      view.fit({
        x: table.x - 160,
        y: table.y - 60,
        width: table.width + 320,
        height: table.height + 120,
      });
    }
  };

  // A new layout after a toggle is shown whole again, or zoomed to the table that asked for it.
  const [layouts, setLayouts] = useState(0);
  const tableAfterLayout = useRef<string>(undefined);
  useEffect(() => {
    if (!laid) return;
    setLayouts((count) => count + 1);
    const pending = tableAfterLayout.current;
    tableAfterLayout.current = undefined;
    if (pending) fitTable(laid, pending);
    else if (layouts > 0) view.fit(laid.bounds);
    // Only a new layout should refit.
  }, [laid]);

  const clear = () => {
    setSelection(undefined);
    setFlash(undefined);
  };
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const focus = useMemo(() => focusOf(selection), [selection]);
  const select = (next: DataSelection) => {
    setFlash(undefined);
    setSelection(next.type === 'component' ? dataSelectionFor(next.id) : next);
  };
  const showTable = (entityId: string, field?: string) => {
    setSelection({ type: 'entity', id: entityId });
    setFlash(field ? { entityId, field } : undefined);
    // A field that "Keys only" hides needs all fields; the zoom waits for that layout.
    if (field && keysOnly && !shownRows(entityId, true).some((row) => row.name === field)) {
      tableAfterLayout.current = entityId;
      setKeysOnly(false);
      return;
    }
    if (laid) fitTable(laid, entityId);
  };
  const selectedStore =
    selection?.type === 'entity'
      ? entity(selection.id)?.storeId
      : selection?.type === 'store'
        ? selection.id
        : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="topbar-group">
          Fields
          <span className="segmented" role="group" aria-label="Fields">
            <button type="button" aria-pressed={!keysOnly} onClick={() => setKeysOnly(false)}>
              All
            </button>
            <button type="button" aria-pressed={keysOnly} onClick={() => setKeysOnly(true)}>
              Keys only
            </button>
          </span>
        </span>
        <label className="toggle">
          <input
            type="checkbox"
            checked={showUsers}
            onChange={(event) => setShowUsers(event.target.checked)}
          />
          Readers and writers
        </label>
        <DataSearch onPick={(found) => showTable(found.entityId, found.field)} />
        <span className="hint">
          Click a table, a database or a component. Switch a database’s snapshot in its header.
        </span>
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="canvas">
            <svg
              ref={view.svg}
              aria-label="Entity-relationship diagram of the data stores"
              onClick={(event) => {
                // Empty space is the bare canvas or the background of a database frame.
                const target = event.target as Element;
                if (target === event.currentTarget || target.classList.contains('store-box')) {
                  clear();
                }
              }}
            >
              <Markers />
              <g ref={view.layer}>
                {laid && (
                  <Diagram
                    laid={laid}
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
            <div className="zoom-buttons">
              <button type="button" aria-label="Zoom in" onClick={() => view.zoomBy(1.25)}>
                +
              </button>
              <button type="button" aria-label="Zoom out" onClick={() => view.zoomBy(0.8)}>
                −
              </button>
              <button type="button" aria-label="Show everything" onClick={() => view.fit()}>
                ⤢
              </button>
            </div>
          </div>
        </div>
        <DataDetails
          selection={selection}
          onSelect={(next) => {
            if (next.type === 'entity') showTable(next.id);
            else select(next);
          }}
          {...(selectedStore ? { snapshotId: chosen[selectedStore] ?? '' } : {})}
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
          id={`arrow-${mode}`}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 Z" className={`arrow-head is-${mode}`} />
        </marker>
      ))}
    </defs>
  );
}

function Diagram({
  laid,
  focus,
  chosen,
  flash,
  onChoose,
  onSelect,
}: {
  laid: ErLayout;
  focus: Focus | undefined;
  chosen: Record<string, string>;
  flash: { entityId: string; field: string } | undefined;
  onChoose(storeId: string, snapshotId: string): void;
  onSelect(selection: DataSelection): void;
}) {
  const [hovered, setHovered] = useState<{ entityId: string; field: string }>();
  // Every link from or to the hovered field, and the rows at both ends of each.
  const hoveredLinks = useMemo(() => {
    if (!hovered) return [];
    return links.filter(
      (link) =>
        (link.fromEntityId === hovered.entityId && link.fromFields.includes(hovered.field)) ||
        (link.toEntityId === hovered.entityId && link.toFields.includes(hovered.field)),
    );
  }, [hovered]);
  const linkedRows = useMemo(() => {
    const rows = new Set<string>();
    for (const link of hoveredLinks) {
      link.fromFields.forEach((field) => rows.add(`${link.fromEntityId}.${field}`));
      link.toFields.forEach((field) => rows.add(`${link.toEntityId}.${field}`));
    }
    return rows;
  }, [hoveredLinks]);

  return (
    <>
      {laid.stores.map((frame) => {
        const store = stores.find((item) => item.id === frame.id);
        return store ? (
          <StoreView
            key={frame.id}
            frame={frame}
            store={store}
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
            item={item}
            points={route.points}
            state={stateOf(focus, 'access', key)}
          />
        ) : null;
      })}
      {links.map((link) => {
        const route = laid.links.get(link.id);
        if (!route) return null;
        const storeId = entity(link.fromEntityId)?.storeId ?? '';
        return (
          <LinkView
            key={link.id}
            link={link}
            points={route.points}
            {...(route.label ? { labelAt: route.label } : {})}
            present={
              link.in.includes(chosen[storeId] ?? '') ||
              !entity(link.fromEntityId)?.describedIn.includes(chosen[storeId] ?? '')
            }
            state={hoveredLinks.includes(link) ? 'selected' : stateOf(focus, 'links', link.id)}
          />
        );
      })}
      {[...laid.tables.values()].map((table) => {
        const storeId = entity(table.id)?.storeId ?? '';
        return (
          <TableView
            key={table.id}
            table={table}
            snapshotId={chosen[storeId] ?? ''}
            state={stateOf(focus, 'tables', table.id)}
            flashField={flash?.entityId === table.id ? flash.field : undefined}
            linkedRows={linkedRows}
            onSelect={() => onSelect({ type: 'entity', id: table.id })}
            onHover={(field) =>
              setHovered(field === undefined ? undefined : { entityId: table.id, field })
            }
          />
        );
      })}
      {[...laid.pills].map(([id, box]) => (
        <PillView
          key={id}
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
  frame,
  store,
  chosen,
  onChoose,
  onSelect,
}: {
  frame: PlacedFrame;
  store: StoreFacts;
  chosen: string;
  onChoose(snapshotId: string): void;
  onSelect(): void;
}) {
  const slot = slotOf(store.componentId);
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
    <g className={`store s${slot}`}>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.width}
        height={frame.height}
        rx={16}
        className="store-box"
      />
      <g
        className="store-head"
        role="button"
        tabIndex={0}
        aria-label={`${store.name}, ${store.engine}`}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
        onKeyDown={onEnter(onSelect)}
      >
        <g transform={`translate(${frame.x + 20},${frame.y + 18})`} className="store-icon">
          <KindIcon kind="data-store" size={26} />
        </g>
        <text x={frame.x + 56} y={frame.y + 36} className="store-name">
          {store.name}
        </text>
        <text x={frame.x + 56} y={frame.y + 56} className="store-meta">
          {store.engine} · {store.entities.length} tables
        </text>
      </g>
      {tabs.length > 1 ? (
        <g role="group" aria-label={`Structure of the ${store.name} from`}>
          <text x={(tabs.at(-1)?.x ?? 0) - 10} y={frame.y + 35} className="tabs-label">
            Structure from
          </text>
          {tabs.map(({ snapshot, x, width }) => (
            <g
              key={snapshot.id}
              className={`tab${snapshot.id === chosen ? ' is-on' : ''}`}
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
        <text x={frame.x + frame.width - 20} y={frame.y + 35} className="tabs-label is-single">
          <title>{store.snapshots[0]?.description}</title>
          Structure from {store.snapshots[0]?.label ?? 'nowhere'}
        </text>
      )}
    </g>
  );
}

function TableView({
  table,
  snapshotId,
  state,
  flashField,
  linkedRows,
  onSelect,
  onHover,
}: {
  table: PlacedTable;
  snapshotId: string;
  state: State;
  flashField: string | undefined;
  linkedRows: Set<string>;
  onSelect(): void;
  onHover(field: string | undefined): void;
}) {
  const facts = entity(table.id);
  if (!facts) return null;
  const described = facts.describedIn.includes(snapshotId);
  const reference = facts.describedIn[0] ?? '';
  const snapshot = facts.snapshots.find((item) => item.id === snapshotId);
  const difference = facts.differences.find((item) => item.snapshotId === snapshotId);
  const slot = slotOf(facts.storeComponentId);
  const head = TABLE.header;
  const users = facts.access;
  return (
    <g
      className={`table s${slot} is-${state}${described ? '' : ' is-absent'}`}
      data-node={table.id}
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
      <title>{facts.description}</title>
      <rect width={table.width} height={table.height} rx={9} className="table-box" />
      <path
        d={`M0,${head} V9 Q0,0 9,0 H${table.width - 9} Q${table.width},0 ${table.width},9 V${head} Z`}
        className="table-head"
      />
      <line x1={0} x2={table.width} y1={head} y2={head} className="table-rule" />
      <text x={14} y={27} className="table-name">
        {facts.namespace && <tspan className="table-ns">{facts.namespace}.</tspan>}
        <tspan>{facts.name}</tspan>
      </text>
      <g className="table-modes" transform={`translate(${table.width - 12},14)`}>
        {users.some((item) => reads(item.mode)) && (
          <g transform="translate(-22,0)" className="mode-badge is-read">
            <title>
              Read by{' '}
              {users
                .filter((item) => reads(item.mode))
                .map((item) => componentName(item.componentId))
                .join(', ')}
            </title>
            <rect width={22} height={16} rx={4} />
            <text x={11} y={12}>
              R
            </text>
          </g>
        )}
        {users.some((item) => writes(item.mode)) && (
          <g
            transform={`translate(${users.some((item) => reads(item.mode)) ? -48 : -22},0)`}
            className="mode-badge is-write"
          >
            <title>
              Written by{' '}
              {users
                .filter((item) => writes(item.mode))
                .map((item) => componentName(item.componentId))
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
          className="table-diff"
          transform={`translate(${table.width - 12 - (users.some((item) => reads(item.mode)) && users.some((item) => writes(item.mode)) ? 52 : 26) - 34},14)`}
        >
          <title>{`What the ${snapshot?.label ?? 'snapshot'} says differently:\n${difference.items.join('\n')}`}</title>
          <rect width={30} height={16} rx={4} />
          <text x={15} y={12}>
            ≠{difference.items.length}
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
            className={`row${field.primary ? ' is-key' : ''}${missing ? ' is-missing' : ''}${changed ? ' is-changed' : ''}${flashField === field.name ? ' is-flash' : ''}${lit ? ' is-linked' : ''}`}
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
                    ? `Points to ${entityName(target.entityId)}.${target.field}${target.enforced ? '' : ' (not enforced)'}`
                    : `No key or relation to ${entityName(target.entityId)}.${target.field} in the ${snapshot?.label ?? 'snapshot'}`
                  : undefined,
                missing ? `Not in the ${snapshot?.label ?? 'snapshot'}` : undefined,
              ]
                .filter(Boolean)
                .join('\n')}
            </title>
            <rect x={1} width={table.width - 2} height={TABLE.row} className="row-hit" />
            <FieldGlyph primary={field.primary} pointsTo={pointsHere} x={12} y={5} size={13} />
            <text x={32} y={16} className="row-name">
              {field.name}
            </text>
            <text x={table.width - 12} y={16} className="row-type">
              {missing ? 'missing' : `${shownType}${nullable ? '?' : ''}`}
            </text>
          </g>
        );
      })}
      {!described && snapshot && (
        <g
          className="table-absent"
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
  id,
  box,
  state,
  onSelect,
}: {
  id: string;
  box: { x: number; y: number; width: number; height: number };
  state: State;
  onSelect(): void;
}) {
  const component = model.components.get(id);
  const used = componentAccess(id);
  const written = used.filter((item) => writes(item.mode)).length;
  const read = used.filter((item) => reads(item.mode)).length;
  const summary = [written ? `writes ${written}` : '', read ? `reads ${read}` : '']
    .filter(Boolean)
    .join(', ');
  return (
    <g
      className={`pill s${slotOf(id)} is-${state}`}
      data-node={id}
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
      <title>{component?.purpose}</title>
      <rect width={PILL.width} height={PILL.height} rx={PILL.height / 2} className="pill-box" />
      <g transform="translate(14,12)" className="pill-icon">
        <KindIcon kind={component?.kind ?? 'service'} size={22} />
      </g>
      <text x={46} y={20} className="pill-name">
        {component?.name ?? id}
      </text>
      <text x={46} y={36} className="pill-meta">
        {summary} {summary && (written + read === 1 ? 'table' : 'tables')}
      </text>
    </g>
  );
}

function AccessView({ item, points, state }: { item: AccessFacts; points: Point[]; state: State }) {
  return (
    <g className={`access is-${item.mode} is-${state}`}>
      <title>
        {`${componentName(item.componentId)} ${modeText(item.mode)} ${entityName(item.entityId)}\n${item.interactions.map((interaction) => `${interaction.name} (${interaction.protocol})`).join('\n')}`}
      </title>
      <path
        d={roundedPath(points, 10)}
        {...(writes(item.mode) ? { markerEnd: 'url(#arrow-write)' } : {})}
        {...(reads(item.mode) ? { markerStart: 'url(#arrow-read)' } : {})}
      />
    </g>
  );
}

/** Crow's foot ends: one bar for one, a foot for many; the referenced end always shows one. */
function LinkView({
  link,
  points,
  labelAt,
  present,
  state,
}: {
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
      className={`link${link.enforced ? ' is-key' : ' is-relation'}${present ? '' : ' is-missing'} is-${state}`}
    >
      <title>
        {`${entityName(link.fromEntityId)}.${link.fromFields.join(', ')} → ${entityName(link.toEntityId)}.${link.toFields.join(', ')}\n${link.enforced ? 'Foreign key' : `Relation, ${link.basis}, not enforced`} · ${link.cardinality.replaceAll('-', ' ')}${link.description ? `\n${link.description}` : ''}${present ? '' : '\nNot in the chosen snapshot'}`}
      </title>
      <path d={roundedPath(points, 8)} className="link-line" />
      <path d={roundedPath(points, 8)} className="link-hit" />
      <path d={glyphs} className="link-glyph" />
      {label && (
        <text
          x={labelAt?.x ?? (middle.x + middleBefore.x) / 2 + (middle.x === middleBefore.x ? 8 : 0)}
          y={labelAt?.y ?? (middle.y + middleBefore.y) / 2 - (middle.x === middleBefore.x ? 0 : 6)}
          className="link-label"
        >
          {label}
        </text>
      )}
    </g>
  );
}

function Legend() {
  return (
    <details className="legend">
      <summary>Legend</summary>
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
          <svg width="40" height="14" aria-hidden="true" className="legend-link">
            <path d="M2,7 H38 M8,1 V13 M12,1 V13 M26,7 L38,1 M26,7 L38,13 M24,1 V13" />
          </svg>
          One to many, by a foreign key
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="legend-link is-relation">
            <path d="M2,7 H38" />
          </svg>
          Relation that nothing enforces
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="legend-access is-write">
            <path d="M2,7 H32 M30,2 L38,7 L30,12" />
          </svg>
          Writes into the table
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="legend-access is-read">
            <path d="M8,7 H38 M10,2 L2,7 L10,12" />
          </svg>
          Reads from the table
        </li>
        <li>
          <span className="legend-text">
            <s>field</s>
          </span>
          Missing in the chosen snapshot
        </li>
        <li>
          <span className="legend-text">≠3</span>
          Differs from the first snapshot (hover for what)
        </li>
        <li>
          <span className="legend-text">uuid?</span>
          Can be null
        </li>
      </ul>
    </details>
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
