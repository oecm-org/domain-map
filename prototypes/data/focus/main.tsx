import { StrictMode, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { model, slotOf } from '../../shared/data.ts';
import { crowFoot } from '../../shared/crowfoot.ts';
import {
  DataDetails,
  dataSelectionFor,
  FieldGlyph,
  type DataSelection,
} from '../../shared/DataDetails.tsx';
import { DataSearch } from '../../shared/DataSearch.tsx';
import {
  componentName,
  entity,
  modeLetters,
  modeText,
  qualifiedName,
  reads,
  stores,
  writes,
  type EntityFacts,
  type LinkFacts,
} from '../../shared/entities.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import type { Point } from '../../shared/paths.ts';
import { usePanZoom } from '../../shared/usePanZoom.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/data.css';
import './focus.css';
import {
  CARD,
  CENTER,
  cardRowY,
  centerRowY,
  layoutFocus,
  USER,
  type FocusLayout,
  type Neighbor,
  type User,
} from './layout.ts';

const START = 'transfers-table';

interface Spot {
  x: number;
  y: number;
  opacity: number;
}

function App() {
  const [trail, setTrail] = useState<string[]>([START]);
  const focusId = trail.at(-1) ?? START;
  const [origin, setOrigin] = useState<string>();
  const [selection, setSelection] = useState<DataSelection>({ type: 'entity', id: START });
  const [flash, setFlash] = useState<{ entityId: string; field: string }>();
  const layout = useMemo(() => layoutFocus(focusId), [focusId]);
  const view = usePanZoom(layout?.bounds, { maxScale: 1.1, margin: 28 });

  const refocus = (id: string, field?: string) => {
    setSelection({ type: 'entity', id });
    setFlash(field ? { entityId: id, field } : undefined);
    if (id === focusId) {
      // No new layout follows, so the head of the table takes the focus the search had.
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) {
          view.svg.current
            ?.querySelector<SVGElement>('.center [role="button"]')
            ?.focus({ preventScroll: true });
        }
      });
      return;
    }
    setOrigin(`table:${id}`);
    const index = trail.indexOf(id);
    setTrail(index >= 0 ? trail.slice(0, index + 1) : [...trail, id]);
  };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (layout) view.fit(layout.bounds);
    // A new focus is shown whole.
    // The card or button that asked for it may be gone, which drops keyboard focus to the
    // page; it goes to the head of the new table instead.
    if (!document.activeElement || document.activeElement === document.body) {
      view.svg.current
        ?.querySelector<SVGElement>('.center [role="button"]')
        ?.focus({ preventScroll: true });
    }
  }, [layout]);

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <button
          type="button"
          className="back"
          disabled={trail.length < 2}
          onClick={() => {
            const previous = trail.at(-2);
            if (previous) {
              setOrigin(`table:${previous}`);
              setTrail(trail.slice(0, -1));
              setSelection({ type: 'entity', id: previous });
              setFlash(undefined);
            }
          }}
        >
          ← Back
        </button>
        <nav className="crumbs" aria-label="Tables you have been to">
          {trail.map((id, index) => (
            <span key={`${id}-${index}`}>
              {index > 0 && <span className="muted"> › </span>}
              <button
                type="button"
                aria-current={index === trail.length - 1 ? 'page' : undefined}
                onClick={() => refocus(id)}
              >
                <code>{entity(id)?.name ?? id}</code>
              </button>
            </span>
          ))}
        </nav>
        <label className="topbar-group">
          Table
          <select
            className="jump"
            value={focusId}
            onChange={(event) => refocus(event.target.value)}
          >
            {stores.map((store) => (
              <optgroup key={store.id} label={store.name}>
                {store.entities.map((id) => (
                  <option key={id} value={id}>
                    {qualifiedName(id)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <DataSearch onPick={(found) => refocus(found.entityId, found.field)} />
        <span className="hint">Click a table at the side to put it in the middle.</span>
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="canvas focus-canvas">
            <svg ref={view.svg} aria-label="One table with everything around it">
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
              <g ref={view.layer}>
                {layout && (
                  <Anatomy
                    layout={layout}
                    origin={origin}
                    flash={flash}
                    selection={selection}
                    onFocus={refocus}
                    onSelect={(next) => {
                      setFlash(undefined);
                      setSelection(next);
                    }}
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
            if (next.type === 'entity') refocus(next.id);
            else setSelection(next.type === 'component' ? dataSelectionFor(next.id) : next);
          }}
          actions={
            selection.type === 'entity' && selection.id !== focusId
              ? [{ label: 'Put it in the middle', run: () => refocus(selection.id) }]
              : undefined
          }
        />
      </div>
    </div>
  );
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Every box at time t on its way from `from` to its target; newcomers grow out of the origin. */
function between(
  from: Map<string, Spot>,
  targets: Map<string, Spot>,
  origin: string | undefined,
  t: number,
): Map<string, Spot> {
  const seed = (origin ? from.get(origin) : undefined) ?? { x: 0, y: 0, opacity: 0 };
  const e = ease(t);
  const next = new Map<string, Spot>();
  for (const [key, target] of targets) {
    const source = from.get(key) ?? { x: seed.x, y: seed.y, opacity: 0 };
    next.set(key, {
      x: source.x + (target.x - source.x) * e,
      y: source.y + (target.y - source.y) * e,
      opacity: source.opacity + (1 - source.opacity) * e,
    });
  }
  return next;
}

/** Moves every box from where it was to where it belongs; newcomers grow out of the origin. */
function useTween(layout: FocusLayout, origin: string | undefined) {
  const targets = useMemo(() => {
    const map = new Map<string, Spot>();
    map.set(layout.center.key, { x: layout.center.x, y: layout.center.y, opacity: 1 });
    for (const item of [...layout.neighbors, ...layout.users]) {
      map.set(item.key, { x: item.x, y: item.y, opacity: 1 });
    }
    return map;
  }, [layout]);
  const [frame, setFrame] = useState({ targets, spots: targets, progress: 1 });
  const current = useRef(frame.spots);
  useEffect(() => {
    const from = current.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 0 : 650;
    const start = performance.now();
    let handle = 0;
    const tick = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const next = between(from, targets, origin, t);
      current.current = next;
      setFrame({ targets, spots: next, progress: t });
      if (t < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [targets, origin]);
  // Until the first tick, a new layout is drawn as its move starts: every box where it was
  // and no lines, rather than the last frame of the old layout.
  if (frame.targets !== targets) {
    return { spots: between(current.current, targets, origin, 0), progress: 0 };
  }
  return frame;
}

function onEnter(run: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      run();
    }
  };
}

function Anatomy({
  layout,
  origin,
  flash,
  selection,
  onFocus,
  onSelect,
}: {
  layout: FocusLayout;
  origin: string | undefined;
  flash: { entityId: string; field: string } | undefined;
  selection: DataSelection;
  onFocus(id: string, field?: string): void;
  onSelect(selection: DataSelection): void;
}) {
  const facts = entity(layout.entityId);
  const { spots, progress } = useTween(layout, origin);
  const [hovered, setHovered] = useState<string>();
  if (!facts) return null;
  // Lines appear once the boxes have arrived.
  const lines = Math.max(0, (progress - 0.75) / 0.25);
  const zones = (['write', 'read-write', 'read'] as const)
    .map((zone) => ({ zone, users: layout.users.filter((user) => user.zone === zone) }))
    .filter((item) => item.users.length > 0);
  const left = layout.neighbors.filter((item) => item.side === 'left');
  const right = layout.neighbors.filter((item) => item.side === 'right');
  const top = layout.center.y;
  return (
    <>
      <g style={{ opacity: lines }}>
        {zones.map(({ zone, users }) => {
          const first = users[0];
          const last = users.at(-1);
          if (!first || !last) return null;
          return (
            <text
              key={zone}
              x={(first.x + last.x + last.width) / 2}
              y={first.y - 14}
              className={`zone-label is-${zone}`}
            >
              {zone === 'write'
                ? 'Writes it'
                : zone === 'read'
                  ? 'Reads it'
                  : 'Reads and writes it'}
            </text>
          );
        })}
        {left[0] && (
          <text
            x={left[0].x + CARD.width / 2}
            y={Math.min(...left.map((item) => item.y)) - 14}
            className="zone-label"
          >
            It points to
          </text>
        )}
        {right[0] && (
          <text
            x={right[0].x + CARD.width / 2}
            y={Math.min(...right.map((item) => item.y)) - 14}
            className="zone-label"
          >
            Points to it
          </text>
        )}
        {layout.users.map((user, index) => (
          <AccessLine key={user.key} user={user} layout={layout} index={index} />
        ))}
        {layout.neighbors.flatMap((neighbor) =>
          neighbor.links.map((link) => (
            <LinkLine
              key={link.id}
              link={link}
              neighbor={neighbor}
              layout={layout}
              lit={
                hovered !== undefined &&
                (link.fromEntityId === layout.entityId ? link.fromFields : link.toFields).includes(
                  hovered,
                )
              }
            />
          )),
        )}
      </g>
      {layout.users.map((user) => (
        <UserCard
          key={user.key}
          user={user}
          spot={spots.get(user.key)}
          selected={selection.type === 'component' && selection.id === user.access.componentId}
          onSelect={() => onSelect({ type: 'component', id: user.access.componentId })}
        />
      ))}
      {layout.neighbors.map((neighbor) => (
        <NeighborCard
          key={neighbor.key}
          neighbor={neighbor}
          spot={spots.get(neighbor.key)}
          focusStore={facts.storeId}
          onFocus={() => onFocus(neighbor.entityId)}
        />
      ))}
      <CenterTable
        facts={facts}
        layout={layout}
        spot={spots.get(layout.center.key)}
        flash={flash?.entityId === facts.id ? flash.field : undefined}
        hovered={hovered}
        top={top}
        onHover={setHovered}
        onSelect={() => onSelect({ type: 'entity', id: facts.id })}
      />
    </>
  );
}

function short(label: string): string {
  if (label === 'Migrations') return 'MIG';
  if (label === 'Documentation') return 'DOC';
  if (label.endsWith('export')) return label.slice(0, 4).toUpperCase();
  return label.slice(0, 3).toUpperCase();
}

function CenterTable({
  facts,
  layout,
  spot,
  flash,
  hovered,
  onHover,
  onSelect,
}: {
  facts: EntityFacts;
  layout: FocusLayout;
  spot: Spot | undefined;
  flash: string | undefined;
  hovered: string | undefined;
  top: number;
  onHover(field: string | undefined): void;
  onSelect(): void;
}) {
  if (!spot) return null;
  const { width, height } = layout.center;
  const slot = slotOf(facts.storeComponentId);
  const snapshots = facts.snapshots.length > 1 ? facts.snapshots : [];
  const reference = facts.describedIn[0] ?? '';
  const columnX = (index: number) => width - 18 - (snapshots.length - 1 - index) * 40;
  const typeRight = snapshots.length ? columnX(0) - 26 : width - 16;
  return (
    <g
      className={`center s${slot}`}
      data-node={facts.id}
      transform={`translate(${spot.x},${spot.y})`}
      style={{ opacity: spot.opacity }}
    >
      <rect width={width} height={height} rx={12} className="center-box" />
      <g
        role="button"
        tabIndex={0}
        aria-label={`Table ${facts.qualifiedName}`}
        className="center-head"
        onClick={onSelect}
        onKeyDown={onEnter(onSelect)}
      >
        <path
          d={`M0,${CENTER.header} V12 Q0,0 12,0 H${width - 12} Q${width},0 ${width},12 V${CENTER.header} Z`}
          className="center-band"
        />
        <text x={18} y={26} className="center-name">
          {facts.namespace && <tspan className="center-ns">{facts.namespace}.</tspan>}
          <tspan>{facts.name}</tspan>
        </text>
        <text x={18} y={45} className="center-meta">
          {facts.storeName} · {facts.engine} · {facts.fields.length} fields
        </text>
      </g>
      {snapshots.map((snapshot, index) => (
        <text key={snapshot.id} x={columnX(index)} y={-8} className="snap-head">
          <title>{`${snapshot.label}: ${snapshot.note}`}</title>
          {short(snapshot.label)}
        </text>
      ))}
      {facts.fields.map((field, index) => {
        const y = CENTER.header + index * CENTER.row;
        const lit = hovered === field.name;
        return (
          <g
            key={field.name}
            className={`center-row${field.primary ? ' is-key' : ''}${flash === field.name ? ' is-flash' : ''}${lit ? ' is-lit' : ''}`}
            transform={`translate(0,${y})`}
            onMouseEnter={() => onHover(field.name)}
            onMouseLeave={() => onHover(undefined)}
          >
            <title>
              {[
                `${field.name}: ${field.type}${field.nullable ? ', can be null' : ', not null'}`,
                field.description,
              ]
                .filter(Boolean)
                .join('\n')}
            </title>
            <rect x={1} width={width - 2} height={CENTER.row} className="row-hit" />
            <FieldGlyph
              primary={field.primary}
              pointsTo={field.pointsTo !== undefined}
              x={16}
              y={7}
              size={14}
            />
            <text x={40} y={18} className="center-field">
              {field.name}
            </text>
            <text x={typeRight} y={18} className="center-type">
              {field.type}
              {field.nullable ? '?' : ''}
            </text>
            {snapshots.map((snapshot, column) => {
              const described = facts.describedIn.includes(snapshot.id);
              const here = field.in[snapshot.id];
              const changed =
                here &&
                snapshot.id !== reference &&
                field.differences.some((item) => item.snapshotId === snapshot.id);
              const state =
                !described || !facts.fieldsListedIn.includes(snapshot.id)
                  ? 'absent'
                  : !here
                    ? 'missing'
                    : changed
                      ? 'changed'
                      : 'present';
              return (
                <g
                  key={snapshot.id}
                  transform={`translate(${columnX(column)},${CENTER.row / 2})`}
                  className={`snap is-${state}`}
                >
                  <title>
                    {state === 'absent'
                      ? described
                        ? `The ${snapshot.label} does not list this table's fields`
                        : `The ${snapshot.label} does not describe this table`
                      : state === 'missing'
                        ? `Missing in the ${snapshot.label}`
                        : state === 'changed'
                          ? `${snapshot.label}: ${field.differences.find((item) => item.snapshotId === snapshot.id)?.text ?? ''}`
                          : `In the ${snapshot.label}`}
                  </title>
                  {state === 'absent' ? <path d="M-5,0 H5" /> : <circle r={5} />}
                </g>
              );
            })}
          </g>
        );
      })}
      {facts.differences
        .filter((item) => item.items.some((text) => !text.includes(' field ')))
        .map((item, index) => {
          const label = facts.snapshots.find((snapshot) => snapshot.id === item.snapshotId)?.label;
          const lines = item.items.filter((text) => !text.includes(' field '));
          return (
            <text
              key={item.snapshotId}
              x={18}
              y={height + 24 + index * (lines.length + 1) * 17}
              className="center-note"
            >
              <tspan x={18}>Also in the {label}:</tspan>
              {lines.map((line) => (
                <tspan key={line} x={30} dy={17} className="center-note-line">
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
    </g>
  );
}

function NeighborCard({
  neighbor,
  spot,
  focusStore,
  onFocus,
}: {
  neighbor: Neighbor;
  spot: Spot | undefined;
  focusStore: string;
  onFocus(): void;
}) {
  const facts = entity(neighbor.entityId);
  if (!spot || !facts) return null;
  const elsewhere = facts.storeId !== focusStore;
  return (
    <g
      className={`card s${slotOf(facts.storeComponentId)}${elsewhere ? ' is-elsewhere' : ''}`}
      data-node={neighbor.entityId}
      transform={`translate(${spot.x},${spot.y})`}
      style={{ opacity: spot.opacity }}
      role="button"
      tabIndex={0}
      aria-label={`Put ${facts.qualifiedName} in the middle`}
      onClick={onFocus}
      onKeyDown={onEnter(onFocus)}
    >
      <title>{facts.description}</title>
      <rect width={neighbor.width} height={neighbor.height} rx={9} className="card-box" />
      <path
        d={`M0,${CARD.header} V9 Q0,0 9,0 H${neighbor.width - 9} Q${neighbor.width},0 ${neighbor.width},9 V${CARD.header} Z`}
        className="card-band"
      />
      <text x={12} y={22} className="card-name">
        {facts.namespace && <tspan className="center-ns">{facts.namespace}.</tspan>}
        <tspan>{facts.name}</tspan>
      </text>
      {neighbor.rows.map((name, index) => {
        const field = facts.fields.find((item) => item.name === name);
        return (
          <g key={name} transform={`translate(0,${CARD.header + index * CARD.row})`}>
            <FieldGlyph
              primary={field?.primary ?? false}
              pointsTo={field?.pointsTo !== undefined}
              x={12}
              y={5}
              size={13}
            />
            <text x={32} y={16} className="card-field">
              {name}
            </text>
            <text x={neighbor.width - 12} y={16} className="card-type">
              {field?.type}
            </text>
          </g>
        );
      })}
      <text x={12} y={neighbor.height - 9} className="card-foot">
        {elsewhere ? `${facts.storeName} · ` : ''}
        {facts.fields.length} fields
      </text>
    </g>
  );
}

function UserCard({
  user,
  spot,
  selected,
  onSelect,
}: {
  user: User;
  spot: Spot | undefined;
  selected: boolean;
  onSelect(): void;
}) {
  if (!spot) return null;
  const component = model.components.get(user.access.componentId);
  const names = user.access.interactions.map((item) => item.name).join(', ');
  return (
    <g
      className={`user s${slotOf(user.access.componentId)} is-${user.access.mode}${selected ? ' is-selected' : ''}`}
      data-node={user.access.componentId}
      transform={`translate(${spot.x},${spot.y})`}
      style={{ opacity: spot.opacity }}
      role="button"
      tabIndex={0}
      aria-label={`${componentName(user.access.componentId)} ${modeText(user.access.mode)} this table`}
      onClick={onSelect}
      onKeyDown={onEnter(onSelect)}
    >
      <title>
        {[
          ...user.access.interactions.map(
            (item) => `${item.name} (${item.protocol}, ${modeText(item.mode)})`,
          ),
          ...user.access.flows.map(
            (flow) => `In ${flow.name}${flow.via ? ` through ${flow.via}` : ''}`,
          ),
        ].join('\n')}
      </title>
      <rect width={USER.width} height={USER.height} rx={12} className="user-box" />
      <g transform="translate(14,14)" className="user-icon">
        <KindIcon kind={component?.kind ?? 'service'} size={22} />
      </g>
      <text x={46} y={30} className="user-name">
        {component?.name ?? user.access.componentId}
      </text>
      <g
        transform={`translate(${USER.width - 44},16)`}
        className={`user-mode is-${user.access.mode}`}
      >
        <rect width={32} height={18} rx={4} />
        <text x={16} y={13}>
          {modeLetters(user.access.mode)}
        </text>
      </g>
      <text x={14} y={55} className="user-sub">
        {names.length > 30 ? `${names.slice(0, 29)}…` : names}
        {user.access.flows.length > 0 ? ` · ${user.access.flows.length} flows` : ''}
      </text>
    </g>
  );
}

function AccessLine({ user, layout, index }: { user: User; layout: FocusLayout; index: number }) {
  const count = layout.users.length;
  const { center } = layout;
  const spread = count > 1 ? (center.width - 120) / (count - 1) : 0;
  const end = { x: center.x + (count > 1 ? 60 + index * spread : center.width / 2), y: center.y };
  const start = { x: user.x + user.width / 2, y: user.y + user.height };
  const middle = (start.y + end.y) / 2;
  const mode = user.access.mode;
  return (
    <path
      className={`access-line is-${mode}`}
      d={`M${start.x},${start.y} C${start.x},${middle} ${end.x},${middle} ${end.x},${end.y - 2}`}
      {...(writes(mode) ? { markerEnd: 'url(#arrow-write)' } : {})}
      {...(reads(mode) ? { markerStart: 'url(#arrow-read)' } : {})}
    />
  );
}

function LinkLine({
  link,
  neighbor,
  layout,
  lit,
}: {
  link: LinkFacts;
  neighbor: Neighbor;
  layout: FocusLayout;
  lit: boolean;
}) {
  // The line runs from the referenced end to the referencing end.
  let start: Point;
  let end: Point;
  let out: number;
  if (neighbor.side === 'left') {
    start = { x: neighbor.x + neighbor.width, y: cardRowY(neighbor, link.toFields[0] ?? '') };
    end = { x: layout.center.x, y: centerRowY(layout, link.fromFields[0] ?? '') };
    out = 1;
  } else {
    start = {
      x: layout.center.x + layout.center.width,
      y: centerRowY(layout, link.toFields[0] ?? ''),
    };
    end = { x: neighbor.x, y: cardRowY(neighbor, link.fromFields[0] ?? '') };
    out = 1;
  }
  const bend = Math.abs(end.x - start.x) / 2;
  const d = `M${start.x},${start.y} C${start.x + out * bend},${start.y} ${end.x - out * bend},${end.y} ${end.x},${end.y}`;
  const glyphs = crowFoot(
    start,
    { x: start.x + 10, y: start.y },
    { x: end.x - 10, y: end.y },
    end,
    link.cardinality,
  );
  const label = link.enforced
    ? undefined
    : `${link.basis}${link.crossStore ? ' · across databases' : ''}`;
  return (
    <g className={`link-line${link.enforced ? '' : ' is-relation'}${lit ? ' is-lit' : ''}`}>
      <title>
        {`${qualifiedName(link.fromEntityId)}.${link.fromFields.join(', ')} → ${qualifiedName(link.toEntityId)}.${link.toFields.join(', ')}\n${link.enforced ? 'Foreign key' : `Relation, ${link.basis}, not enforced`} · ${link.cardinality.replaceAll('-', ' ')}${link.description ? `\n${link.description}` : ''}`}
      </title>
      <path d={d} className="link-path" />
      <path d={glyphs} className="link-glyph" />
      {label && (
        <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 8} className="link-label">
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
          <svg width="40" height="14" aria-hidden="true" className="legend-snap">
            <circle cx="8" cy="7" r="5" className="snap-dot" />
            <circle cx="22" cy="7" r="5" className="snap-dot is-missing" />
            <circle cx="36" cy="7" r="4" className="snap-dot is-changed" />
          </svg>
          In a snapshot · missing · different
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
