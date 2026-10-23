import { componentLabel, targetLabel, type DatasetModel } from '@domain-map/core';
import { Handle, Position, useStore, type Node, type NodeProps } from '@xyflow/react';
import { createContext, useContext, useMemo } from 'react';
import { lifecycleOf } from '../../components/LifecycleBadge.tsx';
import { useFilterContext } from '../../app/filters.ts';
import { presenceText } from '../../components/Presence.tsx';
import { kindInfo, KindIcon } from '../kinds.tsx';
import type { MapRegion, MapSystem } from './layout.ts';
import { PlaceTags } from './place.tsx';

/** Zoomed out: regions. In between: components. Zoomed in: what each component offers. */
export const LEVELS = [
  { name: 'Domains', zoom: 0.42 },
  { name: 'Components', zoom: 0.8 },
  { name: 'Details', zoom: 1.35 },
] as const;

/** The zoom where the components appear, and where their details appear. */
export const LEVEL_STEPS = [0.62, 1.1] as const;
/**
 * Zooming out, the components and their details give way only below these, so that zooming out
 * a little to see more of them does not lose them.
 */
export const LEVEL_RETURNS = [0.48, 0.95] as const;

export type Level = 0 | 1 | 2;

/** The level at a zoom, for a map that has no level yet. */
export function levelOf(zoom: number): Level {
  return zoom < LEVEL_STEPS[0] ? 0 : zoom < LEVEL_STEPS[1] ? 1 : 2;
}

/**
 * The level at a zoom, coming from the level shown: a deeper level appears where the zoom
 * passes its step and gives way only below its return, a little further out.
 */
export function nextLevel(current: Level | undefined, zoom: number): Level {
  if (current === undefined) return levelOf(zoom);
  let level: number = current;
  while (level < 2 && zoom >= (LEVEL_STEPS[level] ?? Infinity)) level += 1;
  while (level > 0 && zoom < (LEVEL_RETURNS[level - 1] ?? 0)) level -= 1;
  return level as Level;
}

/** Lit stands out, a hint previews lightly, dim steps back; dimmed cards stay clickable. */
export type Emphasis = 'normal' | 'lit' | 'hint' | 'dim';

/** What the cards and regions of a map share: the dataset and what they can do. */
export interface MapActions {
  model: DatasetModel;
  selectCard(id: string): void;
  /** Opens a component's page; cards open it on a double click when this is given. */
  openCard?(id: string): void;
  /** The pointer or the keyboard focus is on a card, or on none. */
  hoverCard(id: string | undefined): void;
  /** The keyboard focus is on a region, or on none. */
  hoverRegion(id: string | undefined): void;
  zoomToRegion(id: string): void;
  /** Opens a domain; regions offer it only when it is given. */
  openRegion?(id: string): void;
  /** Selects a domain; given, a region's name selects it instead of opening it. */
  selectRegion?(id: string): void;
  /** Selects a system; given, the name of its frame selects it. */
  selectSystem?(id: string): void;
  /** Opens a system's page, on a double click on the name of its frame. */
  openSystem?(id: string): void;
}

export const MapActionsContext = createContext<MapActions | undefined>(undefined);

function useMapActions(): MapActions {
  const actions = useContext(MapActionsContext);
  if (!actions) throw new Error('Map actions are missing');
  return actions;
}

export type RegionNode = Node<
  {
    region: MapRegion;
    slot: number;
    shown: readonly string[];
    emphasis: Emphasis;
    /** The region the page has selected. */
    selected?: boolean;
    /** What the region holds of the selection, said on it when zoomed out. */
    note?: string;
    /**
     * How much the region says when zoomed out: 1 its name and how many components, 2 also its
     * description and their kinds. Every region of a map says the same.
     */
    room?: 1 | 2;
  },
  'map-region'
>;

export type SystemNode = Node<
  {
    frame: MapSystem;
    slot: number;
    emphasis: Emphasis;
    /** The system the page has selected. */
    selected?: boolean;
  },
  'map-system'
>;

/**
 * The frame of a system around its cards, with its name at the top: the name selects the system,
 * or opens its page where the map cannot select, and opens it on a double click. The rest of the
 * frame lets clicks through to the map.
 */
export function SystemView({ data }: NodeProps<SystemNode>) {
  const actions = useMapActions();
  const { frame, slot, emphasis, selected } = data;
  const select = actions.selectSystem;
  const open = actions.openSystem;
  return (
    <div
      className={`map-system map-slot-${slot} map-is-${emphasis}${selected ? ' map-system-selected' : ''}`}
      data-system-id={frame.systemId}
    >
      {select || open ? (
        <button
          type="button"
          className="map-system-title"
          title={
            select
              ? `Select ${frame.name}${open ? '; double-click to open it' : ''}`
              : `Open ${frame.name}`
          }
          onClick={() => (select ?? open)?.(frame.systemId)}
          {...(select && open ? { onDoubleClick: () => open(frame.systemId) } : {})}
        >
          <SystemIcon />
          {frame.name}
        </button>
      ) : (
        <span className="map-system-title">
          <SystemIcon />
          {frame.name}
        </span>
      )}
    </div>
  );
}

/** A system: a few parts inside one frame. */
export function SystemIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" strokeDasharray="3 2.4" />
      <rect x="7" y="7" width="4" height="4" rx="1" />
      <rect x="13" y="7" width="4" height="4" rx="1" />
      <rect x="7" y="13" width="10" height="4" rx="1" />
    </svg>
  );
}

export type CardNode = Node<
  {
    componentId: string;
    slot: number;
    emphasis: Emphasis;
    /** The card a page is about, or where something happens now. */
    active: boolean;
    /** Drawn only as surroundings, outside what the page is about. */
    outside?: boolean;
    /** Short marks such as step numbers. */
    marks?: readonly string[];
  },
  'map-card'
>;

/**
 * A region: zoomed out, a button with its name, description and counts that selects it, or zooms
 * to it where the page cannot select, and zooms to it on a double click; zoomed in, a name above
 * its cards that selects or opens the domain.
 */
export function RegionView({ data }: NodeProps<RegionNode>) {
  const actions = useMapActions();
  const { model } = actions;
  const { region, slot, shown, emphasis, selected, note } = data;
  const stats = useMemo(() => kindCounts(model, shown), [model, shown]);
  const select = region.domain ? actions.selectRegion : undefined;
  const open = region.domain ? (actions.selectRegion ?? actions.openRegion) : undefined;
  // Zoomed out, a region says its name and how many components, and its description and their
  // kinds when every region of the map has room for them.
  const room = data.room ?? 1;
  return (
    <div
      className={`map-region map-slot-${slot} map-is-${emphasis}${selected ? ' map-region-selected' : ''}${note ? ' map-region-holds' : ''}`}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className={`map-region-overview map-room-${room}${select ? ' map-is-selectable' : ''}`}
        title={select ? `Select ${region.name}; double-click to zoom in` : `Zoom to ${region.name}`}
        onClick={() => (select ? select(region.id) : actions.zoomToRegion(region.id))}
        {...(select ? { onDoubleClick: () => actions.zoomToRegion(region.id) } : {})}
        onFocus={() => actions.hoverRegion(region.id)}
        onBlur={() => actions.hoverRegion(undefined)}
      >
        <strong>{region.name}</strong>
        {room === 2 && region.description && <span>{region.description}</span>}
        <span className="map-region-stats">
          {shown.length} component{shown.length === 1 ? '' : 's'}
          {room === 2 && stats ? `: ${stats}` : ''}
        </span>
        {note && <span className="map-region-note">{note}</span>}
      </button>
      {open ? (
        <button
          type="button"
          className="map-region-title"
          title={actions.selectRegion ? `Select ${region.name}` : `Show only ${region.name}`}
          onClick={() => open(region.id)}
        >
          {region.name}
        </button>
      ) : (
        <span className="map-region-title">{region.name}</span>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}

/** "4 services, 1 data store" */
function kindCounts(model: DatasetModel, ids: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const id of ids) {
    const label = kindInfo(model.components.get(id)?.kind ?? 'unknown').label.toLowerCase();
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => `${count} ${count === 1 ? label : plural(label)}`)
    .join(', ');
}

function plural(label: string): string {
  if (label.endsWith('identified') || label.endsWith('s')) return label;
  if (/[^aeiou]y$/.test(label)) return `${label.slice(0, -1)}ies`;
  return `${label}s`;
}

/** A component: its name, kind and technology, and zoomed in what it offers and its data. */
export function CardView({ data }: NodeProps<CardNode>) {
  const actions = useMapActions();
  const { model } = actions;
  const { componentId, slot, emphasis, active, outside, marks } = data;
  const label = useMemo(() => componentLabel(model, componentId), [model, componentId]);
  const lifecycle = lifecycleOf(model.components.get(componentId));
  const component = model.components.get(componentId);
  const presence = component ? presenceText(model, component) : undefined;
  const { filter } = useFilterContext();
  const facts = useMemo(() => cardFacts(model, componentId), [model, componentId]);
  const kind = kindInfo(label.kind);
  const classes = [
    'map-card',
    `map-slot-${slot}`,
    `map-is-${emphasis}`,
    active ? 'map-is-active' : '',
    label.kind === 'unknown' ? 'map-is-unknown' : '',
    lifecycle ? `map-is-${lifecycle}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={classes}
      data-component-id={componentId}
      {...(outside ? { 'data-outside': '' } : {})}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="map-card-button"
        data-node-target
        title={label.purpose || undefined}
        aria-current={active ? 'true' : undefined}
        onClick={() => actions.selectCard(componentId)}
        {...(actions.openCard ? { onDoubleClick: () => actions.openCard?.(componentId) } : {})}
        onFocus={() => actions.hoverCard(componentId)}
        onBlur={(event) => {
          // Moving on to the label of one of its arcs keeps the arcs lit, so the label stays.
          const next = event.relatedTarget;
          if (!(next instanceof Element && next.closest('.map-arc-label')))
            actions.hoverCard(undefined);
        }}
      >
        <span className="map-card-head">
          <span className="map-card-icon">
            <KindIcon kind={label.kind} size={20} />
          </span>
          <strong className="map-card-name" data-node-label>
            {label.name}
          </strong>
        </span>
        <span className="map-card-meta">
          {kind.label}
          {label.technology ? ` · ${label.technology}` : ''}
          {lifecycle && <span className="map-card-status"> · {lifecycle}</span>}
          {presence && <span className="map-card-presence"> · {presence}</span>}
        </span>
        <span className="map-card-details">
          {label.purpose && <span className="map-card-purpose">{label.purpose}</span>}
          <FactList name="Offers" items={facts.offers} />
          <FactList name="Data" items={facts.data} />
          <FactList name="Holds" items={facts.holds} />
        </span>
      </button>
      <PlaceTags model={model} componentId={componentId} environmentId={filter.environmentId} />
      {marks && marks.length > 0 && (
        <span className="map-card-marks" aria-hidden="true">
          {marks.slice(0, 6).map((mark) => (
            <span key={mark}>{mark}</span>
          ))}
          {marks.length > 6 && <span>+{marks.length - 6}</span>}
        </span>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}

function FactList({ name, items }: { name: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <span className="map-card-list">
      <span className="map-card-list-name">{name}</span> {items.slice(0, 4).join(', ')}
      {items.length > 4 ? ` +${items.length - 4}` : ''}
    </span>
  );
}

export interface CardFacts {
  /** The documented operations and messages that reach the component. */
  offers: string[];
  /** The tables and collections it reads or writes, such as "postings (write)". */
  data: string[];
  /** The tables and collections of a data store it is. */
  holds: string[];
}

/** What a card lists when zoomed in, from the whole dataset. */
export function cardFacts(model: DatasetModel, componentId: string): CardFacts {
  const offers = new Set<string>();
  for (const interaction of model.incoming.get(componentId) ?? []) {
    for (const target of interaction.targets ?? []) offers.add(targetLabel(model, target));
  }
  const modes = new Map<string, Set<string>>();
  for (const interaction of model.outgoing.get(componentId) ?? []) {
    for (const access of interaction.dataAccess ?? []) {
      const name = model.dataEntities.get(access.entityId)?.entity.name ?? access.entityId;
      const known = modes.get(name) ?? new Set<string>();
      for (const mode of access.mode.split('-')) known.add(mode);
      modes.set(name, known);
    }
  }
  const data = [...modes].map(([name, set]) => `${name} (${[...set].sort().join('-')})`);
  const holds = [...model.dataStores.values()]
    .filter((store) => store.componentId === componentId)
    .flatMap((store) => store.entities.map((entity) => entity.name));
  return { offers: [...offers], data, holds };
}
