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
import { useMapLayout, type MapLayoutState } from '../../diagram/map/cache.ts';
import { compactLayout } from '../../diagram/map/compact.ts';
import {
  BAND_BEND,
  cameraView,
  CROWDED_LINES,
  fitCamera,
  focusCamera,
  joinDirections,
  LAYERED_LIMIT,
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
import { LevelPins, useLevel } from '../../diagram/map/level.tsx';
import { LEVEL_STEPS } from '../../diagram/map/views.tsx';
import { boundsOf } from '../../diagram/paths.ts';
import { FullscreenButton } from '../../diagram/Fullscreen.tsx';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import type { GraphData, GraphEdge } from '../graph.ts';
import type { GraphRendererProps, GraphSelection } from '../renderer.ts';
import { cameraKey, keepCamera, keptCamera } from './camera.ts';
import { lineContracts, type InteractionContract, type LineContracts } from './contracts.ts';
import { PresenceNote } from '../../components/Presence.tsx';

/** Where the map was looked at last, kept while the dataset is open. */
/** The zoom of a component page, which fits the neighborhood within these limits. */
const FOCUS_ZOOM = { min: 0.8, max: 1.35 };
/** How far out a component page starts, before it moves in to its neighborhood. */
const ARRIVAL = 0.8;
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
  const focus = graph.focusId !== undefined || graph.focusIds !== undefined;
  // A component page draws its neighborhood only, laid out at once: the callers, the component
  // and what it calls, from left to right. A map narrowed by hand lays out only what it shows, in
  // the dataset's order. Other pages draw the map of every component.
  const local = useMemo(
    () =>
      focus
        ? compactLayout(model, neighborhoodOrder(graph))
        : graph.picked
          ? compactLayout(model, datasetOrder(model, graph))
          : undefined,
    [focus, model, graph],
  );
  const whole = useMapLayout(model, undefined, arrangementOf(props.state['layout']), !local);
  const state: MapLayoutState = local ? { status: 'ready', layout: local } : whole;
  const container = useRef<HTMLDivElement>(null);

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
      {graph.focusIds !== undefined && props.selection?.kind !== 'component' && (
        <p className="dm-note">
          The lines are drawn for one component at a time. Select a component, or point at one, to
          see its lines out to the hops chosen.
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
  onSelectSystem,
  onOpenSystem,
  onClearSelection,
  onOpenComponent,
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
  // A line or band the test controller brought into view, drawn with its label.
  const [revealed, setRevealed] = useState<string>();
  const focusId = graph.focusId;
  // What a neighbourhood starts from: one component, or the components of a system.
  const focusIds = useMemo(
    () => graph.focusIds ?? (focusId === undefined ? undefined : [focusId]),
    [graph.focusIds, focusId],
  );
  // A map too large to lay out in layers, or with too many lines to follow, draws its lines on
  // demand.
  const sparse = layout.mode === 'grid' || graph.edges.length > CROWDED_LINES;
  const selectedRegion = selection?.kind === 'domain' ? selection.id : undefined;
  const selectedCard = selection?.kind === 'component' ? selection.id : undefined;
  const selectedSystem = selection?.kind === 'system' ? selection.id : undefined;
  // Pointing previews: a card or a region other than the one selected lights its lines lightly
  // and without labels, and what is selected stays lit.
  const previewCard = hoveredCard === selectedCard ? undefined : hoveredCard;
  const previewRegion = hoveredRegion === selectedRegion ? undefined : hoveredRegion;
  const regionOf = useCallback((id: string) => layout.cards.get(id)?.regionId, [layout]);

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
  // A page about a component or a system draws the lines of one component at a time, out to the
  // hops chosen: the one selected, else the page's component. A system's page with nothing
  // selected draws none, since the lines of all its components at once are too many to follow.
  const anchor =
    focusIds === undefined
      ? undefined
      : selection?.kind === 'component'
        ? selection.id
        : graph.focusIds === undefined
          ? focusId
          : undefined;
  const reach = useMemo(() => reachOf(graph, distances, anchor), [graph, distances, anchor]);
  const near = reach.edges;
  // A component selected there takes the light from the rest of the neighborhood.
  const anchored = anchor !== undefined && selection?.kind === 'component';
  // A selection draws its lines on its own level: a domain's bands zoomed out, but no lines of
  // its components zoomed in, where it keeps only its ring, so that the cards and their lines
  // stay readable; zoomed out again, its bands are back.
  const level = useLevel();
  const drawnSelection = selection?.kind === 'domain' && level > 0 ? undefined : selection;
  const chosen = useMemo(
    () =>
      new Set(
        graph.edges
          .filter((edge) => selects(drawnSelection, edge, regionOf))
          .map((edge) => edge.key),
      ),
    [graph.edges, drawnSelection, regionOf],
  );
  const previewed = useMemo(
    () =>
      new Set(
        previewCard === undefined
          ? []
          : graph.edges
              .filter((edge) => edge.sourceId === previewCard || edge.targetId === previewCard)
              .map((edge) => edge.key),
      ),
    [graph.edges, previewCard],
  );

  // What the page is about or has selected is lit, with the cards at the other ends of its lines:
  // the neighborhood of a component page, a selected component or pair, a selected domain's
  // cards. The card pointed at lights its own lightly. With either, the rest steps back.
  const lit = useMemo(() => {
    const result = new Set<string>(anchored ? reach.nodes : distances.keys());
    if (selection?.kind === 'component') result.add(selection.id);
    if (selection?.kind === 'pair') {
      result.add(selection.sourceId);
      result.add(selection.targetId);
    }
    if (drawnSelection?.kind === 'domain')
      for (const id of layout.regions.get(drawnSelection.id)?.members ?? []) result.add(id);
    for (const edge of graph.edges)
      if (chosen.has(edge.key)) {
        result.add(edge.sourceId);
        result.add(edge.targetId);
      }
    return result;
  }, [anchored, reach, distances, selection, drawnSelection, layout, graph.edges, chosen]);
  const hinted = useMemo(() => {
    if (previewCard === undefined) return undefined;
    const result = new Set([previewCard]);
    for (const edge of graph.edges)
      if (previewed.has(edge.key)) {
        result.add(edge.sourceId);
        result.add(edge.targetId);
      }
    return result;
  }, [previewCard, previewed, graph.edges]);
  const quiet = lit.size > 0 || hinted !== undefined;
  const active = useMemo(() => {
    if (focusIds !== undefined) return new Set(focusIds);
    if (selection?.kind === 'component') return new Set([selection.id]);
    if (selection?.kind === 'pair') return new Set([selection.sourceId, selection.targetId]);
    return undefined;
  }, [focusIds, selection]);
  // On a component page the rest of the map is only the surroundings of the neighborhood, and on
  // a map narrowed by hand so is what the scope only talks with.
  const outside = useMemo(
    () =>
      focusIds !== undefined
        ? new Set([...shown].filter((id) => !distances.has(id)))
        : graph.picked && graph.picked.surroundingIds.length > 0
          ? new Set(graph.picked.surroundingIds)
          : undefined,
    [focusIds, shown, distances, graph.picked],
  );

  // One label is open at a time, a line's or a band's, until it is closed or another opens;
  // where the pointer is changes nothing.
  const [open, setOpen] = useState<string>();
  const toggle = useCallback(
    (key: string) => setOpen((current) => (current === key ? undefined : key)),
    [],
  );
  const zoom = useStore((state) => Math.max(0.02, Math.round(state.transform[2] * 20) / 20));

  const arcs = useMemo<MapArc[]>(() => {
    // The lines of the neighborhood, of what is selected and of what the test controller brought
    // into view, which a sparse map draws with their labels.
    const told = (key: string) => near.has(key) || chosen.has(key) || key === revealed;
    // A sparse map draws only those, and those of the card pointed at; so does a page about a
    // component or a system, which draws the lines of one component at a time.
    const drawn =
      sparse || focusIds !== undefined
        ? graph.edges.filter((edge) => told(edge.key) || previewed.has(edge.key))
        : graph.edges;
    // The lines inside a selected domain belong to it as much as its cards do.
    const within = (edge: GraphEdge) =>
      selectedRegion !== undefined &&
      regionOf(edge.sourceId) === selectedRegion &&
      regionOf(edge.targetId) === selectedRegion;
    return drawn.map((edge) => {
      const expanded = open === edge.key;
      return {
        key: edge.key,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        style: styles.get(edge.key) ?? 'call',
        emphasis:
          near.has(edge.key) || chosen.has(edge.key)
            ? 'lit'
            : previewed.has(edge.key)
              ? 'hint'
              : quiet && !within(edge)
                ? 'dim'
                : 'normal',
        // With labels on, every line drawn has one, at every level, but for those a sparse map
        // draws only to preview them; off, none has.
        pinned: expanded && labelsOn,
        labelled: labelsOn && (!sparse || told(edge.key)),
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
    sparse,
    focusIds,
    near,
    chosen,
    previewed,
    revealed,
    quiet,
    selectedRegion,
    regionOf,
    open,
    labelsOn,
    contracts,
    styles,
    model,
    toggle,
    onOpenPair,
  ]);

  const traffic = useMemo(
    () => joinDirections(regionTraffic(graph.edges, regionOf)),
    [graph.edges, regionOf],
  );
  // At the domains level a selected component or pair is its own lines, rolled up into bands
  // between the domains at their ends. Each runs along the band of all the traffic between them,
  // which steps back.
  const rolledUp = selection?.kind === 'component' || selection?.kind === 'pair';
  const selectionBands = useMemo<DrawnBand[]>(() => {
    if (!rolledUp) return [];
    const own = graph.edges.filter((edge) => chosen.has(edge.key));
    return joinDirections(regionTraffic(own, regionOf)).map((band) => {
      const reversed = traffic.some(
        (item) => item.sourceId === band.targetId && item.targetId === band.sourceId,
      );
      return { ...band, key: `selected:${band.key}`, ...(reversed ? { bend: -BAND_BEND } : {}) };
    });
  }, [rolledUp, graph.edges, chosen, regionOf, traffic]);
  // Zoomed out, the domain of a selected component says that it holds it.
  const regionNotes = useMemo(() => {
    const notes = new Map<string, string>();
    if (selection?.kind === 'system') {
      const name = model.systems.get(selection.id)?.name ?? selection.id;
      for (const id of model.componentsBySystem.get(selection.id) ?? []) {
        const region = regionOf(id);
        if (region !== undefined) notes.set(region, `Selected: ${name}`);
      }
      return notes;
    }
    const ids =
      selection?.kind === 'component'
        ? [selection.id]
        : selection?.kind === 'pair'
          ? [selection.sourceId, selection.targetId]
          : [];
    for (const id of ids) {
      const region = regionOf(id);
      if (region === undefined) continue;
      const note = notes.get(region);
      notes.set(region, `${note ? `${note},` : 'Selected:'} ${nameOf(model, id)}`);
    }
    return notes;
  }, [selection, regionOf, model]);

  // Each band drawn, how it stands out and whether it says what it carries. A sparse map draws
  // only the bands of the region selected or pointed at, and one opened: with nothing selected or
  // pointed at, none, as the note above the map says. A selected region's bands are
  // lit and say what they carry, those of a region pointed at are a preview, and a selection
  // rolled up takes the labels from all the traffic.
  const drawnBands = useMemo(
    () => [
      ...traffic
        .filter(
          (band) =>
            !sparse ||
            open === band.key ||
            band.key === revealed ||
            touches(band, selectedRegion) ||
            touches(band, previewRegion),
        )
        .map((band) => ({
          band: band as DrawnBand,
          emphasis: touches(band, selectedRegion)
            ? ('lit' as const)
            : touches(band, previewRegion)
              ? ('hint' as const)
              : selection !== undefined || previewRegion !== undefined
                ? ('dim' as const)
                : ('normal' as const),
          labelled:
            labelsOn &&
            (open === band.key ||
              band.key === revealed ||
              (!rolledUp && (!sparse || touches(band, selectedRegion)))),
        })),
      ...selectionBands.map((band) => ({ band, emphasis: 'lit' as const, labelled: labelsOn })),
    ],
    [
      traffic,
      sparse,
      open,
      revealed,
      selectedRegion,
      previewRegion,
      selection,
      labelsOn,
      rolledUp,
      selectionBands,
    ],
  );
  const places = useMemo(
    () =>
      placeBandLabels(
        drawnBands
          .filter((item) => item.labelled)
          .map(({ band }) => ({
            key: band.key,
            sourceId: band.sourceId,
            targetId: band.targetId,
            count: band.count,
            chars: `> ${headline(model, bandInteractions(band))}`.length,
            ...(band.bend !== undefined ? { bend: band.bend } : {}),
          })),
        layout,
        zoom,
        // What a region's text takes, zoomed out: with room, its description too; else its name
        // and how many components, about as wide as the name, so that a label can stand beside
        // a short band in the rest of the region instead of on it.
        (region) => {
          const width = region.width * zoom;
          if (width > 260) return { width: 300, height: 120 };
          const text = Math.max(region.name.length * 8.5, 90) + 16;
          return { width: Math.min(width * 0.92, text), height: width > 120 ? 40 : 30 };
        },
        // The bands of a selected region all meet at it, as do those of a selected component at
        // its domain.
        selectedCard !== undefined ? regionOf(selectedCard) : sparse ? selectedRegion : undefined,
      ),
    [drawnBands, layout, zoom, sparse, selectedCard, selectedRegion, regionOf, model],
  );
  // The bands of a view all say the same: what runs on them when every label has room, only how
  // many interactions when one has not, so that no two labels side by side read differently.
  const short = useMemo(() => [...places.values()].some((place) => place.compact), [places]);
  const bands = useMemo<MapArc[]>(
    () =>
      drawnBands.map(({ band, emphasis, labelled }) => ({
        key: band.key,
        sourceId: band.sourceId,
        targetId: band.targetId,
        style: 'band',
        weight: band.count,
        both: band.back !== undefined,
        emphasis,
        ...(band.bend !== undefined ? { bend: band.bend } : {}),
        ...(labelled ? {} : { labelled: false }),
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
    [drawnBands, open, layout, model, places, short, toggle],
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
      const cards = (focusIds ?? []).flatMap((id) => layout.cards.get(id) ?? []);
      if (cards.length === 0) return overviewCamera(size);
      const around = [...distances.keys()].flatMap((id) => layout.cards.get(id) ?? []);
      return focusCamera(boundsOf(cards), around, size, FOCUS_ZOOM);
    },
    [focusIds, layout, distances, overviewCamera],
  );
  // Back to a map page finds the camera where it was left in this tab.
  // A component page, opened afresh, arrives from a little further out, so that opening it from
  // the map is a move rather than a jump.
  const arrival = focusIds !== undefined && motion(1) > 0 ? ARRIVAL : 1;
  const [initialViewport] = useState<Viewport>(() => {
    const size = pane();
    const kept = keptCamera(cameraKey(window.location.hash), size);
    if (kept) return kept;
    const camera = cameraFor(size);
    const zoom = camera.zoom * arrival;
    return {
      x: size.width / 2 - camera.x * zoom,
      y: size.height / 2 - camera.y * zoom,
      zoom,
    };
  });
  // Once the pane has its final size, the camera settles there, arriving on a component page.
  const onInit = useCallback(
    (instance: ReactFlowInstance) => {
      const size = pane();
      const kept = keptCamera(cameraKey(window.location.hash), size);
      if (kept) {
        void instance.setViewport(kept, { duration: 0 });
        return;
      }
      const camera = cameraFor(size);
      void instance
        .setCenter(camera.x, camera.y, { zoom: camera.zoom * arrival, duration: 0 })
        .then(() => {
          if (arrival !== 1)
            void instance.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 450 });
        });
    },
    [pane, cameraFor, arrival],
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
          setRevealed(band.key);
          if (middle)
            void flow.setCenter(middle.x, middle.y, {
              zoom: Math.min(flow.getZoom(), 0.5),
              duration: 0,
            });
          return;
        }
        const edge = edgesByKey.get(key);
        if (!edge) return;
        setRevealed(key);
        const middle = arcMiddle(layout, edge.sourceId, edge.targetId, false, shown);
        if (middle)
          void flow.setCenter(middle.x, middle.y, {
            zoom: Math.max(flow.getZoom(), 1.15),
            duration: 0,
          });
      },
    });
  }, [container, layout, shown, traffic, edgesByKey, flow]);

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
      {...(quiet ? { lit } : {})}
      {...(hinted ? { hinted } : {})}
      {...(outside ? { outside } : {})}
      arcs={arcs}
      bands={bands}
      onSelectCard={onSelectComponent}
      {...(onOpenComponent ? { onOpenCard: onOpenComponent } : {})}
      onOpenRegion={openRegion}
      {...(onSelectDomain ? { onSelectRegion: onSelectDomain } : {})}
      {...(selectedRegion ? { selectedRegion } : {})}
      {...(onSelectSystem ? { onSelectSystem } : {})}
      {...(onOpenSystem ? { onOpenSystem } : {})}
      {...(selectedSystem ? { selectedSystem } : {})}
      regionNotes={regionNotes}
      {...(selection && onClearSelection ? { onClickAway: onClearSelection } : {})}
      onHoverCard={setHoveredCard}
      onHoverRegion={setHoveredRegion}
      defaultViewport={initialViewport}
      onInit={onInit}
      onMoveEnd={onMoveEnd}
      zoomOnScroll={focusIds === undefined}
      cull={sparse}
    ></MapCanvas>
  );
}

/** A band drawn, which may bend the other way to run along the band of all the traffic. */
type DrawnBand = MapBand & { bend?: number };

/** Whether a band runs to or from a region. */
function touches(band: MapBand, region: string | undefined): boolean {
  return region !== undefined && (band.sourceId === region || band.targetId === region);
}

/**
 * Whether an edge is one of the lines of what is selected: a component's, a pair's, or one that
 * crosses the border of a selected domain. A selected system draws none: its frame stands out,
 * and the lines are those of the component selected or pointed at, as in a domain zoomed in.
 */
function selects(
  selection: GraphSelection | undefined,
  edge: GraphEdge,
  regionOf: (componentId: string) => string | undefined,
): boolean {
  const ends = [edge.sourceId, edge.targetId];
  switch (selection?.kind) {
    case 'component':
      return ends.includes(selection.id);
    case 'pair':
      return ends.includes(selection.sourceId) && ends.includes(selection.targetId);
    case 'domain':
      return (
        (regionOf(edge.sourceId) === selection.id) !== (regionOf(edge.targetId) === selection.id)
      );
    default:
      return false;
  }
}

/**
 * The components of a neighborhood from the farthest caller to the farthest of what it calls,
 * the component in the middle.
 */
function neighborhoodOrder(graph: GraphData): string[] {
  return graph.nodes
    .filter((node) => node.distance !== undefined)
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0) || a.name.localeCompare(b.name))
    .map((node) => node.id);
}

/** The components drawn, in the order the dataset lists them. */
function datasetOrder(model: DatasetModel, graph: GraphData): string[] {
  const drawn = new Set(graph.nodes.map((node) => node.id));
  return [...model.components.keys()].filter((id) => drawn.has(id));
}

/** The arrangement the address asks for; mixed unless it names another. */
function arrangementOf(value: string | undefined): Arrangement {
  return value === 'layered' || value === 'grid' ? value : 'mixed';
}

/**
 * The arcs one component of a neighborhood lights, and the cards at their ends: the interactions
 * out of it and on downstream, and into it from upstream, up to the depth the neighborhood is
 * drawn to.
 */
function reachOf(
  graph: GraphData,
  distances: ReadonlyMap<string, number>,
  anchor: string | undefined,
): { edges: Set<string>; nodes: Set<string> } {
  const edges = new Set<string>();
  const nodes = new Set<string>();
  if (anchor === undefined) return { edges, nodes };
  nodes.add(anchor);
  let down = 1;
  let up = 1;
  for (const distance of distances.values()) {
    down = Math.max(down, distance);
    up = Math.max(up, -distance);
  }
  const walk = (
    steps: number,
    from: (edge: GraphEdge) => string,
    to: (edge: GraphEdge) => string,
  ) => {
    const seen = new Set([anchor]);
    let frontier = new Set([anchor]);
    for (let step = 0; step < steps && frontier.size > 0; step += 1) {
      const next = new Set<string>();
      for (const edge of graph.edges) {
        if (!frontier.has(from(edge))) continue;
        const end = to(edge);
        edges.add(edge.key);
        nodes.add(end);
        if (!seen.has(end)) {
          seen.add(end);
          next.add(end);
        }
      }
      frontier = next;
    }
  };
  walk(
    down,
    (edge) => edge.sourceId,
    (edge) => edge.targetId,
  );
  walk(
    up,
    (edge) => edge.targetId,
    (edge) => edge.sourceId,
  );
  return { edges, nodes };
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

/** How many interactions an open label lists; the details of the pair list them all. */
const LISTED = 5;

/**
 * The label of an edge between components: how many calls, messages and data accesses. It
 * expands into the first few interactions behind it, with their protocols and contracts, and below
 * them the details of the pair, which say how many more they hold, so that a line with many does
 * not push its list off the screen.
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
  const detailsButton = (
    <button
      type="button"
      className="link-button small"
      onClick={() => onOpenPair(edge.sourceId, edge.targetId)}
    >
      details
    </button>
  );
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
            {edge.interactionIds.slice(0, LISTED).map((interactionId) => {
              const interaction = model.interactions.get(interactionId);
              if (!interaction) return null;
              return (
                <li key={interactionId} data-interaction-id={interactionId}>
                  <span className="interaction-name">{interaction.name ?? interactionId}</span>{' '}
                  <span className="pattern">
                    {interaction.protocol}, {interaction.pattern}
                  </span>
                  <PresenceNote element={interaction} />
                  <ContractLink contract={contracts?.get(interactionId)} />
                </li>
              );
            })}
          </ul>
          {count > LISTED ? (
            <p className="muted">
              and {count - LISTED} more, in the {detailsButton}
            </p>
          ) : (
            detailsButton
          )}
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
