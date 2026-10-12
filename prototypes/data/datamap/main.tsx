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
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/data.css';
import { arc, NO_DOMAIN, type Arc } from '../../components/map/layout.ts';
import '../../components/map/map.css';
import {
  CardView,
  levelOf,
  RegionView,
  type CardNode,
  type RegionNode,
} from '../../components/map/views.tsx';
import { model } from '../../shared/data.ts';
import {
  DataDetails,
  dataSelectionFor,
  FieldMark,
  type DataSelection,
} from '../../shared/DataDetails.tsx';
import { DataSearch } from '../../shared/DataSearch.tsx';
import {
  access,
  componentName,
  entity,
  entityName,
  modeLetters,
  modeText,
  reads,
  store as storeFacts,
  writes,
  type AccessFacts,
} from '../../shared/entities.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import './datamap.css';
import {
  layoutDataMap,
  tablePort,
  tableRect,
  type DataMapLayout,
  type StoreBlocks,
} from './layout.ts';

const LEVELS = [
  { name: 'Domains', zoom: 0.42 },
  { name: 'Components', zoom: 0.8 },
  { name: 'Tables and fields', zoom: 1.35 },
] as const;

type State = 'normal' | 'lit' | 'dim';

type StoreNode = Node<
  {
    blocks: StoreBlocks;
    componentId: string;
    slot: number;
    tables: Map<string, State | 'selected'>;
    dimmed: boolean;
    lit: boolean;
    flash?: string;
    onPickTable(entityId: string): void;
  },
  'store'
>;

type RouteEdge = Edge<
  { arc: Arc; title: string; kind: string; state: State; label: string; weight: number },
  'route'
>;
type AccessEdge = Edge<{ access: AccessFacts; arc: Arc; back: Arc; state: State }, 'access'>;

const nodeTypes = { region: RegionView, card: CardView, store: StoreView };
const edgeTypes = { route: RouteView, access: AccessView };

let cached: DataMapLayout | undefined;

interface Focus {
  tables: Map<string, 'lit' | 'selected'>;
  cards: Set<string>;
  access: Set<string>;
}

function focusOf(selection: DataSelection | undefined): Focus | undefined {
  if (!selection || selection.type === 'domain') return undefined;
  const focus: Focus = { tables: new Map(), cards: new Set(), access: new Set() };
  const add = (item: AccessFacts) => {
    focus.access.add(`${item.componentId}->${item.entityId}`);
    focus.cards.add(item.componentId);
    const store = entity(item.entityId)?.storeComponentId;
    if (store) focus.cards.add(store);
    if (!focus.tables.has(item.entityId)) focus.tables.set(item.entityId, 'lit');
  };
  if (selection.type === 'entity') {
    focus.tables.set(selection.id, 'selected');
    const store = entity(selection.id)?.storeComponentId;
    if (store) focus.cards.add(store);
    for (const item of access) if (item.entityId === selection.id) add(item);
  } else if (selection.type === 'store') {
    const facts = storeFacts(selection.id);
    if (facts) {
      focus.cards.add(facts.componentId);
      for (const id of facts.entities) focus.tables.set(id, 'lit');
      for (const item of access) if (facts.entities.includes(item.entityId)) add(item);
    }
  } else {
    focus.cards.add(selection.id);
    for (const item of access) if (item.componentId === selection.id) add(item);
  }
  return focus;
}

function App() {
  const [laid, setLaid] = useState<DataMapLayout | undefined>(cached);
  const [selection, setSelection] = useState<DataSelection>();
  const [others, setOthers] = useState(true);
  const [flash, setFlash] = useState<{ entityId: string; field?: string }>();
  useEffect(() => {
    if (laid) return;
    void layoutDataMap().then((result) => {
      cached = result;
      setLaid(result);
    });
  }, [laid]);
  return (
    <ReactFlowProvider>
      <div className="app">
        <TopBar
          laid={laid}
          others={others}
          onOthers={setOthers}
          onFound={(entityId, field) => {
            setSelection({ type: 'entity', id: entityId });
            setFlash(field ? { entityId, field } : { entityId });
          }}
        />
        <div className="workspace">
          <div className="stage">
            {laid && (
              <MapView
                laid={laid}
                selection={selection}
                others={others}
                flash={flash}
                onSelect={(next) => {
                  setFlash(undefined);
                  setSelection(next);
                }}
              />
            )}
            <Legend />
          </div>
          <PanelFor
            laid={laid}
            selection={selection}
            onSelect={(next) => {
              setFlash(undefined);
              setSelection(next.type === 'component' ? dataSelectionFor(next.id) : next);
            }}
          />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

function TopBar({
  laid,
  others,
  onOthers,
  onFound,
}: {
  laid: DataMapLayout | undefined;
  others: boolean;
  onOthers(value: boolean): void;
  onFound(entityId: string, field?: string): void;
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
      <label className="toggle">
        <input
          type="checkbox"
          checked={others}
          onChange={(event) => onOthers(event.target.checked)}
        />
        Other traffic
      </label>
      <DataSearch
        onPick={(found) => {
          const rect = laid ? tableRect(laid, found.entityId) : undefined;
          if (rect) {
            void flow.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
              zoom: LEVELS[2].zoom,
              duration: 600,
            });
          }
          onFound(found.entityId, found.field);
        }}
      />
      <span className="hint">Zoom in to open the databases; click a table or a component.</span>
    </header>
  );
}

function MapView({
  laid,
  selection,
  others,
  flash,
  onSelect,
}: {
  laid: DataMapLayout;
  selection: DataSelection | undefined;
  others: boolean;
  flash: { entityId: string; field?: string } | undefined;
  onSelect(selection: DataSelection | undefined): void;
}) {
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const level = useStore((state) => levelOf(state.transform[2]));
  const focus = useMemo(() => focusOf(selection), [selection]);
  const selectedRegion = selection?.type === 'domain' ? selection.id : undefined;

  // The routes the data layer draws itself: a component's queries to a store.
  const replaced = useMemo(() => {
    const set = new Set<string>();
    for (const item of access) {
      const store = entity(item.entityId)?.storeComponentId;
      if (store) set.add(`${item.componentId}->${store}`);
    }
    return set;
  }, []);

  const nodes = useMemo(() => {
    const result: Node[] = [];
    for (const region of laid.regions.values()) {
      result.push({
        id: `region:${region.id}`,
        type: 'region',
        position: { x: region.x, y: region.y },
        width: region.width,
        height: region.height,
        data: { region, lit: selectedRegion === region.id },
        className: `region-node s${region.slot}`,
        zIndex: 0,
        selectable: false,
      } satisfies RegionNode);
    }
    for (const [id, card] of laid.cards) {
      const slot = laid.regions.get(card.regionId)?.slot ?? 0;
      const blocks = laid.stores.get(id);
      const dimmed = focus !== undefined && !focus.cards.has(id);
      if (blocks) {
        const tables = new Map<string, State | 'selected'>();
        for (const entityId of blocks.blocks.keys()) {
          tables.set(entityId, focus ? (focus.tables.get(entityId) ?? 'dim') : 'normal');
        }
        result.push({
          id: `card:${id}`,
          type: 'store',
          position: { x: card.x, y: card.y },
          width: card.width,
          height: card.height,
          data: {
            blocks,
            componentId: id,
            slot,
            tables,
            dimmed,
            lit: selection?.type === 'store' && blocks.storeId === selection.id,
            ...(flash?.field && flash.entityId && blocks.blocks.has(flash.entityId)
              ? { flash: `${flash.entityId}.${flash.field}` }
              : {}),
            onPickTable: (entityId) => select.current({ type: 'entity', id: entityId }),
          },
          className: 'card-node',
          zIndex: 2,
          selectable: false,
        } satisfies StoreNode);
        continue;
      }
      result.push({
        id: `card:${id}`,
        type: 'card',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        data: {
          componentId: id,
          slot,
          lit: selection?.type === 'component' && selection.id === id,
          dimmed,
        },
        className: 'card-node',
        zIndex: 2,
        selectable: false,
      } satisfies CardNode);
    }
    return result;
  }, [laid, focus, selection, selectedRegion, flash]);

  const edges = useMemo(() => {
    const result: Edge[] = [];
    if (others) {
      for (const route of laid.routes) {
        if (replaced.has(`${route.source}->${route.target}`)) continue;
        const from = laid.cards.get(route.source);
        const to = laid.cards.get(route.target);
        if (!from || !to) continue;
        result.push({
          id: `route:${route.id}`,
          source: `card:${route.source}`,
          target: `card:${route.target}`,
          type: 'route',
          zIndex: 1,
          selectable: false,
          focusable: false,
          className: 'route-edge',
          data: {
            arc: arc(from, to),
            title: route.names.join('\n'),
            kind: route.kind,
            state: focus ? 'dim' : 'normal',
            label: route.summary,
            weight: 1,
          },
        } satisfies RouteEdge);
      }
    }
    for (const band of laid.bands) {
      const from = laid.regions.get(band.source);
      const to = laid.regions.get(band.target);
      if (!from || !to) continue;
      result.push({
        id: `band:${band.id}`,
        source: `region:${band.source}`,
        target: `region:${band.target}`,
        type: 'route',
        zIndex: 1,
        selectable: false,
        focusable: false,
        className: 'band-edge',
        data: {
          arc: arc(from, to, 0.12),
          title: `${band.count} interactions`,
          kind: 'band',
          state: 'normal',
          label: `${band.count} · ${band.summary}`,
          weight: band.count,
        },
      } satisfies RouteEdge);
    }
    const seen = new Map<string, number>();
    for (const item of access) {
      const from = laid.cards.get(item.componentId);
      const index = seen.get(item.entityId) ?? 0;
      seen.set(item.entityId, index + 1);
      const to = tablePort(laid, item.componentId, item.entityId, index);
      const store = entity(item.entityId)?.storeComponentId;
      if (!from || !to || !store) continue;
      const key = `${item.componentId}->${item.entityId}`;
      result.push({
        id: `access:${key}`,
        source: `card:${item.componentId}`,
        target: `card:${store}`,
        type: 'access',
        zIndex: 1,
        selectable: false,
        focusable: false,
        className: 'access-edge',
        data: {
          access: item,
          arc: arc(from, to, 0.1),
          back: arc(to, from, -0.1),
          state: focus ? (focus.access.has(key) ? 'lit' : 'dim') : 'normal',
        },
      } satisfies AccessEdge);
    }
    return result;
  }, [laid, focus, others, replaced]);

  // A table picked elsewhere is brought into view when it is not on the screen. A search
  // pick (the one that flashes) is left alone: the search already zooms to its fields.
  useEffect(() => {
    if (selection?.type !== 'entity' || flash?.entityId === selection.id) return;
    const rect = tableRect(laid, selection.id);
    if (!rect) return;
    const { x, y, zoom } = flow.getViewport();
    const box = wrapper.current?.getBoundingClientRect();
    if (!box) return;
    const left = (rect.x * zoom + x) / box.width;
    const top = (rect.y * zoom + y) / box.height;
    if (left < 0 || left > 0.9 || top < 0 || top > 0.9 || zoom < 0.62) {
      void flow.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
        zoom: Math.max(zoom, LEVELS[1].zoom),
        duration: 500,
      });
    }
  }, [selection, flash, laid, flow]);

  return (
    <div ref={wrapper} className={`map datamap level-${level}`}>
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
        onPaneClick={() => onSelect(undefined)}
        onNodeClick={(_, node) => {
          if (node.type === 'card') {
            onSelect({ type: 'component', id: (node as CardNode).data.componentId });
          } else if (node.type === 'store') {
            onSelect(dataSelectionFor((node as StoreNode).data.componentId));
          } else if (node.type === 'region') {
            const regionId = (node as RegionNode).data.region.id;
            if (regionId !== NO_DOMAIN) onSelect({ type: 'domain', id: regionId });
            if (level === 0) {
              const region = laid.regions.get(regionId);
              if (region) void flow.fitBounds(region, { duration: 500, padding: 0.08 });
            }
          }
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

function PanelFor({
  laid,
  selection,
  onSelect,
}: {
  laid: DataMapLayout | undefined;
  selection: DataSelection | undefined;
  onSelect(selection: DataSelection): void;
}) {
  const flow = useReactFlow();
  const actions =
    laid && selection?.type === 'entity'
      ? [
          {
            label: 'Zoom to its fields',
            run: () => {
              const rect = tableRect(laid, selection.id);
              if (rect) {
                void flow.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
                  zoom: LEVELS[2].zoom,
                  duration: 600,
                });
              }
            },
          },
        ]
      : undefined;
  return (
    <DataDetails selection={selection} onSelect={onSelect} {...(actions ? { actions } : {})} />
  );
}

/** A data store: a card that holds its tables; names when zoomed out, fields when zoomed in. */
function StoreView({ data }: NodeProps<StoreNode>) {
  const facts = storeFacts(data.blocks.storeId);
  if (!facts) return null;
  return (
    <div
      className={`card store-card s${data.slot}${data.dimmed ? ' is-dimmed' : ''}${data.lit ? ' is-lit' : ''}`}
      title={facts.description ?? model.components.get(data.componentId)?.purpose}
    >
      <Handle type="target" position={Position.Top} className="hidden-handle" />
      <Handle type="source" position={Position.Bottom} className="hidden-handle" />
      <div className="store-card-head">
        <KindIcon kind="data-store" size={22} />
        <div>
          <strong>{facts.name}</strong>
          <span>
            {facts.engine} · {facts.entities.length} tables
          </span>
        </div>
      </div>
      {[...data.blocks.blocks].map(([entityId, block]) => {
        const table = entity(entityId);
        if (!table) return null;
        const state = data.tables.get(entityId) ?? 'normal';
        const writers = table.access.filter((item) => writes(item.mode)).length;
        const readers = table.access.filter((item) => reads(item.mode)).length;
        return (
          <button
            key={entityId}
            type="button"
            className={`table-block is-${state}`}
            style={{ left: block.x, top: block.y, width: block.width, height: block.height }}
            onClick={(event) => {
              event.stopPropagation();
              data.onPickTable(entityId);
            }}
            aria-label={`Table ${table.qualifiedName}`}
          >
            <span className="table-block-head">
              <code>
                {table.namespace && <span className="muted">{table.namespace}.</span>}
                {table.name}
              </code>
              <span className="table-block-modes">
                {writers > 0 && <span className="mode-chip is-write">W</span>}
                {readers > 0 && <span className="mode-chip is-read">R</span>}
              </span>
            </span>
            <span className="table-block-brief">
              <code>{table.name}</code>
            </span>
            <span className="table-block-fields">
              {table.fields.map((field) => (
                <span
                  key={field.name}
                  className={`table-block-field${data.flash === `${entityId}.${field.name}` ? ' is-flash' : ''}${field.differences.length ? ' is-differs' : ''}`}
                  title={[
                    field.description,
                    ...field.differences.map(
                      (item) =>
                        `${table.snapshots.find((snapshot) => snapshot.id === item.snapshotId)?.label}: ${item.text}`,
                    ),
                  ]
                    .filter(Boolean)
                    .join('\n')}
                >
                  <FieldMark primary={field.primary} pointsTo={field.pointsTo !== undefined} />
                  <code>{field.name}</code>
                  <span className="table-block-type">{field.type}</span>
                </span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RouteView({ data }: EdgeProps<RouteEdge>) {
  if (!data) return null;
  const { arc: curve } = data;
  const width = data.kind === 'band' ? 2 + Math.sqrt(data.weight) * 2.2 : 1.6;
  return (
    <g className={`arc arc-${data.kind} is-${data.state} is-other`}>
      <title>{data.title}</title>
      <path d={curve.path} className="arc-line" style={{ strokeWidth: width }} />
      <path
        d="M0,0 L-11,-5.5 L-11,5.5 Z"
        className="arc-head"
        style={{
          transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(calc(var(--inv, 1) * ${data.kind === 'band' ? 1.5 : 1}))`,
        }}
      />
      {data.kind === 'band' && (
        <text x={curve.middle.x} y={curve.middle.y} className="arc-label">
          {data.label}
        </text>
      )}
    </g>
  );
}

function AccessView({ data }: EdgeProps<AccessEdge>) {
  if (!data) return null;
  const { arc: curve, back, access: item } = data;
  const head = (point: Arc, mode: 'read' | 'write') => (
    <path
      d="M0,0 L-12,-6 L-12,6 Z"
      className={`access-head is-${mode}`}
      style={{
        transform: `translate(${point.end.x}px, ${point.end.y}px) rotate(${point.angle}deg) scale(var(--inv, 1))`,
      }}
    />
  );
  return (
    <g className={`access-arc is-${item.mode} is-${data.state}`}>
      <title>
        {`${componentName(item.componentId)} ${modeText(item.mode)} ${entityName(item.entityId)}\n${item.interactions.map((interaction) => `${interaction.name} (${interaction.protocol})`).join('\n')}`}
      </title>
      <path d={curve.path} className="access-line" />
      {writes(item.mode) && head(curve, 'write')}
      {reads(item.mode) && head(back, 'read')}
      <text x={curve.middle.x} y={curve.middle.y} className="access-label">
        {modeLetters(item.mode)}
      </text>
    </g>
  );
}

function Legend() {
  return (
    <details className="legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <svg width="34" height="12" aria-hidden="true">
            <path d="M1,6 H26 M24,1 L33,6 L24,11" className="legend-write" />
          </svg>
          Writes into a table
        </li>
        <li>
          <svg width="34" height="12" aria-hidden="true">
            <path d="M8,6 H33 M10,1 L1,6 L10,11" className="legend-read" />
          </svg>
          Reads from a table
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-call" />
          </svg>
          Other calls and messages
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
