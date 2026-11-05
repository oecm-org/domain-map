import type { InteractionStyle } from '@domain-map/core';
import {
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useStore,
  useStoreApi,
  ViewportPortal,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeMouseHandler,
  type NodeTypes,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useModel } from '../../app/dataset.tsx';
import { domainSlot } from '../colors.ts';
import '../diagram.css';
import {
  arc,
  BAND_BEND,
  clearBend,
  fitCamera,
  placeArcLabels,
  type Arc,
  type Camera,
  type MapLayout,
  type Size,
} from './layout.ts';
import type { Box } from '../paths.ts';
import { useLevel, useLevelPin } from './level.tsx';
import { PlaceTag } from './place.tsx';
import { onMapZoom } from './zoom.ts';
import './map.css';
import {
  CardView,
  LEVEL_RETURNS,
  LEVELS,
  MapActionsContext,
  RegionView,
  SystemView,
  type CardNode,
  type Emphasis,
  type Level,
  type MapActions,
  type RegionNode,
  type SystemNode,
} from './views.tsx';
import { Bubble } from '../Bubble.tsx';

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
  /** Drawn on the curve, at the same size on screen at every zoom. */
  label?: ReactNode;
  /** Where on the map the label goes, when it is placed to stay clear of others. */
  labelAt?: { x: number; y: number };
  /** A short label, when the full one does not fit. */
  compact?: boolean;
  /** About how many characters wide the label is, to keep labels clear of each other. */
  labelChars?: number;
  /**
   * Whether its label shows, at every level; without it, the label shows on every band, and on
   * arcs that are lit or at the details level.
   */
  labelled?: boolean;
  /** Arrowheads at both ends, for a band that stands for both directions. */
  both?: boolean;
  /** Shows the label at every level, as for an expanded edge. */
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
  /** Cards drawn lightly lit, such as those a card pointed at previews; given with `lit`. */
  hinted?: ReadonlySet<string>;
  /** Cards drawn only as surroundings, outside what the page is about. */
  outside?: ReadonlySet<string>;
  /** Short marks on cards, such as step numbers. */
  marks?: ReadonlyMap<string, readonly string[]>;
  /** Arcs between components, drawn from the components level on. */
  arcs?: readonly MapArc[];
  /** Bands between regions, drawn at the domains level only. */
  bands?: readonly MapArc[];
  /** More edges between cards ("card:<id>") or regions ("region:<id>"), with their types. */
  extraEdges?: readonly Edge[];
  extraEdgeTypes?: EdgeTypes;
  /** Node types for cards drawn differently, with `customizeCard`. */
  extraNodeTypes?: NodeTypes;
  /** Replaces the node of a card, such as a data store drawn with its tables. */
  customizeCard?(node: CardNode): Node;
  onSelectCard(id: string): void;
  /** Opens a component's page, on a double click on its card. */
  onOpenCard?(id: string): void;
  /** Region names open their domain when this is given. */
  onOpenRegion?(id: string): void;
  /** A region chosen, by zooming to it or by its name; given, its name selects instead of opening. */
  onSelectRegion?(id: string): void;
  /** The region drawn as selected. */
  selectedRegion?: string;
  /** The name of a system's frame selects it when this is given. */
  onSelectSystem?(id: string): void;
  /** Opens a system's page, from the name of its frame. */
  onOpenSystem?(id: string): void;
  /** The system drawn as selected. */
  selectedSystem?: string;
  /** What regions hold of the selection, such as a selected component, said when zoomed out. */
  regionNotes?: ReadonlyMap<string, string>;
  /**
   * A click on the map away from any card, region name or label, such as to clear a selection.
   * A drag that moves the map is not one.
   */
  onClickAway?(): void;
  onHoverCard?(id: string | undefined): void;
  onHoverRegion?(id: string | undefined): void;
  /** Where the camera stands on the first frame, before onInit. */
  defaultViewport?: Viewport;
  onInit?(flow: ReactFlowInstance): void;
  onMoveEnd?(viewport: Viewport): void;
  /** Whether the wheel zooms; otherwise it scrolls the page and zooms with Ctrl held. */
  zoomOnScroll?: boolean;
  /** Whether the overview of the whole map is drawn in a corner. */
  minimap?: boolean;
  /** Whether only what is in view is drawn, for a large or crowded map; by default when large. */
  cull?: boolean;
  /** More content on the map, such as marks placed with a ViewportPortal. */
  children?: ReactNode;
}

type ArcEdge = Edge<
  {
    curve: Arc;
    style: MapArc['style'];
    weight: number;
    emphasis: Emphasis;
    label?: ReactNode;
    labelAt?: { x: number; y: number };
    compact: boolean;
    labelShown: boolean;
    both: boolean;
    title?: string;
  },
  'map-arc'
>;

const NONE: readonly never[] = [];

const nodeTypes = { 'map-region': RegionView, 'map-system': SystemView, 'map-card': CardView };
const arcTypes = { 'map-arc': ArcView };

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

/**
 * The curve of an arc between two cards. On a map drawn whole it bends further when that keeps it
 * from passing under the other cards shown.
 */
export function cardArc(
  layout: MapLayout,
  from: Box,
  to: Box,
  shown: ReadonlySet<string>,
  bend?: number,
): Arc {
  if (bend !== undefined || layout.mode !== 'layered') return arc(from, to, bend);
  const others = [...shown].flatMap((id) => layout.cards.get(id) ?? []);
  return arc(from, to, clearBend(from, to, others));
}

/** The middle of an arc or band, where its label is, to bring it into view. */
export function arcMiddle(
  layout: MapLayout,
  sourceId: string,
  targetId: string,
  band = false,
  shown?: ReadonlySet<string>,
): { x: number; y: number } | undefined {
  const boxes = band ? layout.regions : layout.cards;
  const from = boxes.get(sourceId);
  const to = boxes.get(targetId);
  if (!from || !to) return undefined;
  if (band || !shown) return arc(from, to, band ? BAND_BEND : undefined).middle;
  return cardArc(layout, from, to, shown).middle;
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
  hinted,
  outside,
  marks,
  arcs = NONE,
  bands = NONE,
  extraEdges = NONE,
  extraEdgeTypes,
  extraNodeTypes,
  customizeCard,
  onSelectCard,
  onOpenCard,
  onOpenRegion,
  onSelectRegion,
  selectedRegion,
  onSelectSystem,
  onOpenSystem,
  selectedSystem,
  regionNotes,
  onClickAway,
  onHoverCard,
  onHoverRegion,
  defaultViewport,
  onInit,
  onMoveEnd,
  zoomOnScroll = true,
  minimap = true,
  cull,
  children,
}: MapCanvasProps) {
  const { model } = useModel();
  const flow = useReactFlow();
  const store = useStoreApi();
  const level = useLevel();
  const keep = useLevelPin();
  // Zoomed out, every region says as much as the smallest one drawn has room for, so that two
  // regions side by side never say different things.
  const smallest = useMemo(() => {
    const widths = [...layout.regions.values()]
      .filter((region) => region.members.some((id) => shown.has(id)))
      .map((region) => region.width);
    return widths.length > 0 ? Math.min(...widths) : 0;
  }, [layout, shown]);
  const room = useStore((state) => (smallest * state.transform[2] > 260 ? 2 : 1));
  // Labels keep their size on screen, so where they fit depends on the zoom, in coarse steps.
  const labelZoom = useStore((state) => Math.max(0.02, Math.round(state.transform[2] * 20) / 20));
  const wrapper = useRef<HTMLDivElement>(null);
  // Until the camera stands where the view wants it, the drawing stays hidden, so that the first
  // frame never shows the corner of the map at another level of detail.
  const [placed, setPlaced] = useState(false);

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
      ...(onOpenCard ? { openCard: onOpenCard } : {}),
      hoverCard: (id) => onHoverCard?.(id),
      hoverRegion: (id) => onHoverRegion?.(id),
      zoomToRegion: (id) => {
        const region = layout.regions.get(id);
        if (!region) return;
        // Zooming to a domain shows its components, also when the domains level is kept.
        if (keep?.pinned === 0) keep.pin(1);
        // The overview button goes away when the components appear; its title takes the focus.
        const hadFocus = wrapper.current?.contains(document.activeElement) ?? false;
        const camera = fitCamera(region, pane(), { min: 0.7, max: 1.05 });
        void flow
          .setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: motion(450) })
          .then(() => {
            if (!hadFocus) return;
            const node = wrapper.current?.querySelector(
              `.react-flow__node[data-id="${CSS.escape(regionNodeId(id))}"]`,
            );
            node?.querySelector<HTMLElement>('.map-region-title')?.focus({ preventScroll: true });
          });
      },
      ...(onOpenRegion ? { openRegion: onOpenRegion } : {}),
      ...(onSelectRegion ? { selectRegion: onSelectRegion } : {}),
      ...(onSelectSystem ? { selectSystem: onSelectSystem } : {}),
      ...(onOpenSystem ? { openSystem: onOpenSystem } : {}),
    };
  }, [
    model,
    layout,
    flow,
    keep,
    onSelectCard,
    onOpenCard,
    onHoverCard,
    onHoverRegion,
    onOpenRegion,
    onSelectRegion,
  ]);

  // The inspector beside the map can zoom it to a domain.
  useEffect(() => onMapZoom(actions.zoomToRegion), [actions]);

  // Whatever takes the keyboard focus comes into view. The map pans to it without zooming, so
  // that the level of detail, and with it the focused control, stays.
  const bringIntoView = (target: EventTarget) => {
    if (target instanceof Element) bringBoxIntoView(target.getBoundingClientRect());
  };
  // An opened label comes into view whole, with the list it hangs below its line, so that the
  // edge of the map cuts nothing off that it offers.
  const bringLabelIntoView = (target: EventTarget) => {
    const toggle = target instanceof Element ? target.closest('[data-edge-toggle]') : null;
    if (!toggle) return;
    requestAnimationFrame(() => {
      const list = toggle.closest('.map-edge')?.querySelector('.dm-interactions');
      if (toggle.getAttribute('aria-expanded') !== 'true' || !list) return;
      const head = toggle.getBoundingClientRect();
      const body = list.getBoundingClientRect();
      const left = Math.min(head.left, body.left);
      const top = Math.min(head.top, body.top);
      bringBoxIntoView(
        new DOMRect(
          left,
          top,
          Math.max(head.right, body.right) - left,
          Math.max(head.bottom, body.bottom) - top,
        ),
      );
    });
  };
  const bringBoxIntoView = (box: DOMRect) => {
    const area = wrapper.current?.getBoundingClientRect();
    if (!area) return;
    const margin = 24;
    const inside =
      box.left >= area.left + margin &&
      box.right <= area.right - margin &&
      box.top >= area.top + margin &&
      box.bottom <= area.bottom - margin;
    if (inside) return;
    const middle = flow.screenToFlowPosition({
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    });
    void flow.setCenter(middle.x, middle.y, {
      zoom: flow.getZoom(),
      duration: motion(200),
      interpolate: 'linear',
    });
  };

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
          selected: region.id === selectedRegion,
          ...(regionNotes?.has(region.id) ? { note: regionNotes.get(region.id) } : {}),
          room,
        },
        className: 'map-region-node',
        zIndex: 0,
        selectable: false,
        focusable: false,
        draggable: false,
      } satisfies RegionNode);
    }
    for (const frame of layout.systems.values()) {
      if (!frame.members.some((id) => shown.has(id))) continue;
      const region = layout.regions.get(frame.regionId);
      const selected = frame.systemId === selectedSystem;
      result.push({
        id: `system:${frame.key}`,
        type: 'map-system',
        position: { x: frame.x, y: frame.y },
        width: frame.width,
        height: frame.height,
        hidden: level === 0,
        data: {
          frame,
          slot: domainSlot(model, region?.domain ? region.id : undefined),
          emphasis: selected
            ? 'lit'
            : lit === undefined || frame.members.some((id) => lit.has(id))
              ? 'normal'
              : 'dim',
          selected,
        },
        className: 'map-system-node',
        zIndex: 1,
        selectable: false,
        focusable: false,
        draggable: false,
      } satisfies SystemNode);
    }
    for (const card of layout.cards.values()) {
      if (!shown.has(card.id)) continue;
      const region = layout.regions.get(card.regionId);
      const mark = marks?.get(card.id);
      const node: CardNode = {
        id: cardNodeId(card.id),
        type: 'map-card',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        hidden: level === 0,
        data: {
          componentId: card.id,
          slot: domainSlot(model, region?.domain ? region.id : undefined),
          emphasis:
            lit === undefined
              ? 'normal'
              : lit.has(card.id)
                ? 'lit'
                : hinted?.has(card.id)
                  ? 'hint'
                  : 'dim',
          active: active?.has(card.id) ?? false,
          ...(outside?.has(card.id) ? { outside: true } : {}),
          ...(mark ? { marks: mark } : {}),
        },
        className: 'map-card-node',
        zIndex: 2,
        selectable: false,
        focusable: false,
        draggable: false,
      };
      result.push(customizeCard ? customizeCard(node) : node);
    }
    return result;
  }, [
    layout,
    shown,
    model,
    level,
    lit,
    hinted,
    active,
    outside,
    marks,
    customizeCard,
    selectedRegion,
    selectedSystem,
    regionNotes,
    room,
  ]);

  // A curve depends only on the layout and the cards shown, so that pointing at a card or zooming
  // redraws the lines without working out again how each one keeps clear of the cards.
  const curves = useMemo(() => new Map<string, Arc>(), [layout, shown]);
  const edges = useMemo<Edge[]>(() => {
    const result: ArcEdge[] = [];
    const curveOf = (from: Box, to: Box, item: MapArc) => {
      const key = `${item.sourceId}>${item.targetId}>${item.bend ?? ''}`;
      let curve = curves.get(key);
      if (!curve) {
        curve = cardArc(layout, from, to, shown, item.bend);
        curves.set(key, curve);
      }
      return curve;
    };
    const chars = new Map<string, number>();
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
        zIndex: item.emphasis === 'lit' ? 3 : item.emphasis === 'hint' ? 2 : 1,
        selectable: false,
        focusable: false,
        data: {
          curve: band ? arc(from, to, item.bend ?? BAND_BEND) : curveOf(from, to, item),
          style: item.style,
          weight: item.weight ?? 1,
          emphasis: item.emphasis,
          ...(item.label !== undefined ? { label: item.label } : {}),
          ...(item.labelAt !== undefined ? { labelAt: item.labelAt } : {}),
          compact: item.compact === true,
          both: item.both === true,
          labelShown:
            item.pinned === true ||
            (item.labelled ?? (band || level === 2 || item.emphasis === 'lit')),
          ...(item.title !== undefined ? { title: item.title } : {}),
        },
      };
      if (item.labelChars !== undefined) chars.set(edge.id, item.labelChars);
      result.push(edge);
    };
    for (const item of arcs) add(item, false);
    // The labels shown on lines between cards keep clear of one another, and of the cards when
    // they can; the lit ones choose first.
    const labelled = result.filter(
      (edge) =>
        edge.data?.style !== 'band' &&
        edge.data?.labelShown === true &&
        edge.data.label !== undefined &&
        edge.data.labelAt === undefined,
    );
    if (labelled.length > 1) {
      const lit = (edge: ArcEdge) => (edge.data?.emphasis === 'lit' ? 0 : 1);
      const places = placeArcLabels(
        [...labelled]
          .sort((a, b) => lit(a) - lit(b))
          .flatMap((edge) =>
            edge.data
              ? [{ key: edge.id, curve: edge.data.curve, chars: chars.get(edge.id) ?? 24 }]
              : [],
          ),
        [...shown].flatMap((id) => layout.cards.get(id) ?? []),
        labelZoom,
      );
      for (const edge of labelled) {
        const at = places.get(edge.id);
        if (at && edge.data) edge.data = { ...edge.data, labelAt: at };
      }
    }
    for (const item of bands) add(item, true);
    return [...result, ...extraEdges];
  }, [layout, shown, curves, arcs, bands, extraEdges, level, labelZoom]);

  // Zoomed in, most of the map is the inside of a region, around its cards.
  const clickAway: NodeMouseHandler = (event, node) => {
    if (
      node.type === 'map-region' &&
      !(event.target instanceof Element && event.target.closest('button'))
    )
      onClickAway?.();
  };

  const edgeTypes = useMemo(() => ({ ...extraEdgeTypes, ...arcTypes }), [extraEdgeTypes]);
  const allNodeTypes = useMemo(
    () => (extraNodeTypes ? { ...extraNodeTypes, ...nodeTypes } : nodeTypes),
    [extraNodeTypes],
  );

  return (
    <MapActionsContext.Provider value={actions}>
      <div
        ref={wrapper}
        className={`map-canvas map-level-${level}${placed ? '' : ' map-unplaced'}`}
        onFocus={(event) => bringIntoView(event.target)}
        onClick={(event) => bringLabelIntoView(event.target)}
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (!(next instanceof Node && wrapper.current?.contains(next))) onHoverCard?.(undefined);
        }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={allNodeTypes}
          edgeTypes={edgeTypes}
          {...(defaultViewport ? { defaultViewport } : {})}
          onInit={(instance) => {
            onInit?.(instance);
            requestAnimationFrame(() => setPlaced(true));
          }}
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
          zoomActivationKeyCode={null}
          onlyRenderVisibleElements={cull ?? layout.mode === 'grid'}
          {...(onClickAway ? { onPaneClick: () => onClickAway(), onNodeClick: clickAway } : {})}
          // Hover handlers also give nodes pointer events, which their buttons need.
          onNodeMouseEnter={(_, node) => {
            if (node.type === 'map-card') onHoverCard?.((node as CardNode).data.componentId);
            else if (node.type === 'map-region')
              onHoverRegion?.((node as RegionNode).data.region.id);
          }}
          onNodeMouseLeave={(event, node) => {
            if (node.type === 'map-card') onHoverCard?.(undefined);
            // Moving onto the label of one of its bands keeps the region's bands.
            else if (
              node.type === 'map-region' &&
              !(
                event.relatedTarget instanceof Element &&
                event.relatedTarget.closest('.map-arc-label')
              )
            )
              onHoverRegion?.(undefined);
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Controls showInteractive={false} position="bottom-left" />
          {children}
          {minimap && (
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
          )}
        </ReactFlow>
      </div>
    </MapActionsContext.Provider>
  );
}

function ArcView({ data }: EdgeProps<ArcEdge>) {
  if (!data) return null;
  const { curve, style, weight, emphasis, label, labelAt, compact, labelShown, both, title } = data;
  const at = labelAt ?? curve.middle;
  const band = style === 'band';
  const width = band ? 2 + Math.sqrt(weight) * 2.2 : emphasis === 'lit' ? 2.4 : 1.6;
  return (
    <>
      <g className={`map-arc map-arc-${style} map-is-${emphasis}`}>
        {title && <title>{title}</title>}
        <path d={curve.path} className="map-arc-line" style={{ strokeWidth: width }} />
        {/* Where it starts, so that a line coming out from under a card does not seem to. */}
        {!band && (
          <circle
            className="map-arc-tail"
            r={3}
            style={{
              transform: `translate(${curve.start.x}px, ${curve.start.y}px) scale(var(--inv, 1))`,
            }}
          />
        )}
        <path
          d="M0,0 L-11,-5.5 L-11,5.5 Z"
          className="map-arc-head"
          style={{
            transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(calc(var(--inv, 1) * ${band ? 1.6 : 1}))`,
          }}
        />
        {both && (
          <path
            d="M0,0 L-11,-5.5 L-11,5.5 Z"
            className="map-arc-head"
            style={{
              transform: `translate(${curve.start.x}px, ${curve.start.y}px) rotate(${startAngle(curve)}deg) scale(calc(var(--inv, 1) * ${band ? 1.6 : 1}))`,
            }}
          />
        )}
      </g>
      {/* Labels come after the cards in the document, so that the Tab key reaches cards first. */}
      {label !== undefined && labelShown && (
        <ViewportPortal>
          <div
            className={`map-arc-label map-arc-label-${style} map-is-${emphasis}${compact ? ' map-is-compact' : ''} nodrag nopan`}
            style={{
              transform: `translate(${at.x}px, ${at.y}px) scale(var(--inv, 1)) translate(-50%, -16px)`,
            }}
          >
            {label}
          </div>
        </ViewportPortal>
      )}
    </>
  );
}

/** The direction out of a curve at its start, in degrees, for an arrowhead there. */
function startAngle(curve: Arc): number {
  return (
    (Math.atan2(curve.start.y - curve.control.y, curve.start.x - curve.control.x) * 180) / Math.PI
  );
}

/**
 * Buttons for the domains, the components or their details. Where the map lets the reader keep a
 * level, Auto comes first: it follows the zoom and marks the level shown lightly, and a level
 * chosen is kept whatever the zoom, until Auto is chosen again. Choosing a level leaves the
 * camera where it is, as the reader chooses it to see more of what is in view; only cards too
 * small to read there bring the camera in to the level's own zoom, around the same point. Where a
 * level cannot be kept, its button zooms to it.
 */
export function LevelControl({ domains }: { domains?: () => Camera | undefined }) {
  const flow = useReactFlow();
  const level = useLevel();
  const keep = useLevelPin();
  const go = (index: number) => {
    const zoom = LEVELS[index]?.zoom ?? 1;
    if (keep) {
      keep.pin(index as Level);
      if (index > 0 && flow.getZoom() < (LEVEL_RETURNS[0] ?? 0))
        void flow.zoomTo(zoom, { duration: motion(400) });
      return;
    }
    // On a large map the domains need less than the usual zoom to be seen together.
    const whole = index === 0 ? domains?.() : undefined;
    if (whole && whole.zoom < zoom)
      void flow.setCenter(whole.x, whole.y, { zoom: whole.zoom, duration: motion(400) });
    else void flow.zoomTo(zoom, { duration: motion(400) });
  };
  const auto = keep !== undefined && keep.pinned === undefined;
  return (
    <nav className="segmented map-levels" aria-label="Level of detail">
      {keep && (
        <button
          type="button"
          aria-pressed={auto}
          title="Follow the zoom"
          onClick={() => keep.pin(undefined)}
        >
          Auto
        </button>
      )}
      {LEVELS.map((item, index) => (
        <button
          key={item.name}
          type="button"
          // The level shown is current; pressed is the one chosen, unless Auto is.
          aria-pressed={keep ? keep.pinned === index : level === index}
          aria-current={level === index ? 'true' : undefined}
          className={auto && level === index ? 'map-level-shown' : undefined}
          title={keep ? `Keep the ${item.name.toLowerCase()} level` : undefined}
          onClick={() => go(index)}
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
    <Bubble label="Legend" className="map-legend">
      <ul>
        {items.map(([style, text]) => (
          <li key={style}>
            <svg width="34" height="10" aria-hidden="true" className={`map-legend-${style}`}>
              <path d="M1,5 H33" />
            </svg>
            {text}
          </li>
        ))}
        <li>
          <span className="map-legend-places">
            <PlaceTag place={{ site: 'cloud' }} />
            <PlaceTag place={{ site: 'datacenter' }} />
          </span>
          Where it runs, as deployed: its cloud provider, or on-premise
        </li>
      </ul>
    </Bubble>
  );
}
