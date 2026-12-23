import { readsData, writesData, type EntityFacts, type LinkFacts } from '@domain-map/core';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { KindIcon } from '../../diagram/kinds.tsx';
import type { Box, Point } from '../../diagram/paths.ts';
import { registerController } from '../../diagram/registry.ts';
import { usePanZoom } from '../../diagram/usePanZoom.ts';
import { crowFoot } from '../crowfoot.ts';
import { DataDetails, FieldGlyph } from '../DataDetails.tsx';
import { DataSearch } from '../DataSearch.tsx';
import type { DataRendererProps, DataSelection } from '../renderer.ts';
import { dataSelectionFor, modeLetters, modeText, useDataScope, type DataScope } from '../scope.ts';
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
import { Bubble } from '../../diagram/Bubble.tsx';
import { Hint } from '../../components/Hint.tsx';

interface Spot {
  x: number;
  y: number;
  opacity: number;
}

export default function Focus({ page, selection, selectionHref, onSelect }: DataRendererProps) {
  const scope = useDataScope();
  const focusId = page.entityId ?? '';
  const [trail, setTrail] = useState<string[]>([focusId]);
  const [origin, setOrigin] = useState<string>();
  const [flash, setFlash] = useState<{ entityId: string; field: string }>();
  const layout = useMemo(() => layoutFocus(scope, focusId), [scope, focusId]);
  const view = usePanZoom(layout?.bounds, { maxScale: 1.1, margin: 28 });
  const canvas = useRef<HTMLDivElement>(null);

  // The tables visited, cut back when one of them is visited again.
  useEffect(() => {
    setTrail((current) => {
      if (current.at(-1) === focusId) return current;
      const index = current.indexOf(focusId);
      return index >= 0 ? current.slice(0, index + 1) : [...current, focusId];
    });
  }, [focusId]);

  const refocus = (id: string, options: { field?: string; from?: string } = {}) => {
    setFlash(options.field ? { entityId: id, field: options.field } : undefined);
    setOrigin(options.from);
    onSelect({ type: 'entity', id });
  };

  // A new focus is shown whole. The card that asked for it may be gone, which drops keyboard
  // focus to the page; it goes to the head of the new table instead.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (layout) view.fit(layout.bounds);
    if (!document.activeElement || document.activeElement === document.body) {
      view.svg.current
        ?.querySelector<SVGElement>('.fx-center [role="button"]')
        ?.focus({ preventScroll: true });
    }
  }, [layout]);

  // Lets the journeys bring an item into view.
  useEffect(() => {
    const element = canvas.current;
    if (!element || !layout) return undefined;
    return registerController(element, {
      reveal: (item) => {
        const [type, id] = item.split(':');
        const box: Box | undefined =
          type === 'entity'
            ? id === layout.entityId
              ? layout.center
              : layout.neighbors.find((neighbor) => neighbor.entityId === id)
            : layout.users.find((user) => user.access.componentId === id);
        if (box) view.fit(box, false);
      },
    });
  });

  const previous = trail.at(-2);
  return (
    <div className="fx-view">
      <div className="data-toolbar">
        <button
          type="button"
          className="secondary"
          disabled={previous === undefined}
          onClick={() => previous !== undefined && refocus(previous)}
        >
          {'←'} Back
        </button>
        <nav className="fx-crumbs" aria-label="Tables you have been to">
          {trail.map((id, index) => (
            <span key={`${id}-${index}`}>
              {index > 0 && <span className="muted"> {'›'} </span>}
              <a
                href={selectionHref({ type: 'entity', id })}
                aria-current={index === trail.length - 1 ? 'page' : undefined}
              >
                <code>{scope.entityName(id)}</code>
              </a>
            </span>
          ))}
        </nav>
        <label className="data-toolbar-group">
          Table
          <select
            className="fx-jump"
            value={focusId}
            onChange={(event) => refocus(event.target.value)}
          >
            {scope.stores.map((store) => (
              <optgroup key={store.id} label={store.name}>
                {store.entities.map((id) => (
                  <option key={id} value={id}>
                    {scope.qualifiedName(id)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <DataSearch onPick={(found) => refocus(found.entityId, { field: found.field ?? '' })} />
        <Hint label="How to use the drawing">
          Click a table at the side to put it in the middle.
        </Hint>
      </div>
      <div className="data-workspace">
        <div className="data-stage">
          <div className="data-canvas fx-canvas" ref={canvas}>
            <svg ref={view.svg} aria-label="One table with everything around it">
              <defs>
                {(['read', 'write'] as const).map((mode) => (
                  <marker
                    key={mode}
                    id={`fx-arrow-${mode}`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="8"
                    markerHeight="8"
                    orient="auto-start-reverse"
                  >
                    <path d="M0,0 L10,5 L0,10 Z" className={`fx-arrow-head fx-is-${mode}`} />
                  </marker>
                ))}
              </defs>
              <g ref={view.layer}>
                {layout && (
                  <Anatomy
                    scope={scope}
                    layout={layout}
                    origin={origin}
                    flash={flash}
                    selection={selection}
                    onFocus={(id) => refocus(id, { from: `table:${id}` })}
                    onSelect={(next) => {
                      setFlash(undefined);
                      onSelect(next.type === 'component' ? dataSelectionFor(scope, next.id) : next);
                    }}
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
        </div>
        <DataDetails selection={selection} selectionHref={selectionHref} />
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
    const duration = reduced || from === targets ? 0 : 650;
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
  scope,
  layout,
  origin,
  flash,
  selection,
  onFocus,
  onSelect,
}: {
  scope: DataScope;
  layout: FocusLayout;
  origin: string | undefined;
  flash: { entityId: string; field: string } | undefined;
  selection: DataSelection | undefined;
  onFocus(id: string): void;
  onSelect(selection: DataSelection): void;
}) {
  const facts = scope.entity(layout.entityId);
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
  return (
    <>
      <g opacity={lines}>
        {zones.map(({ zone, users }) => {
          const first = users[0];
          const last = users.at(-1);
          if (!first || !last) return null;
          return (
            <text
              key={zone}
              x={(first.x + last.x + last.width) / 2}
              y={first.y - 14}
              className={`fx-zone-label fx-is-${zone}`}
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
            className="fx-zone-label"
          >
            It points to
          </text>
        )}
        {right[0] && (
          <text
            x={right[0].x + CARD.width / 2}
            y={Math.min(...right.map((item) => item.y)) - 14}
            className="fx-zone-label"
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
              scope={scope}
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
          scope={scope}
          user={user}
          spot={spots.get(user.key)}
          selected={selection?.type === 'component' && selection.id === user.access.componentId}
          onSelect={() => onSelect({ type: 'component', id: user.access.componentId })}
        />
      ))}
      {layout.neighbors.map((neighbor) => (
        <NeighborCard
          key={neighbor.key}
          scope={scope}
          neighbor={neighbor}
          spot={spots.get(neighbor.key)}
          focusStore={facts.storeId}
          onFocus={() => onFocus(neighbor.entityId)}
        />
      ))}
      <CenterTable
        scope={scope}
        facts={facts}
        layout={layout}
        spot={spots.get(layout.center.key)}
        selected={selection?.type === 'entity' && selection.id === facts.id}
        flash={flash?.entityId === facts.id ? flash.field : undefined}
        hovered={hovered}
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
  scope,
  facts,
  layout,
  spot,
  selected,
  flash,
  hovered,
  onHover,
  onSelect,
}: {
  scope: DataScope;
  facts: EntityFacts;
  layout: FocusLayout;
  spot: Spot | undefined;
  selected: boolean;
  flash: string | undefined;
  hovered: string | undefined;
  onHover(field: string | undefined): void;
  onSelect(): void;
}) {
  if (!spot) return null;
  const { width, height } = layout.center;
  const slot = scope.slotOf(facts.storeComponentId);
  const snapshots = facts.snapshots.length > 1 ? facts.snapshots : [];
  const reference = facts.describedIn[0] ?? '';
  const columnX = (index: number) => width - 18 - (snapshots.length - 1 - index) * 40;
  const typeRight = snapshots.length ? columnX(0) - 26 : width - 16;
  return (
    <g
      className={`fx-center fx-s${slot}`}
      data-item={`entity:${facts.id}`}
      aria-current={selected ? 'true' : undefined}
      transform={`translate(${spot.x},${spot.y})`}
      opacity={spot.opacity}
    >
      <rect width={width} height={height} rx={12} className="fx-center-box" />
      <g
        role="button"
        tabIndex={0}
        aria-label={`Table ${facts.qualifiedName}`}
        className="fx-center-head"
        onClick={onSelect}
        onKeyDown={onEnter(onSelect)}
      >
        <path
          d={`M0,${CENTER.header} V12 Q0,0 12,0 H${width - 12} Q${width},0 ${width},12 V${CENTER.header} Z`}
          className="fx-center-band"
          data-item-target
        />
        <text x={18} y={26} className="fx-center-name" data-item-label>
          {facts.namespace && <tspan className="fx-ns">{facts.namespace}.</tspan>}
          <tspan>{facts.name}</tspan>
        </text>
        <text x={18} y={45} className="fx-center-meta">
          {facts.storeName} · {facts.engine} · {facts.fields.length} fields
        </text>
      </g>
      {snapshots.map((snapshot, index) => (
        <text key={snapshot.id} x={columnX(index)} y={-8} className="fx-snap-head">
          <title>{`${snapshot.label}: ${snapshot.note}`}</title>
          {short(snapshot.label)}
        </text>
      ))}
      {facts.fields.length === 0 && (
        <text x={18} y={CENTER.header + 18} className="fx-center-type fx-is-empty">
          No snapshot lists its fields
        </text>
      )}
      {facts.fields.map((field, index) => {
        const y = CENTER.header + index * CENTER.row;
        const lit = hovered === field.name;
        return (
          <g
            key={field.name}
            className={`fx-center-row${field.primary ? ' fx-is-key' : ''}${flash === field.name ? ' fx-is-flash' : ''}${lit ? ' fx-is-lit' : ''}`}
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
            <rect x={1} width={width - 2} height={CENTER.row} className="fx-row-hit" />
            <FieldGlyph
              primary={field.primary}
              pointsTo={field.pointsTo !== undefined}
              x={16}
              y={7}
              size={14}
            />
            <text x={40} y={18} className="fx-center-field">
              {field.name}
            </text>
            <text x={typeRight} y={18} className="fx-center-type">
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
                  className={`fx-snap fx-is-${state}`}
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
              className="fx-center-note"
            >
              <tspan x={18}>Also in the {label}:</tspan>
              {lines.map((line) => (
                <tspan key={line} x={30} dy={17} className="fx-center-note-line">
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
  scope,
  neighbor,
  spot,
  focusStore,
  onFocus,
}: {
  scope: DataScope;
  neighbor: Neighbor;
  spot: Spot | undefined;
  focusStore: string;
  onFocus(): void;
}) {
  const facts = scope.entity(neighbor.entityId);
  if (!spot || !facts) return null;
  const elsewhere = facts.storeId !== focusStore;
  return (
    <g
      className={`fx-card fx-s${scope.slotOf(facts.storeComponentId)}${elsewhere ? ' fx-is-elsewhere' : ''}`}
      data-item={`entity:${neighbor.entityId}`}
      transform={`translate(${spot.x},${spot.y})`}
      opacity={spot.opacity}
      role="button"
      tabIndex={0}
      aria-label={`Put ${facts.qualifiedName} in the middle`}
      onClick={onFocus}
      onKeyDown={onEnter(onFocus)}
    >
      {facts.description && <title>{facts.description}</title>}
      <rect width={neighbor.width} height={neighbor.height} rx={9} className="fx-card-box" />
      <path
        d={`M0,${CARD.header} V9 Q0,0 9,0 H${neighbor.width - 9} Q${neighbor.width},0 ${neighbor.width},9 V${CARD.header} Z`}
        className="fx-card-band"
      />
      <text x={12} y={22} className="fx-card-name" data-item-label>
        {facts.namespace && <tspan className="fx-ns">{facts.namespace}.</tspan>}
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
            <text x={32} y={16} className="fx-card-field">
              {name}
            </text>
            <text x={neighbor.width - 12} y={16} className="fx-card-type">
              {field?.type}
            </text>
          </g>
        );
      })}
      <text x={12} y={neighbor.height - 9} className="fx-card-foot">
        {elsewhere ? `${facts.storeName} · ` : ''}
        {facts.fields.length} fields
      </text>
    </g>
  );
}

function UserCard({
  scope,
  user,
  spot,
  selected,
  onSelect,
}: {
  scope: DataScope;
  user: User;
  spot: Spot | undefined;
  selected: boolean;
  onSelect(): void;
}) {
  if (!spot) return null;
  const component = scope.model.components.get(user.access.componentId);
  const names = user.access.interactions.map((item) => item.name).join(', ');
  return (
    <g
      className={`fx-user fx-s${scope.slotOf(user.access.componentId)}${selected ? ' fx-is-selected' : ''}`}
      data-item={`component:${user.access.componentId}`}
      aria-current={selected ? 'true' : undefined}
      transform={`translate(${spot.x},${spot.y})`}
      opacity={spot.opacity}
      role="button"
      tabIndex={0}
      aria-label={`${scope.componentName(user.access.componentId)} ${modeText(user.access.mode)} this table`}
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
      <rect width={USER.width} height={USER.height} rx={12} className="fx-user-box" />
      <g transform="translate(14,14)" className="fx-user-icon">
        <KindIcon kind={component?.kind ?? 'service'} size={22} />
      </g>
      <text x={46} y={30} className="fx-user-name" data-item-label>
        {component?.name ?? user.access.componentId}
      </text>
      <g
        transform={`translate(${USER.width - 44},16)`}
        className={`fx-user-mode fx-is-${user.access.mode}`}
      >
        <rect width={32} height={18} rx={4} />
        <text x={16} y={13}>
          {modeLetters(user.access.mode)}
        </text>
      </g>
      <text x={14} y={55} className="fx-user-sub">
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
      className={`fx-access-line fx-is-${mode}`}
      d={`M${start.x},${start.y} C${start.x},${middle} ${end.x},${middle} ${end.x},${end.y - 2}`}
      {...(writesData(mode) ? { markerEnd: 'url(#fx-arrow-write)' } : {})}
      {...(readsData(mode) ? { markerStart: 'url(#fx-arrow-read)' } : {})}
    />
  );
}

function LinkLine({
  scope,
  link,
  neighbor,
  layout,
  lit,
}: {
  scope: DataScope;
  link: LinkFacts;
  neighbor: Neighbor;
  layout: FocusLayout;
  lit: boolean;
}) {
  // The line runs from the referenced end to the referencing end.
  let start: Point;
  let end: Point;
  if (neighbor.side === 'left') {
    start = { x: neighbor.x + neighbor.width, y: cardRowY(neighbor, link.toFields[0] ?? '') };
    end = { x: layout.center.x, y: centerRowY(layout, link.fromFields[0] ?? '') };
  } else {
    start = {
      x: layout.center.x + layout.center.width,
      y: centerRowY(layout, link.toFields[0] ?? ''),
    };
    end = { x: neighbor.x, y: cardRowY(neighbor, link.fromFields[0] ?? '') };
  }
  const bend = Math.abs(end.x - start.x) / 2;
  const d = `M${start.x},${start.y} C${start.x + bend},${start.y} ${end.x - bend},${end.y} ${end.x},${end.y}`;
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
    <g className={`fx-link${link.enforced ? '' : ' fx-is-relation'}${lit ? ' fx-is-lit' : ''}`}>
      <title>
        {`${scope.qualifiedName(link.fromEntityId)}.${link.fromFields.join(', ')} → ${scope.qualifiedName(link.toEntityId)}.${link.toFields.join(', ')}\n${link.enforced ? 'Foreign key' : `Relation, ${link.basis}, not enforced`} · ${link.cardinality.replaceAll('-', ' ')}${link.description ? `\n${link.description}` : ''}`}
      </title>
      <path d={d} className="fx-link-path" />
      <path d={glyphs} className="fx-link-glyph" />
      {label && (
        <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 8} className="fx-link-label">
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
          <svg width="40" height="14" aria-hidden="true" className="fx-legend-link">
            <path d="M2,7 H38 M8,1 V13 M12,1 V13 M26,7 L38,1 M26,7 L38,13 M24,1 V13" />
          </svg>
          One to many
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="fx-legend-link fx-is-relation">
            <path d="M2,7 H38" />
          </svg>
          Not enforced
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="fx-legend-access fx-is-write">
            <path d="M2,7 H32 M30,2 L38,7 L30,12" />
          </svg>
          Writes
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="fx-legend-access fx-is-read">
            <path d="M8,7 H38 M10,2 L2,7 L10,12" />
          </svg>
          Reads
        </li>
        <li>
          <svg width="40" height="14" aria-hidden="true" className="fx-legend-snap">
            <circle cx="8" cy="7" r="5" className="fx-snap-dot" />
            <circle cx="22" cy="7" r="5" className="fx-snap-dot fx-is-missing" />
            <circle cx="36" cy="7" r="4" className="fx-snap-dot fx-is-changed" />
          </svg>
          In a snapshot · missing · different
        </li>
      </ul>
    </Bubble>
  );
}
