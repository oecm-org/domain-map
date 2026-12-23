import {
  interactionStyle,
  readsData,
  writesData,
  type AccessFacts,
  type InteractionStyle,
} from '@domain-map/core';
import {
  Handle,
  Position,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useMapLayout } from '../../diagram/map/cache.ts';
import {
  arc,
  fitCamera,
  regionTraffic,
  type Arc,
  type MapLayout,
  type Size,
} from '../../diagram/map/layout.ts';
import {
  cardNodeId,
  LevelControl,
  MapCanvas,
  motion,
  type MapArc,
} from '../../diagram/map/MapCanvas.tsx';
import { LevelPins, useLevel } from '../../diagram/map/level.tsx';
import { LEVEL_STEPS, LEVELS, type CardNode } from '../../diagram/map/views.tsx';
import { KindIcon } from '../../diagram/kinds.tsx';
import { registerController } from '../../diagram/registry.ts';
import { buildGraph } from '../../graph/graph.ts';
import { DataDetails, FieldMark } from '../DataDetails.tsx';
import { DataSearch } from '../DataSearch.tsx';
import type { DataRendererProps, DataSelection } from '../renderer.ts';
import { dataSelectionFor, modeLetters, modeText, useDataScope, type DataScope } from '../scope.ts';
import {
  blocksByComponent,
  dataMapVariant,
  tablePort,
  tableRect,
  type StoreBlocks,
} from './blocks.ts';
import './datamap.css';
import { Hint } from '../../components/Hint.tsx';

/** The overview starts with the components drawn, so at the components level at least. */
const OVERVIEW_ZOOM = { min: LEVEL_STEPS[0] + 0.03, max: 1.05 };

type TableState = 'normal' | 'lit' | 'dim' | 'selected';
type Emphasis = 'normal' | 'lit' | 'dim';

type StoreNode = Node<
  {
    blocks: StoreBlocks;
    componentId: string;
    slot: number;
    tables: ReadonlyMap<string, TableState>;
    emphasis: Emphasis;
    selected: boolean;
    flash?: string;
    onPickStore(): void;
    onPickTable(entityId: string): void;
  },
  'dmap-store'
>;

type AccessEdge = Edge<
  { access: AccessFacts; curve: Arc; back: Arc; state: Emphasis },
  'dmap-access'
>;

const nodeTypes = { 'dmap-store': StoreCardView };
const edgeTypes = { 'dmap-access': AccessEdgeView };

interface Focus {
  tables: Map<string, 'lit' | 'selected'>;
  cards: Set<string>;
  access: Set<string>;
}

const accessKey = (componentId: string, entityId: string) => `${componentId}->${entityId}`;

function focusOf(scope: DataScope, selection: DataSelection | undefined): Focus | undefined {
  if (!selection) return undefined;
  const focus: Focus = { tables: new Map(), cards: new Set(), access: new Set() };
  const add = (item: AccessFacts) => {
    focus.access.add(accessKey(item.componentId, item.entityId));
    focus.cards.add(item.componentId);
    const store = scope.entity(item.entityId)?.storeComponentId;
    if (store) focus.cards.add(store);
    if (!focus.tables.has(item.entityId)) focus.tables.set(item.entityId, 'lit');
  };
  if (selection.type === 'entity') {
    focus.tables.set(selection.id, 'selected');
    const facts = scope.entity(selection.id);
    if (facts) focus.cards.add(facts.storeComponentId);
    for (const item of facts?.access ?? []) add(item);
  } else if (selection.type === 'store') {
    const facts = scope.store(selection.id);
    if (facts) {
      focus.cards.add(facts.componentId);
      for (const id of facts.entities) focus.tables.set(id, 'lit');
      for (const id of facts.entities) for (const item of scope.entity(id)?.access ?? []) add(item);
    }
  } else {
    focus.cards.add(selection.id);
    for (const item of scope.componentAccess(selection.id)) add(item);
  }
  return focus;
}

export default function DataMap(props: DataRendererProps) {
  return (
    <ReactFlowProvider>
      <LevelPins area="data">
        <DataMapView {...props} />
      </LevelPins>
    </ReactFlowProvider>
  );
}

function DataMapView({
  selection,
  selectionHref,
  onSelect,
  state,
  onStateChange,
}: DataRendererProps) {
  const scope = useDataScope();
  const blocks = useMemo(() => blocksByComponent(scope), [scope]);
  const variant = useMemo(() => dataMapVariant(blocks), [blocks]);
  const laid = useMapLayout(scope.model, variant);
  const flow = useReactFlow();
  const canvas = useRef<HTMLDivElement>(null);
  const large = laid.status === 'ready' && laid.layout.mode === 'grid';
  // Other traffic is drawn by default unless the map is large.
  const others = state['traffic'] === 'shown' || (!large && state['traffic'] !== 'hidden');
  const flashField = state['field'];

  const showTable = (entityId: string, field?: string) => {
    const next: Record<string, string> = { ...state };
    if (field) next['field'] = field;
    else delete next['field'];
    onSelect({ type: 'entity', id: entityId }, { state: next });
    if (laid.status !== 'ready') return;
    const rect = tableRect(scope, laid.layout, blocks, entityId);
    if (rect) {
      void flow.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
        zoom: LEVELS[2].zoom,
        duration: motion(600),
      });
    }
  };

  return (
    <div className="dmap-view">
      <div className="data-toolbar">
        <LevelControl />
        <label className="data-toggle">
          <input
            type="checkbox"
            checked={others}
            onChange={(event) =>
              onStateChange(
                {
                  ...withoutKey(state, 'traffic'),
                  traffic: event.target.checked ? 'shown' : 'hidden',
                },
                { replace: true },
              )
            }
          />
          Other traffic
        </label>
        <DataSearch onPick={(found) => showTable(found.entityId, found.field)} />
        <Hint label="How to use the map">
          Zoom in to open the databases; click a table or a component.
        </Hint>
      </div>
      <div className="data-workspace">
        <div className="data-stage">
          <div className="data-canvas" ref={canvas}>
            {laid.status === 'pending' && (
              <p className="dm-status" role="status">
                Drawing the map…
              </p>
            )}
            {laid.status === 'failed' && (
              <p className="dm-status dm-failed" role="alert">
                The map could not be drawn ({laid.message}); the list view shows the same tables.
              </p>
            )}
            {laid.status === 'ready' && (
              <MapStage
                scope={scope}
                layout={laid.layout}
                blocks={blocks}
                canvas={canvas}
                selection={selection}
                others={others}
                flash={flashField}
                onSelect={(next) => {
                  // A field picked in the search stays marked until something else is picked.
                  onSelect(next, { state: withoutKey(state, 'field') });
                }}
              />
            )}
          </div>
        </div>
        <DataDetails
          selection={selection}
          selectionHref={selectionHref}
          {...(laid.status === 'ready' && selection?.type === 'entity'
            ? {
                actions: [{ label: 'Zoom to its fields', run: () => showTable(selection.id) }],
              }
            : {})}
        />
      </div>
    </div>
  );
}

function withoutKey(state: Readonly<Record<string, string>>, key: string): Record<string, string> {
  const next = { ...state };
  delete next[key];
  return next;
}

function MapStage({
  scope,
  layout,
  blocks,
  canvas,
  selection,
  others,
  flash,
  onSelect,
}: {
  scope: DataScope;
  layout: MapLayout;
  blocks: ReadonlyMap<string, StoreBlocks>;
  canvas: RefObject<HTMLDivElement | null>;
  selection: DataSelection | undefined;
  others: boolean;
  flash: string | undefined;
  onSelect(selection: DataSelection | undefined): void;
}) {
  const flow = useReactFlow();
  const level = useLevel();
  const large = layout.mode === 'grid';
  const focus = useMemo(() => focusOf(scope, selection), [scope, selection]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const shown = useMemo(() => new Set(layout.cards.keys()), [layout]);
  const graph = useMemo(
    () =>
      buildGraph({ model: scope.model, filter: {}, now: new Date() }, { perspective: 'logical' }),
    [scope],
  );

  // The calls from a component to a store that the data layer draws table by table.
  const replaced = useMemo(() => {
    const set = new Set<string>();
    for (const item of scope.access) {
      const store = scope.entity(item.entityId)?.storeComponentId;
      if (store) set.add(`${item.componentId}->${store}`);
    }
    return set;
  }, [scope]);

  const arcs = useMemo<MapArc[]>(() => {
    if (!others) return [];
    return graph.edges
      .filter((edge) => !replaced.has(`${edge.sourceId}->${edge.targetId}`))
      .map((edge) => ({
        key: edge.key,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        style: styleOf(scope, edge.interactionIds),
        emphasis: focus ? 'dim' : 'normal',
        title: edge.interactionIds
          .map((id) => scope.model.interactions.get(id)?.name ?? id)
          .join('\n'),
      }));
  }, [graph, replaced, others, focus, scope]);

  const bands = useMemo<MapArc[]>(
    () =>
      regionTraffic(graph.edges, (id) => layout.cards.get(id)?.regionId).map((band) => ({
        key: band.key,
        sourceId: band.sourceId,
        targetId: band.targetId,
        style: 'band',
        weight: band.count,
        emphasis: 'normal',
        label: `${band.count} interaction${band.count === 1 ? '' : 's'}`,
      })),
    [graph, layout],
  );

  const accessEdges = useMemo<Edge[]>(() => {
    const result: Edge[] = [];
    const seen = new Map<string, number>();
    for (const item of scope.access) {
      const key = accessKey(item.componentId, item.entityId);
      // A large map draws only the reads and writes of what is selected.
      if (large && !focus?.access.has(key)) continue;
      const from = layout.cards.get(item.componentId);
      const index = seen.get(item.entityId) ?? 0;
      seen.set(item.entityId, index + 1);
      const to = tablePort(scope, layout, blocks, item.componentId, item.entityId, index);
      const store = scope.entity(item.entityId)?.storeComponentId;
      if (!from || !to || !store || store === item.componentId) continue;
      const edge: AccessEdge = {
        id: `access:${key}`,
        source: cardNodeId(item.componentId),
        target: cardNodeId(store),
        type: 'dmap-access',
        hidden: level === 0,
        zIndex: focus?.access.has(key) ? 3 : 1,
        selectable: false,
        focusable: false,
        data: {
          access: item,
          curve: arc(from, to, 0.1),
          back: arc(to, from, -0.1),
          state: focus ? (focus.access.has(key) ? 'lit' : 'dim') : 'normal',
        },
      };
      result.push(edge);
    }
    return result;
  }, [scope, layout, blocks, focus, level, large]);

  const customizeCard = useCallback(
    (node: CardNode): Node => {
      const found = blocks.get(node.data.componentId);
      if (!found) return node;
      const tables = new Map<string, TableState>();
      for (const entityId of found.blocks.keys()) {
        tables.set(entityId, focus ? (focus.tables.get(entityId) ?? 'dim') : 'normal');
      }
      const store: StoreNode = {
        ...node,
        type: 'dmap-store',
        className: 'map-card-node',
        data: {
          blocks: found,
          componentId: node.data.componentId,
          slot: node.data.slot,
          tables,
          emphasis: focus ? (focus.cards.has(node.data.componentId) ? 'lit' : 'dim') : 'normal',
          selected: selection?.type === 'store' && selection.id === found.storeId,
          ...(flash && selection?.type === 'entity' && found.blocks.has(selection.id)
            ? { flash: `${selection.id}.${flash}` }
            : {}),
          onPickStore: () => select.current({ type: 'store', id: found.storeId }),
          onPickTable: (entityId) => select.current({ type: 'entity', id: entityId }),
        },
      };
      return store;
    },
    [blocks, focus, selection, flash],
  );

  const lit = useMemo(() => (focus ? focus.cards : undefined), [focus]);
  const active = useMemo(
    () => (selection?.type === 'component' ? new Set([selection.id]) : undefined),
    [selection],
  );

  const pane = useCallback((): Size => {
    const box = canvas.current?.getBoundingClientRect();
    return { width: box?.width ?? 800, height: box?.height ?? 600 };
  }, [canvas]);

  // The map starts at the selected table, or with every domain at the components level.
  const onInit = useCallback(
    (instance: ReactFlowInstance) => {
      const rect =
        selection?.type === 'entity' ? tableRect(scope, layout, blocks, selection.id) : undefined;
      if (rect) {
        void instance.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
          zoom: LEVELS[1].zoom,
          duration: 0,
        });
        return;
      }
      const camera = fitCamera(layout.bounds, pane(), OVERVIEW_ZOOM);
      void instance.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 0 });
    },
    // Only the first selection decides where the map starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, blocks, pane],
  );

  // A table picked elsewhere comes into view when it is not on the screen.
  const selectedEntity = selection?.type === 'entity' ? selection.id : undefined;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!selectedEntity) return;
    const rect = tableRect(scope, layout, blocks, selectedEntity);
    const box = canvas.current?.getBoundingClientRect();
    if (!rect || !box) return;
    const { x, y, zoom } = flow.getViewport();
    const left = (rect.x * zoom + x) / box.width;
    const top = (rect.y * zoom + y) / box.height;
    if (left < 0 || left > 0.9 || top < 0 || top > 0.9 || zoom < LEVEL_STEPS[0]) {
      void flow.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
        zoom: Math.max(zoom, LEVELS[1].zoom),
        duration: motion(500),
      });
    }
  }, [selectedEntity, scope, layout, blocks, canvas, flow]);

  // The test controller brings a table, a store or a component into view, zoomed in far enough
  // for it to be drawn.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (item) => {
        const [type, id = ''] = item.split(':');
        const box =
          type === 'entity'
            ? tableRect(scope, layout, blocks, id)
            : type === 'store'
              ? layout.cards.get(scope.store(id)?.componentId ?? '')
              : layout.cards.get(id);
        if (!box) return;
        void flow.setCenter(box.x + box.width / 2, box.y + box.height / 2, {
          zoom: Math.max(flow.getZoom(), LEVELS[1].zoom),
          duration: 0,
        });
      },
    });
  }, [canvas, scope, layout, blocks, flow]);

  return (
    <MapCanvas
      layout={layout}
      shown={shown}
      {...(lit ? { lit } : {})}
      {...(active ? { active } : {})}
      arcs={arcs}
      bands={bands}
      extraEdges={accessEdges}
      extraEdgeTypes={edgeTypes}
      extraNodeTypes={nodeTypes}
      customizeCard={customizeCard}
      onSelectCard={(id) => onSelect(dataSelectionFor(scope, id))}
      onInit={onInit}
    />
  );
}

/** How a line between two components is drawn: the way most of its interactions move things. */
function styleOf(scope: DataScope, interactionIds: readonly string[]): InteractionStyle {
  const counts = new Map<InteractionStyle, number>();
  for (const id of interactionIds) {
    const interaction = scope.model.interactions.get(id);
    if (!interaction) continue;
    const style = interactionStyle(scope.model, interaction);
    counts.set(style, (counts.get(style) ?? 0) + 1);
  }
  let best: InteractionStyle = 'call';
  let most = 0;
  for (const [style, count] of counts) {
    if (count > most) {
      best = style;
      most = count;
    }
  }
  return best;
}

/** A data store: a card that holds its tables; names when zoomed out, fields when zoomed in. */
function StoreCardView({ data }: NodeProps<StoreNode>) {
  const scope = useDataScope();
  const facts = scope.store(data.blocks.storeId);
  if (!facts) return null;
  return (
    <div
      className={`map-card map-slot-${data.slot} map-is-${data.emphasis} dmap-store${data.selected ? ' dmap-is-selected' : ''}`}
      data-item={`store:${facts.id}`}
      aria-current={data.selected ? 'true' : undefined}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="dmap-store-head"
        data-item-target
        title={facts.description ?? scope.model.components.get(data.componentId)?.purpose}
        onClick={data.onPickStore}
      >
        <KindIcon kind="data-store" size={22} />
        <span>
          <strong data-item-label>{facts.name}</strong>
          <span>
            {facts.engine} · {facts.entities.length} tables
          </span>
        </span>
      </button>
      {[...data.blocks.blocks].map(([entityId, block]) => {
        const table = scope.entity(entityId);
        if (!table) return null;
        const state = data.tables.get(entityId) ?? 'normal';
        const writers = table.access.filter((item) => writesData(item.mode)).length;
        const readers = table.access.filter((item) => readsData(item.mode)).length;
        return (
          <button
            key={entityId}
            type="button"
            className={`dmap-table dmap-is-${state}`}
            data-item={`entity:${entityId}`}
            aria-current={state === 'selected' ? 'true' : undefined}
            style={{ left: block.x, top: block.y, width: block.width, height: block.height }}
            onClick={(event) => {
              event.stopPropagation();
              data.onPickTable(entityId);
            }}
            aria-label={`Table ${table.qualifiedName}`}
          >
            <span className="dmap-table-head">
              <code data-item-label>
                {table.namespace && <span className="muted">{table.namespace}.</span>}
                {table.name}
              </code>
              <span className="dmap-table-modes">
                {writers > 0 && <span className="data-mode-chip data-is-write">W</span>}
                {readers > 0 && <span className="data-mode-chip data-is-read">R</span>}
              </span>
            </span>
            <span className="dmap-table-brief">
              <code>{table.name}</code>
            </span>
            <span className="dmap-table-fields">
              {table.fields.map((field) => (
                <span
                  key={field.name}
                  className={`dmap-field${data.flash === `${entityId}.${field.name}` ? ' dmap-is-flash' : ''}${field.differences.length ? ' dmap-is-differs' : ''}`}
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
                  <span className="dmap-field-type">{field.type}</span>
                </span>
              ))}
            </span>
          </button>
        );
      })}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}

function AccessEdgeView({ data }: EdgeProps<AccessEdge>) {
  const scope = useDataScope();
  if (!data) return null;
  const { curve, back, access: item } = data;
  const head = (point: Arc, mode: 'read' | 'write') => (
    <path
      d="M0,0 L-12,-6 L-12,6 Z"
      className={`dmap-access-head dmap-is-${mode}`}
      style={{
        transform: `translate(${point.end.x}px, ${point.end.y}px) rotate(${point.angle}deg) scale(var(--inv, 1))`,
      }}
    />
  );
  return (
    <g className={`dmap-access dmap-is-${item.mode} dmap-is-${data.state}`}>
      <title>
        {`${scope.componentName(item.componentId)} ${modeText(item.mode)} ${scope.entityName(item.entityId)}\n${item.interactions.map((interaction) => `${interaction.name} (${interaction.protocol})`).join('\n')}`}
      </title>
      <path d={curve.path} className="dmap-access-line" />
      {writesData(item.mode) && head(curve, 'write')}
      {readsData(item.mode) && head(back, 'read')}
      <text x={curve.middle.x} y={curve.middle.y} className="dmap-access-label">
        {modeLetters(item.mode)}
      </text>
    </g>
  );
}
