import type { InteractionStyle } from '@domain-map/core';
import {
  Controls,
  EdgeLabelRenderer,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useStore,
  useStoreApi,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useModel } from '../../app/dataset.tsx';
import { domainSlot } from '../colors.ts';
import '../diagram.css';
import { arc, fitCamera, type Arc, type MapLayout, type Size } from './layout.ts';
import './map.css';
import {
  CardView,
  LEVELS,
  levelOf,
  MapActionsContext,
  RegionView,
  type CardNode,
  type Emphasis,
  type MapActions,
  type RegionNode,
} from './views.tsx';

/** An arc between two components, or a band between two regions. */
export interface MapArc {
  key: string;
  /** Component IDs, or region IDs for a band. */
  sourceId: string;
  targetId: string;
  style: InteractionStyle | 'band';
  /** What a band carries; it gets thicker with more. */
  weight?: number;
  emphasis: Emphasis;
  /** Drawn at the middle of the curve, at the same size on screen at every zoom. */
  label?: ReactNode;
  /** Shows the label at every level, as for an expanded edge. Band labels always show. */
  pinned?: boolean;
  /** How far the curve bends; repeated arcs between one pair can bend further. */
  bend?: number;
  /** A tooltip for the line. */
  title?: string;
}

export interface MapCanvasProps {
  layout: MapLayout;
  /** The components to draw; the others keep their place but are not drawn. */
  shown: ReadonlySet<string>;
  /** Cards drawn with an accent, such as the component a page is about. */
  active?: ReadonlySet<string>;
  /** Cards drawn lit; when given, every other card is dimmed but stays clickable. */
  lit?: ReadonlySet<string>;
  /** Short marks on cards, such as step numbers. */
  marks?: ReadonlyMap<string, readonly string[]>;
  /** Arcs between components, drawn from the components level on. */
  arcs?: readonly MapArc[];
  /** Bands between regions, drawn at the domains level only. */
  bands?: readonly MapArc[];
  /** More edges between cards ("card:<id>") or regions ("region:<id>"), with their types. */
  extraEdges?: readonly Edge[];
  extraEdgeTypes?: EdgeTypes;
  onSelectCard(id: string): void;
  /** Region names open their domain when this is given. */
  onOpenRegion?(id: string): void;
  onHoverCard?(id: string | undefined): void;
  onHoverRegion?(id: string | undefined): void;
  onInit?(flow: ReactFlowInstance): void;
  onMoveEnd?(viewport: Viewport): void;
  /** Whether the wheel zooms; otherwise it scrolls the page and zooms with Ctrl held. */
  zoomOnScroll?: boolean;
}

type ArcEdge = Edge<
  {
    curve: Arc;
    style: MapArc['style'];
    weight: number;
    emphasis: Emphasis;
    label?: ReactNode;
    labelShown: boolean;
    title?: string;
  },
  'map-arc'
>;

const NONE: readonly never[] = [];

const nodeTypes = { 'map-region': RegionView, 'map-card': CardView };
const arcTypes = { 'map-arc': ArcView };

/** How far bands between regions bend. */
const BAND_BEND = 0.12;

/** The node ID of a component's card, for extra edges. */
export const cardNodeId = (id: string) => `card:${id}`;
/** The node ID of a region, for extra edges. */
export const regionNodeId = (id: string) => `region:${id}`;

/** Zero when the reader asked for reduced motion. */
export function motion(duration: number): number {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 0
    : duration;
}

/** The middle of an arc or band, where its label is, to bring it into view. */
export function arcMiddle(
  layout: MapLayout,
  sourceId: string,
  targetId: string,
  band = false,
): { x: number; y: number } | undefined {
  const boxes = band ? layout.regions : layout.cards;
  const from = boxes.get(sourceId);
  const to = boxes.get(targetId);
  return from && to ? arc(from, to, band ? BAND_BEND : undefined).middle : undefined;
}

/**
 * The map: regions with their cards, arcs between components and bands between regions. What
 * it draws depends on the zoom: regions with their traffic, then cards with their name, kind
 * and technology, then cards with what they offer and the data they use. Text and arrowheads
 * keep their size on screen. It must be inside a ReactFlowProvider.
 */
export function MapCanvas({
  layout,
  shown,
  active,
  lit,
  marks,
  arcs = NONE,
  bands = NONE,
  extraEdges = NONE,
  extraEdgeTypes,
  onSelectCard,
  onOpenRegion,
  onHoverCard,
  onHoverRegion,
  onInit,
  onMoveEnd,
  zoomOnScroll = true,
}: MapCanvasProps) {
  const { model } = useModel();
  const flow = useReactFlow();
  const store = useStoreApi();
  const level = useStore((state) => levelOf(state.transform[2]));
  const wrapper = useRef<HTMLDivElement>(null);

  // Text and arrowheads divide their size by the zoom, through --inv.
  useEffect(() => {
    const element = wrapper.current;
    if (!element) return undefined;
    const apply = (zoom: number) => element.style.setProperty('--inv', String(1 / (zoom || 1)));
    apply(store.getState().transform[2]);
    let last = store.getState().transform[2];
    return store.subscribe((state) => {
      const zoom = state.transform[2];
      if (zoom !== last) {
        last = zoom;
        apply(zoom);
      }
    });
  }, [store]);

  // Focusing a card scrolls its nearest scrollable ancestor; the map pans instead.
  useEffect(() => {
    const element = wrapper.current;
    if (!element) return undefined;
    const reset = (event: Event) => {
      const target = event.target as HTMLElement;
      if (target.scrollTop !== 0 || target.scrollLeft !== 0) target.scrollTo(0, 0);
    };
    element.addEventListener('scroll', reset, true);
    return () => element.removeEventListener('scroll', reset, true);
  }, []);

  const actions = useMemo<MapActions>(() => {
    const pane = (): Size => {
      const box = wrapper.current?.getBoundingClientRect();
      return { width: box?.width ?? 800, height: box?.height ?? 600 };
    };
    return {
      model,
      selectCard: onSelectCard,
      hoverCard: (id) => onHoverCard?.(id),
      showCard: (id, element) => {
        const card = layout.cards.get(id);
        const area = wrapper.current?.getBoundingClientRect();
        if (!card || !area) return;
        const box = element.getBoundingClientRect();
        const inside =
          box.left >= area.left &&
          box.right <= area.right &&
          box.top >= area.top &&
          box.bottom <= area.bottom;
        if (!inside)
          void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
            zoom: flow.getZoom(),
            duration: motion(200),
          });
      },
      zoomToRegion: (id) => {
        const region = layout.regions.get(id);
        if (!region) return;
        const camera = fitCamera(region, pane(), { min: 0.7, max: 1.05 });
        void flow.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: motion(450) });
      },
      ...(onOpenRegion ? { openRegion: onOpenRegion } : {}),
    };
  }, [model, layout, flow, onSelectCard, onHoverCard, onOpenRegion]);

  const nodes = useMemo<Node[]>(() => {
    const result: Node[] = [];
    for (const region of layout.regions.values()) {
      const members = region.members.filter((id) => shown.has(id));
      if (members.length === 0) continue;
      result.push({
        id: regionNodeId(region.id),
        type: 'map-region',
        position: { x: region.x, y: region.y },
        width: region.width,
        height: region.height,
        data: {
          region,
          slot: domainSlot(model, region.domain ? region.id : undefined),
          shown: members,
          emphasis: 'normal',
        },
        className: 'map-region-node',
        zIndex: 0,
        selectable: false,
        focusable: false,
        draggable: false,
      } satisfies RegionNode);
    }
    for (const card of layout.cards.values()) {
      if (!shown.has(card.id)) continue;
      const region = layout.regions.get(card.regionId);
      const mark = marks?.get(card.id);
      result.push({
        id: cardNodeId(card.id),
        type: 'map-card',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        hidden: level === 0,
        data: {
          componentId: card.id,
          slot: domainSlot(model, region?.domain ? region.id : undefined),
          emphasis: lit === undefined ? 'normal' : lit.has(card.id) ? 'lit' : 'dim',
          active: active?.has(card.id) ?? false,
          ...(mark ? { marks: mark } : {}),
        },
        className: 'map-card-node',
        zIndex: 2,
        selectable: false,
        focusable: false,
        draggable: false,
      } satisfies CardNode);
    }
    return result;
  }, [layout, shown, model, level, lit, active, marks]);

  const edges = useMemo<Edge[]>(() => {
    const result: Edge[] = [];
    const add = (item: MapArc, band: boolean) => {
      const boxes = band ? layout.regions : layout.cards;
      const from = boxes.get(item.sourceId);
      const to = boxes.get(item.targetId);
      if (!from || !to || item.sourceId === item.targetId) return;
      if (!band && (!shown.has(item.sourceId) || !shown.has(item.targetId))) return;
      const edge: ArcEdge = {
        id: `${band ? 'band' : 'arc'}:${item.key}`,
        source: band ? regionNodeId(item.sourceId) : cardNodeId(item.sourceId),
        target: band ? regionNodeId(item.targetId) : cardNodeId(item.targetId),
        type: 'map-arc',
        hidden: band ? level !== 0 : level === 0,
        zIndex: item.emphasis === 'lit' ? 3 : 1,
        selectable: false,
        focusable: false,
        data: {
          curve: arc(from, to, item.bend ?? (band ? BAND_BEND : undefined)),
          style: item.style,
          weight: item.weight ?? 1,
          emphasis: item.emphasis,
          ...(item.label !== undefined ? { label: item.label } : {}),
          labelShown: band || level === 2 || item.emphasis === 'lit' || item.pinned === true,
          ...(item.title !== undefined ? { title: item.title } : {}),
        },
      };
      result.push(edge);
    };
    for (const item of arcs) add(item, false);
    for (const item of bands) add(item, true);
    return [...result, ...extraEdges];
  }, [layout, shown, arcs, bands, extraEdges, level]);

  const edgeTypes = useMemo(() => ({ ...extraEdgeTypes, ...arcTypes }), [extraEdgeTypes]);

  return (
    <MapActionsContext.Provider value={actions}>
      <div ref={wrapper} className={`map-canvas map-level-${level}`}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onInit={onInit}
          onMoveEnd={(_, viewport) => onMoveEnd?.(viewport)}
          minZoom={0.05}
          maxZoom={2.4}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          zoomOnDoubleClick={false}
          zoomOnScroll={zoomOnScroll}
          preventScrolling={zoomOnScroll}
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
          panActivationKeyCode={null}
          onlyRenderVisibleElements={layout.mode === 'grid'}
          // Hover handlers also give nodes pointer events, which their buttons need.
          onNodeMouseEnter={(_, node) => {
            if (node.type === 'map-card') onHoverCard?.((node as CardNode).data.componentId);
            else if (node.type === 'map-region')
              onHoverRegion?.((node as RegionNode).data.region.id);
          }}
          onNodeMouseLeave={(_, node) => {
            if (node.type === 'map-card') onHoverCard?.(undefined);
            else if (node.type === 'map-region') onHoverRegion?.(undefined);
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Controls showInteractive={false} position="bottom-left" />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            ariaLabel="Where you are on the map"
            nodeColor={(node) =>
              node.type === 'map-region'
                ? `var(--domain-${(node as RegionNode).data.slot}-soft)`
                : `var(--domain-${(node as CardNode).data.slot})`
            }
            nodeStrokeColor={(node) =>
              node.type === 'map-region'
                ? `var(--domain-${(node as RegionNode).data.slot})`
                : 'transparent'
            }
            nodeStrokeWidth={6}
          />
        </ReactFlow>
      </div>
    </MapActionsContext.Provider>
  );
}

function ArcView({ data }: EdgeProps<ArcEdge>) {
  if (!data) return null;
  const { curve, style, weight, emphasis, label, labelShown, title } = data;
  const band = style === 'band';
  const width = band ? 2 + Math.sqrt(weight) * 2.2 : emphasis === 'lit' ? 2.4 : 1.6;
  return (
    <>
      <g className={`map-arc map-arc-${style} map-is-${emphasis}`}>
        {title && <title>{title}</title>}
        <path d={curve.path} className="map-arc-line" style={{ strokeWidth: width }} />
        <path
          d="M0,0 L-11,-5.5 L-11,5.5 Z"
          className="map-arc-head"
          style={{
            transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(calc(var(--inv, 1) * ${band ? 1.6 : 1}))`,
          }}
        />
      </g>
      {label !== undefined && labelShown && (
        <EdgeLabelRenderer>
          <div
            className={`map-arc-label map-arc-label-${style} map-is-${emphasis} nodrag nopan`}
            style={{
              transform: `translate(${curve.middle.x}px, ${curve.middle.y}px) scale(var(--inv, 1)) translate(-50%, -16px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** Three buttons that zoom to the domains, the components or their details. */
export function LevelControl() {
  const flow = useReactFlow();
  const level = useStore((state) => levelOf(state.transform[2]));
  return (
    <nav className="segmented map-levels" aria-label="Level of detail">
      {LEVELS.map((item, index) => (
        <button
          key={item.name}
          type="button"
          aria-pressed={level === index}
          onClick={() => void flow.zoomTo(item.zoom, { duration: motion(400) })}
        >
          {item.name}
        </button>
      ))}
    </nav>
  );
}

export function MapLegend() {
  const items: [string, string][] = [
    ['call', 'Call or request'],
    ['message', 'Message or event'],
    ['data', 'Data or file access'],
    ['band', 'Between domains, thicker for more'],
  ];
  return (
    <details className="map-legend">
      <summary>Legend</summary>
      <ul>
        {items.map(([style, text]) => (
          <li key={style}>
            <svg width="34" height="10" aria-hidden="true" className={`map-legend-${style}`}>
              <path d="M1,5 H33" />
            </svg>
            {text}
          </li>
        ))}
        <li>Zoom in for components, and further for what they offer and the data they use.</li>
      </ul>
    </details>
  );
}
