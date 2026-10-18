import {
  interactionStyle,
  summarizeCounts,
  type Count,
  type DatasetModel,
  type InteractionStyle,
} from '@domain-map/core';
import {
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type RefObject,
} from 'react';
import { useModel } from '../../app/dataset.tsx';
import { buildHash, navigate, parseHash, routeHash, useRoute } from '../../app/router.ts';
import { PairLink } from '../../components/links.tsx';
import { useMapLayout } from '../../diagram/map/cache.ts';
import {
  cameraView,
  fitCamera,
  focusCamera,
  LAYERED_LIMIT,
  overlaps,
  placeBandLabels,
  placeGraph,
  regionTraffic,
  type Camera,
  type MapBand,
  type MapLayout,
  type Size,
} from '../../diagram/map/layout.ts';
import {
  arcMiddle,
  LevelControl,
  MapCanvas,
  MapLegend,
  motion,
  type MapArc,
} from '../../diagram/map/MapCanvas.tsx';
import { LEVEL_STEPS } from '../../diagram/map/views.tsx';
import { boundsOf } from '../../diagram/paths.ts';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import type { GraphData, GraphEdge } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import { cameraKey, keepCamera, keptCamera } from './camera.ts';
import { ContractChips } from './ContractChips.tsx';

/** Where the map was looked at last, kept while the dataset is open. */
/** The zoom of a component page, which fits the neighborhood within these limits. */
const FOCUS_ZOOM = { min: 0.8, max: 1.35 };
/** The overview starts with the components drawn, so at the components level at least. */
const OVERVIEW_ZOOM = { min: LEVEL_STEPS[0] + 0.03, max: 1.05 };

export default function MapGraph(props: GraphRendererProps) {
  return (
    <ReactFlowProvider>
      <MapDiagram {...props} />
    </ReactFlowProvider>
  );
}

function MapDiagram(props: GraphRendererProps) {
  const { graph } = props;
  const { model } = useModel();
  const route = useRoute();
  const state = useMapLayout(model);
  const container = useRef<HTMLDivElement>(null);
  const focus = graph.focusId !== undefined;

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

  const large =
    state.status === 'ready' ? state.layout.mode === 'grid' : model.components.size > LAYERED_LIMIT;
  return (
    <>
      <div className="dm-toolbar">
        <LevelControl
          {...(state.status === 'ready'
            ? {
                domains: () => {
                  const box = container.current?.getBoundingClientRect();
                  return fitCamera(
                    boundsOf(placeGraph(state.layout, graph).regions),
                    { width: box?.width ?? 800, height: box?.height ?? 600 },
                    { min: 0.02, max: 1 },
                  );
                },
              }
            : {})}
        />
        <MapLegend />
        <label className="map-contracts-toggle">
          <input
            type="checkbox"
            checked={props.state['contracts'] === 'on'}
            onChange={(event) => {
              const next: Record<string, string> = { ...props.state };
              if (event.target.checked) next['contracts'] = 'on';
              else delete next['contracts'];
              props.onStateChange(next, { replace: true });
            }}
          />
          Contracts on the lines
        </label>
        {focus && <p className="dm-note map-note">Hold Ctrl and scroll, or pinch, to zoom.</p>}
      </div>
      {large && (
        <p className="dm-note">
          {model.components.size.toLocaleString('en')} components are too many to draw every
          relationship. Point at a component to see its relationships, or open it to see its
          neighborhood.
        </p>
      )}
      <div
        ref={container}
        className={`${DIAGRAM_CLASS} map-diagram${focus ? ' dm-focus' : ''}`}
        aria-busy={state.status === 'pending'}
        aria-label="Map of the components by domain"
        role="group"
      >
        {state.status === 'pending' && (
          <p className="dm-status" role="status">
            Drawing the map of {model.components.size.toLocaleString('en')} components...
          </p>
        )}
        {state.status === 'failed' && (
          <p className="dm-status dm-failed" role="alert">
            The map could not be drawn ({state.message}).{' '}
            <a href={routeHash(route, { graph: 'list' })}>Show the list</a>, which has the same
            information.
          </p>
        )}
        {state.status === 'ready' && (
          <MapStage {...props} layout={state.layout} container={container} />
        )}
      </div>
    </>
  );
}

interface StageProps extends GraphRendererProps {
  layout: MapLayout;
  /** The stage element, which the test controller is registered on. */
  container: RefObject<HTMLDivElement | null>;
}

function MapStage({
  graph,
  layout,
  container,
  expandedEdges,
  onToggleEdge,
  onSelectComponent,
  onOpenPair,
  selection,
  onSelectDomain,
  state,
}: StageProps) {
  const { model } = useModel();
  const flow = useReactFlow();
  const [hoveredCard, setHoveredCard] = useState<string>();
  const [hoveredRegion, setHoveredRegion] = useState<string>();
  const focusId = graph.focusId;
  const large = layout.mode === 'grid';

  const shown = useMemo(() => new Set(graph.nodes.map((node) => node.id)), [graph.nodes]);
  const distances = useMemo(() => {
    const result = new Map<string, number>();
    for (const node of graph.nodes)
      if (node.distance !== undefined) result.set(node.id, node.distance);
    return result;
  }, [graph.nodes]);
  const edgesByKey = useMemo(
    () => new Map(graph.edges.map((edge) => [edge.key, edge])),
    [graph.edges],
  );
  const styles = useMemo(() => edgeStyles(model, graph.edges), [model, graph.edges]);
  const near = useMemo(() => neighborhoodEdges(graph, distances), [graph, distances]);
  // The card under the pointer, or else the one the page has selected, lights its arcs.
  const selectedCard = selection?.kind === 'component' ? selection.id : undefined;
  const pointed = hoveredCard ?? selectedCard;
  const touching = useMemo(
    () =>
      pointed === undefined
        ? []
        : graph.edges.filter((edge) => edge.sourceId === pointed || edge.targetId === pointed),
    [graph.edges, pointed],
  );

  // A component page lights the neighborhood and dims the rest; pointing at a card lights the
  // cards at the other ends of its arcs.
  const lit = useMemo(() => {
    if (focusId === undefined && pointed === undefined) return undefined;
    const result = new Set<string>(distances.keys());
    if (pointed !== undefined) {
      result.add(pointed);
      for (const edge of touching) {
        result.add(edge.sourceId);
        result.add(edge.targetId);
      }
    }
    return result;
  }, [focusId, pointed, distances, touching]);
  const active = useMemo(() => {
    if (focusId !== undefined) return new Set([focusId]);
    if (selection?.kind === 'component') return new Set([selection.id]);
    if (selection?.kind === 'pair') return new Set([selection.sourceId, selection.targetId]);
    return undefined;
  }, [focusId, selection]);
  // On a component page the rest of the map is only the surroundings of the neighborhood.
  const outside = useMemo(
    () =>
      focusId === undefined ? undefined : new Set([...shown].filter((id) => !distances.has(id))),
    [focusId, shown, distances],
  );

  // An expanded edge lists its interactions while it is the one just expanded, or while the
  // pointer or the focus is on it, so that expanding many does not bury the map. "Expand all"
  // asks for everything: every line and band is open and lists its interactions, at every level.
  const everything = useMemo(
    () => graph.edges.length > 0 && graph.edges.every((edge) => expandedEdges.has(edge.key)),
    [graph.edges, expandedEdges],
  );
  const [lastToggled, setLastToggled] = useState<string>();
  const toggle = useCallback(
    (key: string) => {
      setLastToggled(expandedEdges.has(key) ? undefined : key);
      onToggleEdge(key);
    },
    [expandedEdges, onToggleEdge],
  );
  const zoom = useStore((state) => Math.max(0.02, Math.round(state.transform[2] * 20) / 20));

  const arcs = useMemo<MapArc[]>(() => {
    const hovered = new Set(touching.map((edge) => edge.key));
    // A large map draws only the arcs of the neighborhood and of the card under the pointer.
    const drawn = large
      ? [...new Set([...graph.edges.filter((edge) => near.has(edge.key)), ...touching])]
      : graph.edges;
    const quiet = focusId !== undefined || hoveredCard !== undefined;
    return drawn.map((edge) => {
      const expanded = expandedEdges.has(edge.key);
      return {
        key: edge.key,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        style: styles.get(edge.key) ?? 'call',
        emphasis: near.has(edge.key) || hovered.has(edge.key) ? 'lit' : quiet ? 'dim' : 'normal',
        pinned: expanded,
        labelChars: labelWidth(model, edge),
        label: (
          <EdgeLabel
            edge={edge}
            model={model}
            expanded={expanded}
            justToggled={everything || lastToggled === edge.key}
            onToggle={toggle}
            onOpenPair={onOpenPair}
          />
        ),
      };
    });
  }, [
    graph.edges,
    touching,
    large,
    near,
    focusId,
    hoveredCard,
    expandedEdges,
    everything,
    styles,
    model,
    lastToggled,
    toggle,
    onOpenPair,
  ]);

  // The lines drawn, for layers over them.
  const drawnEdges = useMemo(() => {
    const keys = new Set(arcs.map((item) => item.key));
    return graph.edges.filter((edge) => keys.has(edge.key));
  }, [arcs, graph.edges]);

  const traffic = useMemo(
    () => regionTraffic(graph.edges, (id) => layout.cards.get(id)?.regionId),
    [graph.edges, layout],
  );
  // A large map draws the bands of the region under the pointer or the focus, and expanded ones.
  const shownTraffic = useMemo(
    () =>
      traffic.filter(
        (band) =>
          !large ||
          band.sourceId === hoveredRegion ||
          band.targetId === hoveredRegion ||
          everything ||
          expandedEdges.has(band.key),
      ),
    [traffic, large, hoveredRegion, expandedEdges, everything],
  );
  const places = useMemo(
    () =>
      placeBandLabels(
        shownTraffic.map((band) => ({
          key: band.key,
          sourceId: band.sourceId,
          targetId: band.targetId,
          count: band.count,
          chars: Math.max(
            `> ${band.count} interactions`.length,
            protocolSummary(band.protocols).length,
          ),
        })),
        layout,
        zoom,
        (region) => {
          const width = region.width * zoom;
          return width > 260
            ? { width: 300, height: 120 }
            : width > 120
              ? { width: width * 0.9, height: 48 }
              : { width: width * 0.9, height: 20 };
        },
      ),
    [shownTraffic, layout, zoom],
  );
  const bands = useMemo<MapArc[]>(
    () =>
      shownTraffic.map((band) => ({
        key: band.key,
        sourceId: band.sourceId,
        targetId: band.targetId,
        style: 'band',
        weight: band.count,
        emphasis:
          hoveredRegion === undefined
            ? 'normal'
            : band.sourceId === hoveredRegion || band.targetId === hoveredRegion
              ? 'lit'
              : 'dim',
        ...(places.has(band.key)
          ? {
              labelAt: places.get(band.key),
              compact: places.get(band.key)?.compact === true,
            }
          : {}),
        label: (
          <BandLabel
            band={band}
            layout={layout}
            model={model}
            expanded={everything || expandedEdges.has(band.key)}
            justToggled={everything || lastToggled === band.key}
            compact={places.get(band.key)?.compact === true}
            onToggle={toggle}
          />
        ),
      })),
    [
      shownTraffic,
      hoveredRegion,
      expandedEdges,
      everything,
      layout,
      model,
      places,
      lastToggled,
      toggle,
    ],
  );

  const pane = useCallback((): Size => {
    const box = container.current?.getBoundingClientRect();
    return { width: box?.width ?? 800, height: box?.height ?? 600 };
  }, [container]);

  const overviewCamera = useCallback(
    (size: Size): Camera => {
      const placed = placeGraph(layout, graph);
      return fitCamera(boundsOf(placed.regions), size, OVERVIEW_ZOOM);
    },
    [layout, graph],
  );

  // Where the camera stands: on a component page around the component and its neighborhood, on
  // the overview over the whole map, or at the components level when it is too large to be seen
  // whole. The map starts there from its first frame, so that it never shows another place or
  // another level of detail on the way.
  const cameraFor = useCallback(
    (size: Size): Camera => {
      const card = focusId === undefined ? undefined : layout.cards.get(focusId);
      if (!card) return overviewCamera(size);
      const around = [...distances.keys()].flatMap((id) => layout.cards.get(id) ?? []);
      return focusCamera(card, around, size, FOCUS_ZOOM);
    },
    [focusId, layout, distances, overviewCamera],
  );
  // Back to a map page finds the camera where it was left in this tab.
  const [initialViewport] = useState<Viewport>(() => {
    const size = pane();
    const kept = keptCamera(cameraKey(window.location.hash), size);
    if (kept) return kept;
    const camera = cameraFor(size);
    return {
      x: size.width / 2 - camera.x * camera.zoom,
      y: size.height / 2 - camera.y * camera.zoom,
      zoom: camera.zoom,
    };
  });
  // Once the pane has its final size, the camera settles there without moving.
  const onInit = useCallback(
    (instance: ReactFlowInstance) => {
      const size = pane();
      const kept = keptCamera(cameraKey(window.location.hash), size);
      if (kept) {
        void instance.setViewport(kept, { duration: 0 });
        return;
      }
      const camera = cameraFor(size);
      void instance.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 0 });
    },
    [pane, cameraFor],
  );
  const onMoveEnd = useCallback(
    (viewport: Viewport) => keepCamera(cameraKey(window.location.hash), viewport, pane()),
    [pane],
  );

  // Filters only hide cards. When none of the remaining ones is in view, the map shows them.
  const filtered = useRef(false);
  useEffect(() => {
    if (!filtered.current) {
      filtered.current = true;
      return;
    }
    const size = pane();
    const { x, y, zoom } = flow.getViewport();
    const view = cameraView(
      { x: (size.width / 2 - x) / zoom, y: (size.height / 2 - y) / zoom, zoom },
      size,
    );
    if (placeGraph(layout, graph).cards.some((card) => overlaps(card, view))) return;
    const camera = overviewCamera(size);
    void flow.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: motion(300) });
    // Only a change of the drawn components matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // The test controller brings a component or an edge into view, zoomed in far enough for its
  // name or its label and toggle to be drawn.
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (key) => {
        const box = element.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight)
          element.scrollIntoView({ block: 'center' });
        const card = layout.cards.get(key);
        if (card && shown.has(key)) {
          void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
            zoom: Math.max(flow.getZoom(), 1),
            duration: 0,
          });
          return;
        }
        const band = traffic.find((item) => item.key === key);
        if (band) {
          const middle = arcMiddle(layout, band.sourceId, band.targetId, true);
          setHoveredRegion(band.sourceId);
          if (middle)
            void flow.setCenter(middle.x, middle.y, {
              zoom: Math.min(flow.getZoom(), 0.5),
              duration: 0,
            });
          return;
        }
        const edge = edgesByKey.get(key);
        if (!edge) return;
        if (large && !near.has(key)) setHoveredCard(edge.sourceId);
        const middle = arcMiddle(layout, edge.sourceId, edge.targetId, false, shown);
        if (middle)
          void flow.setCenter(middle.x, middle.y, {
            zoom: Math.max(flow.getZoom(), 1.15),
            duration: 0,
          });
      },
    });
  }, [container, layout, shown, traffic, edgesByKey, near, large, flow]);

  const openRegion = useCallback((id: string) => {
    // The address at the time of the click, so that the callback stays the same.
    const route = parseHash(window.location.hash);
    navigate(
      route.name === 'overview'
        ? routeHash(route, { domain: id })
        : buildHash([], route.params, { domain: id }),
    );
  }, []);
  const selectedRegion = selection?.kind === 'domain' ? selection.id : undefined;

  return (
    <MapCanvas
      layout={layout}
      shown={shown}
      {...(active ? { active } : {})}
      {...(lit ? { lit } : {})}
      {...(outside ? { outside } : {})}
      arcs={arcs}
      bands={bands}
      onSelectCard={onSelectComponent}
      onOpenRegion={openRegion}
      {...(onSelectDomain ? { onSelectRegion: onSelectDomain } : {})}
      {...(selectedRegion ? { selectedRegion } : {})}
      onHoverCard={setHoveredCard}
      onHoverRegion={setHoveredRegion}
      defaultViewport={initialViewport}
      onInit={onInit}
      onMoveEnd={onMoveEnd}
      zoomOnScroll={focusId === undefined}
    >
      {state['contracts'] === 'on' && <ContractChips edges={drawnEdges} layout={layout} />}
    </MapCanvas>
  );
}

/**
 * The arcs a component page lights: the interactions its neighborhood follows, out of the
 * components downstream and into the components upstream, up to the depth shown.
 */
function neighborhoodEdges(graph: GraphData, distances: ReadonlyMap<string, number>) {
  const keys = new Set<string>();
  if (graph.focusId === undefined) return keys;
  let down = 1;
  let up = 1;
  for (const distance of distances.values()) {
    down = Math.max(down, distance);
    up = Math.max(up, -distance);
  }
  for (const edge of graph.edges) {
    const source = distances.get(edge.sourceId);
    const target = distances.get(edge.targetId);
    if (source === undefined || target === undefined) continue;
    if ((source >= 0 && source < down) || (target <= 0 && -target < up)) keys.add(edge.key);
  }
  return keys;
}

/** How an edge is drawn: the way most of its interactions move things. */
function edgeStyles(
  model: DatasetModel,
  edges: readonly GraphEdge[],
): Map<string, InteractionStyle> {
  const result = new Map<string, InteractionStyle>();
  for (const edge of edges) {
    const counts = new Map<InteractionStyle, number>();
    for (const id of edge.interactionIds) {
      const interaction = model.interactions.get(id);
      if (!interaction) continue;
      const style = interactionStyle(model, interaction);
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
    result.set(edge.key, best);
  }
  return result;
}

/** "http ×5, grpc", or "kafka" for a single interaction. */
function protocolSummary(counts: readonly Count[]): string {
  const only = counts.length === 1 ? counts[0] : undefined;
  return only && only.count === 1 ? only.value : summarizeCounts(counts);
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

const nameOf = (model: DatasetModel, id: string) => model.components.get(id)?.name ?? id;

/**
 * The label of an edge between components: what happens and how. It expands into the
 * interactions behind it.
 */
function EdgeLabel({
  edge,
  model,
  expanded,
  justToggled,
  onToggle,
  onOpenPair,
}: {
  edge: GraphEdge;
  model: DatasetModel;
  expanded: boolean;
  justToggled: boolean;
  onToggle(key: string): void;
  onOpenPair(sourceId: string, targetId: string): void;
}) {
  const [near, nearProps] = useNear();
  const names = edge.interactionIds.map((id) => model.interactions.get(id)?.name ?? id);
  const what =
    names.slice(0, 2).join(', ') + (names.length > 2 ? `, +${names.length - 2} more` : '');
  const count = edge.interactionIds.length;
  const between = `from ${nameOf(model, edge.sourceId)} to ${nameOf(model, edge.targetId)}`;
  return (
    <div
      className={expanded ? 'map-edge map-is-expanded' : 'map-edge'}
      data-edge-key={edge.key}
      data-source-id={edge.sourceId}
      data-target-id={edge.targetId}
      data-interaction-count={count}
      {...nearProps}
    >
      <button
        type="button"
        className="map-edge-toggle"
        data-edge-toggle
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${count} interaction${count === 1 ? '' : 's'} ${between}`}
        title={names.join('\n')}
        onClick={() => onToggle(edge.key)}
      >
        <span className="map-edge-marker" aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
        <span className="map-edge-lines">
          <span>{shorten(what, 40)}</span>
          <span className="map-edge-tech">{protocolSummary(edge.protocols)}</span>
        </span>
      </button>
      {expanded && (justToggled || near) && (
        <div className="dm-interactions">
          <ul>
            {edge.interactionIds.map((interactionId) => {
              const interaction = model.interactions.get(interactionId);
              if (!interaction) return null;
              return (
                <li key={interactionId} data-interaction-id={interactionId}>
                  <span className="interaction-name">{interaction.name ?? interactionId}</span>{' '}
                  <span className="pattern">
                    {interaction.protocol}, {interaction.pattern}
                  </span>
                  {interaction.environmentIds?.length ? (
                    <span className="environments">
                      {' '}
                      only in {interaction.environmentIds.join(', ')}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="link-button small"
            onClick={() => onOpenPair(edge.sourceId, edge.targetId)}
          >
            details
          </button>
        </div>
      )}
    </div>
  );
}

/** The label of the traffic between two regions; it expands into the edges behind it. */
function BandLabel({
  band,
  layout,
  model,
  expanded,
  justToggled,
  compact,
  onToggle,
}: {
  band: MapBand;
  layout: MapLayout;
  model: DatasetModel;
  expanded: boolean;
  justToggled: boolean;
  compact: boolean;
  onToggle(key: string): void;
}) {
  const [near, nearProps] = useNear();
  const regionName = (id: string) => layout.regions.get(id)?.name ?? id;
  const between = `from ${regionName(band.sourceId)} to ${regionName(band.targetId)}`;
  return (
    <div
      className={expanded ? 'map-edge map-is-expanded' : 'map-edge'}
      data-edge-key={band.key}
      {...nearProps}
    >
      <button
        type="button"
        className="map-edge-toggle"
        data-edge-toggle
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${band.members.length} connection${band.members.length === 1 ? '' : 's'} ${between}`}
        onClick={() => onToggle(band.key)}
      >
        <span className="map-edge-marker" aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
        <span className="map-edge-lines">
          <span>
            {compact ? band.count : `${band.count} interaction${band.count === 1 ? '' : 's'}`}
          </span>
          <span className="map-edge-tech">{protocolSummary(band.protocols)}</span>
        </span>
      </button>
      {expanded && (justToggled || near) && (
        <div className="dm-interactions">
          <ul>
            {band.members.map((member) => (
              <li key={member.key}>
                <PairLink first={member.sourceId} second={member.targetId}>
                  {nameOf(model, member.sourceId)} → {nameOf(model, member.targetId)}
                </PairLink>{' '}
                <span className="pattern">
                  {member.interactionIds.length} interaction
                  {member.interactionIds.length === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** How many characters wide an edge's label is: its names, or its protocols if longer. */
function labelWidth(model: DatasetModel, edge: GraphEdge): number {
  const names = edge.interactionIds.map((id) => model.interactions.get(id)?.name ?? id);
  const what =
    names.slice(0, 2).join(', ') + (names.length > 2 ? `, +${names.length - 2} more` : '');
  return Math.max(Math.min(what.length, 40), protocolSummary(edge.protocols).length);
}

/** Whether the pointer or the keyboard focus is on an element, with the handlers that tell. */
function useNear(): [
  boolean,
  Pick<HTMLAttributes<HTMLDivElement>, 'onMouseEnter' | 'onMouseLeave' | 'onFocus' | 'onBlur'>,
] {
  const [pointer, setPointer] = useState(false);
  const [focus, setFocus] = useState(false);
  return [
    pointer || focus,
    {
      onMouseEnter: () => setPointer(true),
      onMouseLeave: () => setPointer(false),
      onFocus: () => setFocus(true),
      onBlur: (event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node && event.currentTarget.contains(next))) setFocus(false);
      },
    },
  ];
}
