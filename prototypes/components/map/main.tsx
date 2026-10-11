import {
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { model } from '../../shared/data.ts';
import { Details, type Selection } from '../../shared/Details.tsx';
import { describeComponent } from '../../shared/facts.ts';
import { kindInfo, KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import { arc, layoutMap, NO_DOMAIN, type Arc, type MapLayout, type RouteKind } from './layout.ts';
import './map.css';

/** Zoomed out: regions. In between: components. Zoomed in: what each component offers. */
const LEVELS = [
  { name: 'Domains', zoom: 0.42 },
  { name: 'Components', zoom: 0.8 },
  { name: 'Details', zoom: 1.35 },
] as const;

function levelOf(zoom: number): 0 | 1 | 2 {
  return zoom < 0.62 ? 0 : zoom < 1.1 ? 1 : 2;
}

type RegionNode = Node<{ regionId: string; lit: boolean }, 'region'>;
type CardNode = Node<{ componentId: string; lit: boolean; dimmed: boolean }, 'card'>;
type ArcEdge = Edge<
  {
    arc: Arc;
    label: string;
    title: string;
    kind: RouteKind | 'band';
    weight: number;
    state: 'normal' | 'lit' | 'dim';
  },
  'arc'
>;

const nodeTypes = { region: RegionView, card: CardView };
const edgeTypes = { arc: ArcView };

let mapLayout: MapLayout | undefined;

function App() {
  const [laid, setLaid] = useState<MapLayout | undefined>(mapLayout);
  const [selection, setSelection] = useState<Selection>();
  useEffect(() => {
    if (laid) return;
    void layoutMap().then((result) => {
      mapLayout = result;
      setLaid(result);
    });
  }, [laid]);

  return (
    <ReactFlowProvider>
      <div className="app">
        <TopBar laid={laid} onSelect={setSelection} />
        <div className="workspace">
          <div className="stage">
            {laid && <MapView laid={laid} selection={selection} onSelect={setSelection} />}
            <Legend />
          </div>
          <MapDetails laid={laid} selection={selection} onSelect={setSelection} />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

function TopBar({
  laid,
  onSelect,
}: {
  laid: MapLayout | undefined;
  onSelect(selection: Selection): void;
}) {
  const flow = useReactFlow();
  const level = useStore((state) => levelOf(state.transform[2]));
  return (
    <header className="topbar">
      <h1>{model.dataset.dataset.name}</h1>
      <nav className="segmented" aria-label="Level of detail">
        {LEVELS.map((item, index) => (
          <button
            key={item.name}
            type="button"
            aria-pressed={level === index}
            onClick={() => void flow.zoomTo(item.zoom, { duration: 450 })}
          >
            {item.name}
          </button>
        ))}
      </nav>
      <Search
        onPick={(id) => {
          const card = laid?.cards.get(id);
          if (card)
            void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
              zoom: LEVELS[2].zoom,
              duration: 600,
            });
          onSelect({ type: 'component', id });
        }}
      />
      <span className="hint">Zoom in for more detail; click a region or a component.</span>
    </header>
  );
}

function MapView({
  laid,
  selection,
  onSelect,
}: {
  laid: MapLayout;
  selection: Selection | undefined;
  onSelect(selection: Selection): void;
}) {
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const level = useStore((state) => levelOf(state.transform[2]));

  const selectedCard = selection?.type === 'component' ? selection.id : undefined;
  const selectedRegion = selection?.type === 'domain' ? selection.id : undefined;
  const litCards = useMemo(() => {
    if (selectedCard === undefined) return undefined;
    const ids = new Set([selectedCard]);
    for (const route of laid.routes) {
      if (route.source === selectedCard) ids.add(route.target);
      if (route.target === selectedCard) ids.add(route.source);
    }
    return ids;
  }, [laid, selectedCard]);

  const nodes = useMemo(() => {
    const result: Node[] = [];
    for (const region of laid.regions.values()) {
      result.push({
        id: `region:${region.id}`,
        type: 'region',
        position: { x: region.x, y: region.y },
        width: region.width,
        height: region.height,
        data: { regionId: region.id, lit: selectedRegion === region.id },
        className: `region-node s${region.slot}`,
        zIndex: 0,
        selectable: false,
      } satisfies RegionNode);
    }
    for (const [id, card] of laid.cards) {
      result.push({
        id: `card:${id}`,
        type: 'card',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        data: {
          componentId: id,
          lit: selectedCard === id,
          dimmed: litCards !== undefined && !litCards.has(id),
        },
        className: 'card-node',
        zIndex: 2,
        selectable: false,
      } satisfies CardNode);
    }
    return result;
  }, [laid, selectedCard, selectedRegion, litCards]);

  const edges = useMemo(() => {
    const result: ArcEdge[] = [];
    for (const route of laid.routes) {
      const from = laid.cards.get(route.source);
      const to = laid.cards.get(route.target);
      if (!from || !to) continue;
      const touches = route.source === selectedCard || route.target === selectedCard;
      result.push({
        id: `route:${route.id}`,
        source: `card:${route.source}`,
        target: `card:${route.target}`,
        type: 'arc',
        zIndex: 1,
        selectable: false,
        focusable: false,
        className: 'route-edge',
        data: {
          arc: arc(from, to),
          label: route.summary,
          title: route.names.join('\n'),
          kind: route.kind,
          weight: 1,
          state: selectedCard === undefined ? 'normal' : touches ? 'lit' : 'dim',
        },
      });
    }
    for (const band of laid.bands) {
      const from = laid.regions.get(band.source);
      const to = laid.regions.get(band.target);
      if (!from || !to) continue;
      const touches = band.source === selectedRegion || band.target === selectedRegion;
      result.push({
        id: `band:${band.id}`,
        source: `region:${band.source}`,
        target: `region:${band.target}`,
        type: 'arc',
        zIndex: 1,
        selectable: false,
        focusable: false,
        className: 'band-edge',
        data: {
          arc: arc(from, to, 0.12),
          label: `${band.count} · ${band.summary}`,
          title: `${band.count} interactions`,
          kind: 'band',
          weight: band.count,
          state: selectedRegion === undefined ? 'normal' : touches ? 'lit' : 'dim',
        },
      });
    }
    return result;
  }, [laid, selectedCard, selectedRegion]);

  const zoomToRegion = (regionId: string) => {
    const region = laid.regions.get(regionId);
    if (region) void flow.fitBounds(region, { duration: 500, padding: 0.08 });
  };

  return (
    <div ref={wrapper} className={`map level-${level}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        minZoom={0.12}
        maxZoom={2.4}
        fitView
        fitViewOptions={{ padding: 0.05 }}
        onMove={(_, viewport) =>
          wrapper.current?.style.setProperty('--inv', String(1 / viewport.zoom))
        }
        onInit={(instance) =>
          wrapper.current?.style.setProperty('--inv', String(1 / instance.getZoom()))
        }
        onNodeClick={(_, node) => {
          if (node.type === 'card') {
            onSelect({ type: 'component', id: (node as CardNode).data.componentId });
          } else if (node.type === 'region') {
            const regionId = (node as RegionNode).data.regionId;
            if (regionId !== NO_DOMAIN) onSelect({ type: 'domain', id: regionId });
            if (level === 0) zoomToRegion(regionId);
          }
        }}
        onNodeDoubleClick={(_, node) => {
          if (node.type !== 'card') return;
          const card = laid.cards.get((node as CardNode).data.componentId);
          if (card)
            void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
              zoom: LEVELS[2].zoom,
              duration: 500,
            });
        }}
        proOptions={{ hideAttribution: true }}
      >
        <MiniMap
          position="bottom-left"
          style={{ width: 150, height: 100 }}
          pannable
          zoomable
          nodeClassName={(node) =>
            node.type === 'region' ? `mini-region ${node.className ?? ''}` : 'mini-card'
          }
          ariaLabel="Overview of the map"
        />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}

function MapDetails({
  laid,
  selection,
  onSelect,
}: {
  laid: MapLayout | undefined;
  selection: Selection | undefined;
  onSelect(selection: Selection): void;
}) {
  const flow = useReactFlow();
  const actions =
    selection === undefined || laid === undefined
      ? []
      : selection.type === 'component'
        ? [
            {
              label: 'Zoom to it',
              run: () => {
                const card = laid.cards.get(selection.id);
                if (card)
                  void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
                    zoom: LEVELS[2].zoom,
                    duration: 600,
                  });
              },
            },
          ]
        : [
            {
              label: 'Zoom to the region',
              run: () => {
                const region = laid.regions.get(selection.id);
                if (region) void flow.fitBounds(region, { duration: 500, padding: 0.08 });
              },
            },
          ];
  return <Details selection={selection} onSelect={onSelect} actions={actions} />;
}

function RegionView({ data }: NodeProps<RegionNode>) {
  const region = mapLayout?.regions.get(data.regionId);
  if (!region) return null;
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

function CardView({ data }: NodeProps<CardNode>) {
  const facts = useMemo(() => describeComponent(model, data.componentId), [data.componentId]);
  const kind = kindInfo(facts.kind);
  const slot = mapLayout?.regions.get(mapLayout.cards.get(data.componentId)?.regionId ?? '')?.slot;
  const offers = facts.provides.map((item) => item.split(' · ')[0] ?? item);
  return (
    <div
      className={`card s${slot ?? 0}${data.lit ? ' is-lit' : ''}${data.dimmed ? ' is-dimmed' : ''}`}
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
      <Handle type="source" position={Position.Bottom} className="hidden-handle" />
    </div>
  );
}

function ArcView({ data }: EdgeProps<ArcEdge>) {
  if (!data) return null;
  const { arc: curve } = data;
  const width = data.kind === 'band' ? 2 + Math.sqrt(data.weight) * 2.2 : 1.6;
  return (
    <g className={`arc arc-${data.kind} is-${data.state}`}>
      <title>{data.title}</title>
      <path d={curve.path} className="arc-line" style={{ strokeWidth: width }} />
      <path
        d="M0,0 L-11,-5.5 L-11,5.5 Z"
        className="arc-head"
        style={{
          transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(calc(var(--inv, 1) * ${data.kind === 'band' ? 1.5 : 1}))`,
        }}
      />
      <text x={curve.middle.x} y={curve.middle.y} className="arc-label">
        {data.label}
      </text>
    </g>
  );
}

function Search({ onPick }: { onPick(id: string): void }) {
  const [text, setText] = useState('');
  const matches = text.trim()
    ? [...model.components.values()]
        .filter((component) => component.name.toLowerCase().includes(text.trim().toLowerCase()))
        .slice(0, 6)
    : [];
  return (
    <div className="search-box">
      <input
        className="search"
        type="search"
        placeholder="Find a component"
        aria-label="Find a component"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {matches.length > 0 && (
        <ul className="search-results">
          {matches.map((component) => (
            <li key={component.id}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(component.id);
                }}
              >
                <KindIcon kind={component.kind} size={14} /> {component.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Legend() {
  return (
    <details className="legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-call" />
          </svg>
          Call or request
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-message" />
          </svg>
          Message or event
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-data" />
          </svg>
          Data or file access
        </li>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H33" className="legend-band" />
          </svg>
          Between domains, thicker for more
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
