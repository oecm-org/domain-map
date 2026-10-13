import { componentLabel, targetLabel, type DatasetModel } from '@domain-map/core';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { createContext, useContext, useMemo, type FocusEvent } from 'react';
import { kindInfo, KindIcon } from '../kinds.tsx';
import type { MapRegion } from './layout.ts';

/** Zoomed out: regions. In between: components. Zoomed in: what each component offers. */
export const LEVELS = [
  { name: 'Domains', zoom: 0.42 },
  { name: 'Components', zoom: 0.8 },
  { name: 'Details', zoom: 1.35 },
] as const;

/** The zoom where the components appear, and where their details appear. */
export const LEVEL_STEPS = [0.62, 1.1] as const;

export type Level = 0 | 1 | 2;

export function levelOf(zoom: number): Level {
  return zoom < LEVEL_STEPS[0] ? 0 : zoom < LEVEL_STEPS[1] ? 1 : 2;
}

/** Lit stands out, dim steps back; dimmed cards stay clickable. */
export type Emphasis = 'normal' | 'lit' | 'dim';

/** What the cards and regions of a map share: the dataset and what they can do. */
export interface MapActions {
  model: DatasetModel;
  selectCard(id: string): void;
  /** The pointer or the keyboard focus is on a card, or on none. */
  hoverCard(id: string | undefined): void;
  /** A card got keyboard focus; the map pans to it when it is outside the stage. */
  showCard(id: string, element: HTMLElement): void;
  zoomToRegion(id: string): void;
  /** Opens a domain; regions offer it only when it is given. */
  openRegion?(id: string): void;
}

export const MapActionsContext = createContext<MapActions | undefined>(undefined);

function useMapActions(): MapActions {
  const actions = useContext(MapActionsContext);
  if (!actions) throw new Error('Map actions are missing');
  return actions;
}

export type RegionNode = Node<
  { region: MapRegion; slot: number; shown: readonly string[]; emphasis: Emphasis },
  'map-region'
>;

export type CardNode = Node<
  {
    componentId: string;
    slot: number;
    emphasis: Emphasis;
    /** The card a page is about, or where something happens now. */
    active: boolean;
    /** Short marks such as step numbers. */
    marks?: readonly string[];
  },
  'map-card'
>;

/**
 * A region: zoomed out, a button with its name, description and counts that zooms to it;
 * zoomed in, a name above its cards that opens the domain.
 */
export function RegionView({ data }: NodeProps<RegionNode>) {
  const actions = useMapActions();
  const { model } = actions;
  const { region, slot, shown, emphasis } = data;
  const stats = useMemo(() => kindCounts(model, shown), [model, shown]);
  const open = region.domain ? actions.openRegion : undefined;
  return (
    <div className={`map-region map-slot-${slot} map-is-${emphasis}`}>
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="map-region-overview"
        title={`Zoom to ${region.name}`}
        onClick={() => actions.zoomToRegion(region.id)}
      >
        <strong>{region.name}</strong>
        {region.description && <span>{region.description}</span>}
        <span className="map-region-stats">
          {shown.length} component{shown.length === 1 ? '' : 's'}
          {stats ? `: ${stats}` : ''}
        </span>
      </button>
      {open ? (
        <button
          type="button"
          className="map-region-title"
          title={`Show only ${region.name}`}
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
  if (label.endsWith('y')) return `${label.slice(0, -1)}ies`;
  return `${label}s`;
}

/** A component: its name, kind and technology, and zoomed in what it offers and its data. */
export function CardView({ data }: NodeProps<CardNode>) {
  const actions = useMapActions();
  const { model } = actions;
  const { componentId, slot, emphasis, active, marks } = data;
  const label = useMemo(() => componentLabel(model, componentId), [model, componentId]);
  const facts = useMemo(() => cardFacts(model, componentId), [model, componentId]);
  const kind = kindInfo(label.kind);
  const classes = [
    'map-card',
    `map-slot-${slot}`,
    `map-is-${emphasis}`,
    active ? 'map-is-active' : '',
    label.kind === 'unknown' ? 'map-is-unknown' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes} data-component-id={componentId}>
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="map-card-button"
        data-node-target
        title={label.purpose || undefined}
        aria-current={active ? 'true' : undefined}
        onClick={() => actions.selectCard(componentId)}
        onFocus={(event: FocusEvent<HTMLButtonElement>) => {
          actions.hoverCard(componentId);
          actions.showCard(componentId, event.currentTarget);
        }}
        onBlur={() => actions.hoverCard(undefined)}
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
        </span>
        <span className="map-card-details">
          {label.purpose && <span className="map-card-purpose">{label.purpose}</span>}
          <FactList name="Offers" items={facts.offers} />
          <FactList name="Data" items={facts.data} />
          <FactList name="Holds" items={facts.holds} />
        </span>
      </button>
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
