import {
  interactionStyle,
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
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useModel } from '../../app/dataset.tsx';
import { buildHash, navigate, parseHash, routeHash, useRoute } from '../../app/router.ts';
import { PairLink } from '../../components/links.tsx';
import { useMapLayout } from '../../diagram/map/cache.ts';
import {
  cameraView,
  CROWDED_LINES,
  fitCamera,
  focusCamera,
  joinDirections,
  LAYERED_LIMIT,
  outlineBands,
  overlaps,
  placeBandLabels,
  placeGraph,
  regionTraffic,
  type Arrangement,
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
import { LevelPins } from '../../diagram/map/level.tsx';
import { LEVEL_STEPS } from '../../diagram/map/views.tsx';
import { boundsOf } from '../../diagram/paths.ts';
import { FullscreenButton } from '../../diagram/Fullscreen.tsx';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import type { GraphData, GraphEdge } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import { cameraKey, keepCamera, keptCamera } from './camera.ts';
import { lineContracts, type InteractionContract, type LineContracts } from './contracts.ts';

/** Where the map was looked at last, kept while the dataset is open. */
/** The zoom of a component page, which fits the neighborhood within these limits. */
const FOCUS_ZOOM = { min: 0.8, max: 1.35 };
/** The overview starts with the components drawn, so at the components level at least. */
const OVERVIEW_ZOOM = { min: LEVEL_STEPS[0] + 0.03, max: 1.05 };

export default function MapGraph(props: GraphRendererProps) {
  return (
    <ReactFlowProvider>
      <LevelPins area="graph">
        <MapDiagram {...props} />
      </LevelPins>
    </ReactFlowProvider>
  );
}

function MapDiagram(props: GraphRendererProps) {
  const { graph } = props;
  const { model } = useModel();
  const route = useRoute();
  const state = useMapLayout(model, undefined, arrangementOf(props.state['layout']));
  const container = useRef<HTMLDivElement>(null);
  const focus = graph.focusId !== undefined;

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

  const large =
    state.status === 'ready' ? state.layout.mode === 'grid' : model.components.size > LAYERED_LIMIT;
  const crowded = !large && graph.edges.length > CROWDED_LINES;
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
        {/* The map takes the screen with the inspector beside it, where the page has one. */}
        <FullscreenButton
          target={() => container.current?.closest('.map-page') ?? container.current}
        />
        <label className="map-labels-toggle">
          <input
            type="checkbox"
            checked={props.state['labels'] !== 'off'}
            onChange={(event) => {
              const next: Record<string, string> = { ...props.state };
              if (event.target.checked) delete next['labels'];
              else next['labels'] = 'off';
              props.onStateChange(next, { replace: true });
            }}
          />
          Labels on the lines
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
      {crowded && (
        <p className="dm-note">
          {graph.edges.length.toLocaleString('en')} connections are too many to draw at once. Point
          at a domain or a component, or select one, to see its connections.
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
  onSelectComponent,
  onOpenPair,
  selection,
  onSelectDomain,
  state,
}: StageProps) {
  const { model } = useModel();
  const flow = useReactFlow();
  const route = useRoute();
  // Labels are on unless the reader turned them off; the contracts add what they say to them.
  const labelsOn = state['labels'] !== 'off';
  const contracts = useMemo(
    () =>
      lineContracts(model, graph.edges, (segments, extra) =>
        buildHash(segments, route.params, extra),
      ),
    [model, graph.edges, route.params],
  );
  const [hoveredCard, setHoveredCard] = useState<string>();
  const [hoveredRegion, setHoveredRegion] = useState<string>();
  const focusId = graph.focusId;
  // A map too large to lay out in layers, or with too many lines to follow, draws its lines on
  // demand.
  const sparse = layout.mode === 'grid' || graph.edges.length > CROWDED_LINES;
  const selectedRegion = selection?.kind === 'domain' ? selection.id : undefined;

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

  // One label is open at a time, a line's or a band's, until it is closed or another opens;
  // where the pointer is changes nothing.
  const [open, setOpen] = useState<string>();
  const toggle = useCallback(
    (key: string) => setOpen((current) => (current === key ? undefined : key)),
    [],
  );
  // The lines of what the page is about or has selected, which a sparse map draws as well.
  const labelled = useMemo(() => {
    const keys = new Set(near);
    for (const edge of graph.edges) {
      const ends = [edge.sourceId, edge.targetId];
      if (selectedCard !== undefined && ends.includes(selectedCard)) keys.add(edge.key);
      if (
        selection?.kind === 'pair' &&
        ends.includes(selection.sourceId) &&
        ends.includes(selection.targetId)
      )
        keys.add(edge.key);
    }
    return keys;
  }, [near, graph.edges, selectedCard, selection]);
  const zoom = useStore((state) => Math.max(0.02, Math.round(state.transform[2] * 20) / 20));

  const arcs = useMemo<MapArc[]>(() => {
    const hovered = new Set(touching.map((edge) => edge.key));
    // A sparse map draws only the arcs of the neighborhood, of the card under the pointer and of
    // what is selected.
    const drawn = sparse
      ? [
          ...new Set([
            ...graph.edges.filter((edge) => near.has(edge.key) || labelled.has(edge.key)),
            ...touching,
          ]),
        ]
      : graph.edges;
    const quiet = focusId !== undefined || hoveredCard !== undefined;
    return drawn.map((edge) => {
      const expanded = open === edge.key;
      return {
        key: edge.key,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        style: styles.get(edge.key) ?? 'call',
        emphasis: near.has(edge.key) || hovered.has(edge.key) ? 'lit' : quiet ? 'dim' : 'normal',
        // With labels on, every line drawn has one, at every level; off, none has.
        pinned: expanded && labelsOn,
        labelled: labelsOn,
        labelChars: headline(model, edge.interactionIds).length,
        label: (
          <EdgeLabel
            edge={edge}
            model={model}
            contracts={contracts.get(edge.key)}
            expanded={expanded}
            onToggle={toggle}
            onOpenPair={onOpenPair}
          />
        ),
      };
    });
  }, [
    graph.edges,
    touching,
    sparse,
    near,
    focusId,
    hoveredCard,
    open,
    labelled,
    labelsOn,
    contracts,
    styles,
    model,
    toggle,
    onOpenPair,
  ]);

  const traffic = useMemo(
    () => joinDirections(regionTraffic(graph.edges, (id) => layout.cards.get(id)?.regionId)),
    [graph.edges, layout],
  );
  // A sparse map draws the bands of the region under the pointer, or else of the selected one;
  // with neither, an outline of the heaviest bands without labels. An open band stays.
  const focusRegion = hoveredRegion ?? selectedRegion;
  const outline = useMemo(() => outlineBands(traffic), [traffic]);
  const resting = sparse && focusRegion === undefined;
  const shownTraffic = useMemo(
    () =>
      traffic.filter(
        (band) =>
          !sparse ||
          open === band.key ||
          (focusRegion === undefined
            ? outline.has(band.key)
            : band.sourceId === focusRegion || band.targetId === focusRegion),
      ),
    [traffic, sparse, focusRegion, outline, open],
  );
  const places = useMemo(
    () =>
      placeBandLabels(
        shownTraffic
          .filter((band) => !resting || open === band.key)
          .map((band) => ({
            key: band.key,
            sourceId: band.sourceId,
            targetId: band.targetId,
            count: band.count,
            chars: `> ${headline(model, bandInteractions(band))}`.length,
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
        sparse ? focusRegion : undefined,
      ),
    [shownTraffic, resting, open, layout, zoom, sparse, focusRegion, model],
  );
  // The bands of a view all say the same: what runs on them when every label has room, only how
  // many interactions when one has not, so that no two labels side by side read differently.
  const short = useMemo(() => [...places.values()].some((place) => place.compact), [places]);
  // A sparse map lights the bands of the region in focus, pointed at or selected; another one
  // lights those of the region under the pointer.
  const litRegion = sparse ? focusRegion : hoveredRegion;
  const bands = useMemo<MapArc[]>(
    () =>
      shownTraffic.map((band) => ({
        key: band.key,
        sourceId: band.sourceId,
        targetId: band.targetId,
        style: 'band',
        weight: band.count,
        both: band.back !== undefined,
        emphasis:
          litRegion === undefined
            ? 'normal'
            : band.sourceId === litRegion || band.targetId === litRegion
              ? 'lit'
              : 'dim',
        // The outline only shows where the weight is; its labels come with a region.
        ...(!labelsOn || (resting && open !== band.key) ? { labelled: false } : {}),
        ...(places.has(band.key) ? { labelAt: places.get(band.key), compact: short } : {}),
        label: (
          <BandLabel
            band={band}
            layout={layout}
            model={model}
            expanded={open === band.key}
            short={short}
            onToggle={toggle}
          />
        ),
      })),
    [shownTraffic, litRegion, resting, labelsOn, open, layout, model, places, short, toggle],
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
        if (sparse && !near.has(key) && !labelled.has(key)) setHoveredCard(edge.sourceId);
        const middle = arcMiddle(layout, edge.sourceId, edge.targetId, false, shown);
        if (middle)
          void flow.setCenter(middle.x, middle.y, {
            zoom: Math.max(flow.getZoom(), 1.15),
            duration: 0,
          });
      },
    });
  }, [container, layout, shown, traffic, edgesByKey, near, labelled, sparse, flow]);

  const openRegion = useCallback((id: string) => {
    // The address at the time of the click, so that the callback stays the same.
    const route = parseHash(window.location.hash);
    navigate(
      route.name === 'overview'
        ? routeHash(route, { domain: id })
        : buildHash([], route.params, { domain: id }),
    );
  }, []);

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
      cull={sparse}
    ></MapCanvas>
  );
}

/** The arrangement the address asks for; mixed unless it names another. */
function arrangementOf(value: string | undefined): Arrangement {
  return value === 'layered' || value === 'grid' ? value : 'mixed';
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

/** The protocols of a line, the most used first: "http, kafka". */
function protocolNames(counts: readonly Count[]): string {
  return counts.map((item) => item.value).join(', ');
}

const nameOf = (model: DatasetModel, id: string) => model.components.get(id)?.name ?? id;

/**
 * The label of an edge between components: how many calls, messages and data accesses. It
 * expands into the interactions behind it, with their protocols and contracts.
 */
function EdgeLabel({
  edge,
  model,
  contracts,
  expanded,
  onToggle,
  onOpenPair,
}: {
  edge: GraphEdge;
  model: DatasetModel;
  contracts: LineContracts | undefined;
  expanded: boolean;
  onToggle(key: string): void;
  onOpenPair(sourceId: string, targetId: string): void;
}) {
  const names = edge.interactionIds.map((id) => model.interactions.get(id)?.name ?? id);
  const count = edge.interactionIds.length;
  const between = `from ${nameOf(model, edge.sourceId)} to ${nameOf(model, edge.targetId)}`;
  return (
    <div
      className={expanded ? 'map-edge map-is-expanded' : 'map-edge'}
      data-edge-key={edge.key}
      data-source-id={edge.sourceId}
      data-target-id={edge.targetId}
      data-interaction-count={count}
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
          <span>{headline(model, edge.interactionIds)}</span>
        </span>
      </button>
      {expanded && (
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
                  <ContractLink contract={contracts?.get(interactionId)} />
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

/**
 * The label of the traffic between two regions, said as on a line; it expands into the edges
 * behind it, with their protocols.
 */
function BandLabel({
  band,
  layout,
  model,
  expanded,
  short,
  onToggle,
}: {
  band: MapBand;
  layout: MapLayout;
  model: DatasetModel;
  expanded: boolean;
  /** Only how many interactions, as every band of the view says when one has no room. */
  short: boolean;
  onToggle(key: string): void;
}) {
  const regionName = (id: string) => layout.regions.get(id)?.name ?? id;
  const between =
    band.back === undefined
      ? `from ${regionName(band.sourceId)} to ${regionName(band.targetId)}`
      : `between ${regionName(band.sourceId)} and ${regionName(band.targetId)}`;
  return (
    <div className={expanded ? 'map-edge map-is-expanded' : 'map-edge'} data-edge-key={band.key}>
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
          <span>{short ? band.count : headline(model, bandInteractions(band))}</span>
        </span>
      </button>
      {expanded && (
        <div className="dm-interactions">
          <ul>
            {band.members.map((member) => (
              <li key={member.key}>
                <PairLink first={member.sourceId} second={member.targetId}>
                  {nameOf(model, member.sourceId)} → {nameOf(model, member.targetId)}
                </PairLink>{' '}
                <span className="pattern">
                  {headline(model, member.interactionIds)}, {protocolNames(member.protocols)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The words of a label for each kind of interaction, as the legend names the lines. */
const KIND_WORDS: Record<InteractionStyle, readonly [string, string]> = {
  call: ['call', 'calls'],
  message: ['message', 'messages'],
  data: ['data access', 'data accesses'],
};

/**
 * A closed label: how many calls, messages and data accesses run on a line, such as "3 calls,
 * 1 message". Names, protocols and contracts are read in its list, where they can be told apart.
 */
function headline(model: DatasetModel, interactionIds: readonly string[]): string {
  const counts = new Map<InteractionStyle, number>();
  for (const id of interactionIds) {
    const interaction = model.interactions.get(id);
    if (!interaction) continue;
    const style = interactionStyle(model, interaction);
    counts.set(style, (counts.get(style) ?? 0) + 1);
  }
  return (['call', 'message', 'data'] as const)
    .flatMap((style) => {
      const count = counts.get(style);
      return count ? [`${count} ${KIND_WORDS[style][count === 1 ? 0 : 1]}`] : [];
    })
    .join(', ');
}

/** The interactions a band stands for. */
function bandInteractions(band: MapBand): string[] {
  return band.members.flatMap((member) => member.interactionIds);
}

/** Where an interaction is described, or that it should be and is not. */
function ContractLink({ contract }: { contract: InteractionContract | undefined }) {
  if (!contract) return null;
  return contract.kind === 'documented' ? (
    <>
      {' '}
      <a href={contract.href} className="map-edge-op">
        {contract.title}
      </a>
    </>
  ) : (
    <>
      {' '}
      <a href={contract.href} className="map-edge-gap">
        no contract
      </a>
    </>
  );
}
