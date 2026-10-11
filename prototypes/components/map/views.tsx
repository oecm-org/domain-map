import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useMemo } from 'react';
import { model } from '../../shared/data.ts';
import { describeComponent } from '../../shared/facts.ts';
import { kindInfo, KindIcon } from '../../shared/kinds.tsx';
import type { Region } from './layout.ts';

/** Zoomed out: regions. In between: components. Zoomed in: what each component offers. */
export const LEVELS = [
  { name: 'Domains', zoom: 0.42 },
  { name: 'Components', zoom: 0.8 },
  { name: 'Details', zoom: 1.35 },
] as const;

export function levelOf(zoom: number): 0 | 1 | 2 {
  return zoom < 0.62 ? 0 : zoom < 1.1 ? 1 : 2;
}

export type RegionNode = Node<{ region: Region; lit: boolean }, 'region'>;
export type CardNode = Node<
  {
    componentId: string;
    slot: number;
    lit: boolean;
    dimmed: boolean;
    /** Step numbers to show on the card, for a route through the map. */
    steps?: number[];
    /** The card is where the current step happens, without a message to anyone else. */
    active?: boolean;
  },
  'card'
>;

export function RegionView({ data }: NodeProps<RegionNode>) {
  const { region } = data;
  const kinds = new Map<string, number>();
  for (const id of region.members) {
    const label = kindInfo(model.components.get(id)?.kind ?? 'unknown').label.toLowerCase();
    kinds.set(label, (kinds.get(label) ?? 0) + 1);
  }
  const stats = [...kinds].map(([label, count]) => `${count} ${label}${count > 1 ? 's' : ''}`);
  return (
    <div className={`region${data.lit ? ' is-lit' : ''}`}>
      <Handle type="target" position={Position.Top} className="hidden-handle" />
      <div className="region-title">{region.name}</div>
      <div className="region-overview">
        <strong>{region.name}</strong>
        <span>{region.description}</span>
        <span className="region-stats">{stats.join(' · ')}</span>
      </div>
      <Handle type="source" position={Position.Bottom} className="hidden-handle" />
    </div>
  );
}

export function CardView({ data }: NodeProps<CardNode>) {
  const facts = useMemo(() => describeComponent(model, data.componentId), [data.componentId]);
  const kind = kindInfo(facts.kind);
  const offers = facts.provides.map((item) => item.split(' · ')[0] ?? item);
  return (
    <div
      className={`card s${data.slot}${data.lit ? ' is-lit' : ''}${data.dimmed ? ' is-dimmed' : ''}${data.active ? ' is-active' : ''}`}
      title={facts.purpose}
    >
      <Handle type="target" position={Position.Top} className="hidden-handle" />
      <div className="card-brief">
        <KindIcon kind={facts.kind} size={34} />
        <strong>{facts.name}</strong>
      </div>
      <div className="card-full">
        <div className="card-head">
          <KindIcon kind={facts.kind} size={16} />
          <strong>{facts.name}</strong>
        </div>
        <div className="card-meta">
          {kind.label}
          {facts.technology ? ` · ${facts.technology}` : ''}
        </div>
        <div className="card-purpose">{facts.purpose}</div>
        {offers.length > 0 && (
          <div className="card-list">
            <span>Offers</span> {offers.slice(0, 3).join(', ')}
            {offers.length > 3 ? ` +${offers.length - 3}` : ''}
          </div>
        )}
        {facts.data.length > 0 && (
          <div className="card-list">
            <span>Data</span> {[...new Set(facts.data.map((item) => item.entity))].join(', ')}
          </div>
        )}
      </div>
      {data.steps && data.steps.length > 0 && (
        <div className="card-steps" aria-label="Steps here">
          {data.steps.slice(0, 6).map((step) => (
            <span key={step}>{step}</span>
          ))}
          {data.steps.length > 6 && <span>+{data.steps.length - 6}</span>}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="hidden-handle" />
    </div>
  );
}
