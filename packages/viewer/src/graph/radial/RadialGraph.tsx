import { componentLabel, summarizeCounts, type DatasetModel } from '@domain-map/core';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type D3ZoomEvent, type ZoomBehavior } from 'd3-zoom';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { useModel } from '../../app/dataset.tsx';
import { routeHash, useRoute } from '../../app/router.ts';
import { useHref } from '../../components/links.tsx';
import { domainSlot } from '../../diagram/colors.ts';
import { kindInfo, KindIcon } from '../../diagram/kinds.tsx';
import { recall, remember } from '../../diagram/memory.ts';
import type { Point } from '../../diagram/paths.ts';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import '../../diagram/diagram.css';
import type { GraphEdge } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import { RADIAL_DEPTH } from './index.tsx';
import {
  layoutRadial,
  linkGeometry,
  SPOT_RADIUS,
  wrap,
  type Link,
  type LinkSide,
  type RadialLayout,
  type Ring,
} from './layout.ts';
import './radial.css';
import {
  animate,
  frameAt,
  placements,
  reducedMotion,
  settled,
  TWEEN_MS,
  viewAt,
  type Animation,
  type Frame,
  type Placement,
  type Shown,
  type View,
} from './tween.ts';
import { Bubble } from '../../diagram/Bubble.tsx';

/** What the graph keeps while a dataset is open, so that the next component continues it. */
const MEMORY = {
  /** Where every spot was last drawn (Map<string, Placement>). */
  spots: 'radial:spots',
  /** The last zoom transform (View). */
  view: 'radial:view',
  /** The components visited in this graph (string[]). */
  trail: 'radial:trail',
  /** Set when the keyboard opened the component, so that the focus comes back to it. */
  refocus: 'radial:refocus',
} as const;

const TRAIL_LIMIT = 12;
const SCALE_EXTENT: [number, number] = [0.2, 3];
const SIDES: readonly LinkSide[] = ['in', 'out', 'outer'];

type LinkState = 'normal' | 'lit' | 'dim';

/** The name, kind and domain color of a component, also for spots that are fading out. */
interface Label {
  name: string;
  kind: string;
  purpose: string;
  slot: number;
}

export default function RadialGraph({
  graph,
  expandedEdges,
  onToggleEdge,
  onSelectComponent,
  onOpenPair,
}: GraphRendererProps) {
  const { model } = useModel();
  const route = useRoute();
  const layout = useMemo(
    () => layoutRadial(graph, (node) => domainSlot(model, node.domainId)),
    [graph, model],
  );

  const outerCount = [...layout.spots.values()].filter((spot) => spot.ring === 2).length;

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;
  if (layout.spots.size === 0)
    return <p className="empty">The radial graph needs a component in the middle.</p>;

  return (
    <>
      <div className="dm-toolbar">
        <Trail model={model} focusId={layout.focusId} />
        <Legend model={model} />
      </div>
      {layout.hidden.length > 0 && (
        <p className="dm-note">
          The outer ring shows {outerCount} of {outerCount + layout.hidden.length} components
          further out.{' '}
          <a
            href={routeHash(route, {
              graph: 'list',
              depth: route.params.get('depth') ?? String(RADIAL_DEPTH),
            })}
          >
            +{layout.hidden.length} more
          </a>{' '}
          in the list.
        </p>
      )}
      <Stage
        layout={layout}
        model={model}
        graphNodes={graph.nodes}
        expandedEdges={expandedEdges}
        onToggleEdge={onToggleEdge}
        onSelectComponent={onSelectComponent}
        onOpenPair={onOpenPair}
      />
    </>
  );
}

interface StageProps {
  layout: RadialLayout;
  model: DatasetModel;
  graphNodes: GraphRendererProps['graph']['nodes'];
  expandedEdges: ReadonlySet<string>;
  onToggleEdge(key: string): void;
  onSelectComponent(id: string): void;
  onOpenPair(sourceId: string, targetId: string): void;
}

function Stage({
  layout,
  model,
  graphNodes,
  expandedEdges,
  onToggleEdge,
  onSelectComponent,
  onOpenPair,
}: StageProps) {
  const prefix = `rd${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const container = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown>>(undefined);
  const animation = useRef<Animation>(undefined);
  /** Whether the view follows the animation; the reader's own zooming stops it. */
  const viewFollows = useRef(false);
  /** Whether the reader moved the view, which keeps it when the size changes. */
  const moved = useRef(false);
  const started = useRef(false);
  const [frame, setFrame] = useState<Frame>(() => settled(layout.spots));
  const shownFrame = useRef<Frame>(frame);
  const [hovered, setHovered] = useState<string>();

  const labels = useMemo(() => {
    const byId = new Map(graphNodes.map((node) => [node.id, node]));
    const cache = new Map<string, Label>();
    return (id: string): Label => {
      const known = cache.get(id);
      if (known) return known;
      const node = byId.get(id);
      const label = node
        ? {
            name: node.name,
            kind: node.kind,
            purpose: node.purpose,
            slot: domainSlot(model, node.domainId),
          }
        : {
            ...componentLabel(model, id),
            slot: domainSlot(model, model.components.get(id)?.domainId),
          };
      cache.set(id, label);
      return label;
    };
  }, [graphNodes, model]);

  const show = useCallback(
    (next: Frame) => {
      shownFrame.current = next;
      setFrame(next);
      remember(model, MEMORY.spots, placements(next));
    },
    [model],
  );

  const apply = useCallback((view: View) => {
    const element = svg.current;
    if (!element || !behavior.current) return;
    behavior.current.transform(
      select(element),
      zoomIdentity.translate(view.x, view.y).scale(view.k),
    );
  }, []);

  /** How far the drawing reaches from the middle, for fitting it into the stage. */
  const reach = useRef(layout.radii.outer);

  /** Puts a point of the drawing in the middle of the stage, at the given scale. */
  const centerOn = useCallback(
    (point: Point, k: number) => {
      const element = svg.current;
      if (!element) return;
      const { width, height } = element.getBoundingClientRect();
      apply({ x: width / 2 - point.x * k, y: height / 2 - point.y * k, k });
    },
    [apply],
  );

  // Zoom and pan: dragging pans, Ctrl with the wheel or a pinch zooms, and the wheel alone
  // keeps scrolling the page.
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) return undefined;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    const zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent(SCALE_EXTENT)
      .extent(function extent(this: SVGSVGElement) {
        const { width, height } = this.getBoundingClientRect();
        return [
          [0, 0],
          [width, height],
        ];
      })
      .filter((event: MouseEvent | WheelEvent | TouchEvent) =>
        event.type === 'wheel'
          ? event.ctrlKey
          : !event.ctrlKey && !('button' in event && event.button),
      )
      .wheelDelta(
        (event: WheelEvent) =>
          -event.deltaY *
          (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002) *
          (mac ? 10 : 1),
      )
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        const { x, y, k } = event.transform;
        layer.current?.setAttribute('transform', event.transform.toString());
        // Panels over the drawing follow it through these properties.
        const stage = container.current;
        stage?.style.setProperty('--rd-tx', String(x));
        stage?.style.setProperty('--rd-ty', String(y));
        stage?.style.setProperty('--rd-k', String(k));
        remember(model, MEMORY.view, { x, y, k });
        if (event.sourceEvent) {
          moved.current = true;
          viewFollows.current = false;
        }
      });
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    const observer = new ResizeObserver(() => {
      if (moved.current || animation.current?.running) return;
      const fit = fitFor(element, reach.current);
      if (fit) apply(fit);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      select(element).on('.zoom', null);
      behavior.current = undefined;
    };
  }, [model, apply]);

  // Moving to another component: spots move from where they were drawn to where they
  // belong, and the view follows from where it was to the fitted one.
  useLayoutEffect(() => {
    const element = svg.current;
    const zoomer = behavior.current;
    if (!element || !zoomer) return undefined;
    reach.current = layout.radii.outer;
    const fit = fitFor(element, layout.radii.outer) ?? { x: 0, y: 0, k: 1 };
    // Very large rings may need to be seen whole below the usual smallest scale.
    zoomer.scaleExtent([Math.min(SCALE_EXTENT[0], fit.k), SCALE_EXTENT[1]]);
    const first = !started.current;
    started.current = true;
    const target = layout.spots;
    const from = first
      ? recall<ReadonlyMap<string, Placement>>(model, MEMORY.spots)
      : placements(shownFrame.current);
    const fromView: View = first
      ? (recall<View>(model, MEMORY.view) ?? fit)
      : zoomTransform(element);
    const followView = first || !moved.current;

    if (!from || from.size === 0 || reducedMotion()) {
      show(settled(target));
      if (followView) apply(fit);
      return undefined;
    }
    const origin = from.get(layout.focusId) ?? { x: 0, y: 0 };
    viewFollows.current = followView;
    show(frameAt(from, target, origin, 0));
    if (followView) apply(fromView);
    const running = animate(TWEEN_MS, (progress) => {
      show(progress >= 1 ? settled(target) : frameAt(from, target, origin, progress));
      if (viewFollows.current) apply(viewAt(fromView, fit, progress));
    });
    animation.current = running;
    return () => running.cancel();
  }, [layout, model, apply, show]);

  // Where spots and badges end up, for revealing them.
  const centers = useMemo(() => {
    const map = new Map<string, Point>();
    for (const spot of layout.spots.values()) map.set(spot.id, spot);
    for (const link of layout.links) {
      const geometry = geometryOf(link, settled(layout.spots));
      if (geometry) map.set(link.key, geometry.middle);
    }
    return map;
  }, [layout]);

  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (key) => {
        // A running animation ends at once, so that what is revealed stays where it is.
        if (animation.current?.running) flushSync(() => animation.current?.finish());
        const center = centers.get(key);
        const drawing = svg.current;
        if (!center || !drawing) return;
        const box = element.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight)
          element.scrollIntoView({ block: 'center' });
        centerOn(center, Math.max(zoomTransform(drawing).k, 1));
      },
    });
  }, [centers, centerOn]);

  // Focusing a spot scrolls its nearest scrollable ancestor; the drawing pans instead.
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    const reset = (event: Event) => {
      const target = event.target as HTMLElement;
      // Interaction panels scroll their own lists.
      if (target.closest('.rd-panel')) return;
      if (target.scrollTop !== 0 || target.scrollLeft !== 0) target.scrollTo(0, 0);
    };
    element.addEventListener('scroll', reset, true);
    return () => element.removeEventListener('scroll', reset, true);
  }, []);

  const zoomBy = (factor: number) => {
    const element = svg.current;
    if (!element || !behavior.current) return;
    animation.current?.finish();
    moved.current = true;
    behavior.current.scaleBy(select(element), factor);
  };
  const fitNow = () => {
    animation.current?.finish();
    const element = svg.current;
    const fit = element ? fitFor(element, layout.radii.outer) : undefined;
    if (!fit) return;
    moved.current = false;
    apply(fit);
  };

  /** Pans to a control that received keyboard focus outside the visible area. */
  const showFocused = (key: string, target: Element) => {
    const drawing = svg.current;
    const center = centers.get(key);
    if (!drawing || !center) return;
    const box = target.getBoundingClientRect();
    const area = drawing.getBoundingClientRect();
    const visible =
      box.left >= area.left &&
      box.right <= area.right &&
      box.top >= area.top &&
      box.bottom <= area.bottom;
    if (!visible) centerOn(center, zoomTransform(drawing).k);
  };

  const onStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') zoomBy(1.25);
    else if (event.key === '-') zoomBy(0.8);
    else if (event.key === '0') fitNow();
    else return;
    event.preventDefault();
  };

  // The keyboard keeps its place: opening a component focuses it on its page, and expanding a
  // badge moves into the list of its interactions.
  const selectByKey = (id: string) => {
    if (id !== layout.focusId) remember(model, MEMORY.refocus, true);
    onSelectComponent(id);
  };
  const panelFocus = useRef<string>(undefined);
  const toggleByKey = (key: string) => {
    panelFocus.current = expandedEdges.has(key) ? undefined : key;
    onToggleEdge(key);
  };
  useEffect(() => {
    if (!recall<boolean>(model, MEMORY.refocus)) return;
    remember(model, MEMORY.refocus, false);
    container.current
      ?.querySelector<SVGElement>(`[data-component-id="${CSS.escape(layout.focusId)}"]`)
      ?.focus({ preventScroll: true });
    // Only when the graph is drawn for a component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const key = panelFocus.current;
    if (key === undefined || !expandedEdges.has(key)) return;
    panelFocus.current = undefined;
    container.current
      ?.querySelector<HTMLElement>(`#${CSS.escape(panelIds.get(key) ?? '')} button`)
      ?.focus();
  });

  const lit = useMemo(() => {
    if (hovered === undefined) return undefined;
    return new Set(
      layout.links
        .filter((link) => link.edge.sourceId === hovered || link.edge.targetId === hovered)
        .map((link) => link.key),
    );
  }, [hovered, layout]);
  const stateOf = (link: Link): LinkState =>
    lit === undefined ? 'normal' : lit.has(link.key) ? 'lit' : 'dim';

  const focusName = labels(layout.focusId).name;
  const panelIds = new Map(
    layout.links.map((link, index) => [link.key, `${prefix}-panel-${index}`]),
  );
  const drawn = layout.links.flatMap((link) => {
    const geometry = geometryOf(link, frame);
    if (!geometry) return [];
    const opacity = Math.min(
      frame.get(link.edge.sourceId)?.opacity ?? 0,
      frame.get(link.edge.targetId)?.opacity ?? 0,
    );
    return [{ link, geometry, opacity, state: stateOf(link) }];
  });
  // Spots that are fading out first, behind; then the reading order, which is also the order of
  // the Tab key: the middle, the first ring, the outer ring.
  const spots = [...frame.entries()].sort(
    ([, a], [, b]) => Number(b.leaving) - Number(a.leaving) || a.ring - b.ring,
  );
  const { inner, outer } = layout.radii;

  return (
    <div
      ref={container}
      className={`${DIAGRAM_CLASS} dm-focus rd-diagram`}
      role="group"
      aria-label={`Radial graph around ${focusName}`}
      onKeyDown={onStageKey}
    >
      <svg ref={svg} className="rd-svg">
        <defs>
          {SIDES.map((side) => (
            <marker
              key={side}
              id={`${prefix}-${side}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="11"
              markerHeight="11"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 Z" className={`rd-head rd-head-${side}`} />
            </marker>
          ))}
        </defs>
        <g ref={layer}>
          <circle r={inner} className="rd-guide" />
          {outer > inner && <circle r={outer} className="rd-guide rd-guide-outer" />}
          <text x={-16} y={-inner} className="rd-half rd-half-in">
            Calls it
          </text>
          <text x={16} y={-inner} className="rd-half rd-half-out">
            It calls
          </text>
          <g className="rd-links">
            {drawn.map(({ link, geometry, opacity, state }) => (
              <path
                key={link.key}
                d={geometry.path}
                className={`rd-link rd-link-${link.side} is-${state}`}
                markerEnd={`url(#${prefix}-${link.side})`}
                style={opacity < 1 ? { opacity } : undefined}
              />
            ))}
          </g>
          <g className="rd-spots">
            {spots.map(([id, shown]) => (
              <SpotView
                key={id}
                id={id}
                shown={shown}
                angle={layout.spots.get(id)?.angle ?? Math.atan2(shown.y, shown.x)}
                distance={layout.spots.get(id)?.distance ?? 0}
                focus={id === layout.focusId}
                focusName={focusName}
                label={labels(id)}
                onSelect={onSelectComponent}
                onSelectByKey={selectByKey}
                onHover={setHovered}
                onFocusSpot={showFocused}
              />
            ))}
          </g>
          <g className="rd-badges">
            {drawn.map(({ link, geometry, opacity, state }) => (
              <Badge
                key={link.key}
                link={link}
                middle={geometry.middle}
                opacity={opacity}
                state={state}
                expanded={expandedEdges.has(link.key)}
                panelId={panelIds.get(link.key) ?? prefix}
                between={`from ${labels(link.edge.sourceId).name} to ${labels(link.edge.targetId).name}`}
                onToggle={onToggleEdge}
                onToggleByKey={toggleByKey}
                onFocusBadge={showFocused}
              />
            ))}
          </g>
        </g>
      </svg>
      <div className="rd-overlay">
        {drawn
          .filter(({ link }) => expandedEdges.has(link.key))
          .map(({ link, geometry }) => (
            <Interactions
              key={link.key}
              id={panelIds.get(link.key) ?? prefix}
              edge={link.edge}
              at={geometry.middle}
              between={`${labels(link.edge.sourceId).name} to ${labels(link.edge.targetId).name}`}
              model={model}
              onOpenPair={onOpenPair}
            />
          ))}
      </div>
      <div className="rd-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => zoomBy(1.25)}>
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out (-)"
          onClick={() => zoomBy(0.8)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Fit the graph into view"
          title="Fit the graph into view (0)"
          onClick={fitNow}
        >
          ⤢
        </button>
      </div>
      <p className="dm-hint">Hold Ctrl and scroll, or pinch, to zoom.</p>
    </div>
  );
}

/** The view that shows the whole drawing, the middle in the middle of the stage. */
function fitFor(element: SVGSVGElement, reach: number): View | undefined {
  const { width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0) return undefined;
  // Labels stick out further to the sides than above and below.
  const k = Math.min(1.3, width / (2 * (reach + 150)), height / (2 * (reach + 70)));
  return { x: width / 2, y: height / 2, k };
}

function geometryOf(link: Link, frame: Frame) {
  const from = frame.get(link.edge.sourceId);
  const to = frame.get(link.edge.targetId);
  if (!from || !to || from.leaving || to.leaving) return undefined;
  const circle = (shown: Shown) => ({
    x: shown.x,
    y: shown.y,
    radius: SPOT_RADIUS[shown.ring] * shown.scale,
  });
  // A link between the rings has its badge towards the outer end, clear of the inner names.
  const at = link.side !== 'outer' || from.ring === to.ring ? 0.5 : to.ring > from.ring ? 0.8 : 0.2;
  return linkGeometry(circle(from), circle(to), link.bend, at);
}

const LINE_HEIGHT: Readonly<Record<Ring, number>> = { 0: 22, 1: 18, 2: 15 };
const ICON_SIZE: Readonly<Record<Ring, number>> = { 0: 40, 1: 26, 2: 16 };

function SpotView({
  id,
  shown,
  angle,
  distance,
  focus,
  focusName,
  label,
  onSelect,
  onSelectByKey,
  onHover,
  onFocusSpot,
}: {
  id: string;
  shown: Shown;
  angle: number;
  distance: number;
  focus: boolean;
  focusName: string;
  label: Label;
  onSelect(id: string): void;
  onSelectByKey(id: string): void;
  onHover(id: string | undefined): void;
  onFocusSpot(id: string, element: Element): void;
}) {
  const kind = kindInfo(label.kind);
  const ring = shown.ring;
  const radius = SPOT_RADIUS[ring];
  const icon = ICON_SIZE[ring];
  const lines = wrap(label.name, ring === 2 ? 20 : 18);
  const lineHeight = LINE_HEIGHT[ring];
  // Labels sit outside the ring, on the side the spot faces; the middle has its name below.
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const anchor = focus ? 'middle' : cos > 0.35 ? 'start' : cos < -0.35 ? 'end' : 'middle';
  const away = radius + 10;
  const block = (lines.length - 1) * lineHeight + (ring < 2 ? 16 : 0);
  const x = focus ? 0 : cos * away;
  const y = focus
    ? radius + 26
    : sin > 0.35
      ? sin * away + 15
      : sin < -0.35
        ? sin * away - 6 - block
        : sin * away - block / 2 + 4;
  const transform = `translate(${round(shown.x)},${round(shown.y)})${shown.scale < 1 ? ` scale(${round(shown.scale, 100)})` : ''}`;
  const classes = `rd-spot rd-ring-${ring} rd-slot-${label.slot}${focus ? ' is-focus' : ''}${shown.leaving ? ' is-leaving' : ''}`;
  const style = shown.opacity < 1 ? { opacity: shown.opacity } : undefined;
  const drawing = (
    <>
      <circle r={radius + 5} className="rd-spot-ring" />
      <circle
        r={radius}
        className="rd-spot-circle"
        {...(shown.leaving ? {} : { 'data-node-target': true })}
      />
      <g transform={`translate(${-icon / 2},${-icon / 2})`} className="rd-spot-icon">
        <KindIcon kind={label.kind} size={icon} />
      </g>
      <text
        x={x}
        y={y}
        textAnchor={anchor}
        className="rd-name"
        {...(shown.leaving ? {} : { 'data-node-label': true })}
      >
        {lines.map((line, index) => (
          <tspan key={index} x={x} dy={index === 0 ? 0 : lineHeight}>
            {line}
            {/* Keeps the words of wrapped lines apart in the text, without drawing a space. */}
            {index < lines.length - 1 && <tspan className="rd-gap"> </tspan>}
          </tspan>
        ))}
      </text>
      {ring < 2 && (
        <text
          x={x}
          y={y + (lines.length - 1) * lineHeight + 16}
          textAnchor={anchor}
          className="rd-kind"
        >
          {kind.label}
        </text>
      )}
    </>
  );
  if (shown.leaving) {
    return (
      <g className={classes} transform={transform} style={style} aria-hidden="true">
        {drawing}
      </g>
    );
  }
  const where =
    distance === 0
      ? 'in the middle'
      : distance === -1
        ? `calls ${focusName}`
        : distance === 1
          ? `called by ${focusName}`
          : `${Math.abs(distance)} steps ${distance < 0 ? 'upstream' : 'downstream'}`;
  return (
    <g
      className={classes}
      transform={transform}
      style={style}
      data-component-id={id}
      role="button"
      tabIndex={shown.opacity > 0.5 ? 0 : -1}
      aria-label={`${label.name}, ${kind.label}, ${where}`}
      onClick={() => onSelect(id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelectByKey(id);
        }
      }}
      onMouseEnter={() => onHover(id)}
      onMouseLeave={() => onHover(undefined)}
      onFocus={(event) => {
        onHover(id);
        onFocusSpot(id, event.currentTarget);
      }}
      onBlur={() => onHover(undefined)}
    >
      <title>{label.purpose || label.name}</title>
      {drawing}
    </g>
  );
}

/** The count of interactions in the middle of a link, which expands into them. */
function Badge({
  link,
  middle,
  opacity,
  state,
  expanded,
  panelId,
  between,
  onToggle,
  onToggleByKey,
  onFocusBadge,
}: {
  link: Link;
  middle: Point;
  opacity: number;
  state: LinkState;
  expanded: boolean;
  panelId: string;
  between: string;
  onToggle(key: string): void;
  onToggleByKey(key: string): void;
  onFocusBadge(key: string, element: Element): void;
}) {
  const { edge } = link;
  const count = edge.interactionIds.length;
  const text = String(count);
  const width = 14 + text.length * 8;
  return (
    <g
      className={`rd-badge rd-badge-${link.side} is-${state}`}
      transform={`translate(${round(middle.x)},${round(middle.y)})`}
      style={opacity < 1 ? { opacity } : undefined}
      data-edge-key={link.key}
      data-source-id={edge.sourceId}
      data-target-id={edge.targetId}
      data-interaction-count={count}
    >
      <g
        className="rd-badge-toggle"
        role="button"
        tabIndex={opacity > 0.5 ? 0 : -1}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${count} interaction${count === 1 ? '' : 's'} ${between}`}
        data-edge-toggle
        onClick={() => onToggle(link.key)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onToggleByKey(link.key);
          }
        }}
        onFocus={(event) => onFocusBadge(link.key, event.currentTarget)}
      >
        <title>{summarizeCounts(edge.protocols)}</title>
        <rect x={-width / 2} y={-10} width={width} height={20} rx={10} />
        <text y={0.5}>{text}</text>
      </g>
    </g>
  );
}

/** The interactions behind a link, over the drawing next to its badge. */
function Interactions({
  id,
  edge,
  at,
  between,
  model,
  onOpenPair,
}: {
  id: string;
  edge: GraphEdge;
  at: Point;
  between: string;
  model: DatasetModel;
  onOpenPair(sourceId: string, targetId: string): void;
}) {
  const style = { '--rd-bx': round(at.x), '--rd-by': round(at.y) } as CSSProperties;
  return (
    <div
      id={id}
      className="rd-panel dm-interactions"
      style={style}
      role="region"
      aria-label={`Interactions from ${between}`}
    >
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
  );
}

/** The components visited in this graph; opening one again cuts the trail back to it. */
function Trail({ model, focusId }: { model: DatasetModel; focusId: string }) {
  const href = useHref();
  const trail = useMemo(() => {
    const previous = recall<readonly string[]>(model, MEMORY.trail) ?? [];
    const index = previous.indexOf(focusId);
    const next = index >= 0 ? previous.slice(0, index + 1) : [...previous, focusId];
    return next.slice(-TRAIL_LIMIT);
  }, [model, focusId]);
  useEffect(() => remember(model, MEMORY.trail, trail), [model, trail]);
  return (
    <nav className="rd-trail" aria-label="Visited in this graph">
      <ol>
        {trail.map((id) => (
          <li key={id}>
            <a href={href(['component', id])} aria-current={id === focusId ? 'page' : undefined}>
              {componentLabel(model, id).name}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Legend({ model }: { model: DatasetModel }) {
  const domains = [...model.domains.values()];
  return (
    <Bubble label="Legend" className="rd-legend">
      <ul>
        <li>
          <span className="rd-swatch rd-swatch-in" aria-hidden="true" /> Calls the component in the
          middle (left)
        </li>
        <li>
          <span className="rd-swatch rd-swatch-out" aria-hidden="true" /> Called by the component in
          the middle (right)
        </li>
        <li>
          <span className="rd-swatch rd-swatch-outer" aria-hidden="true" /> Further out: two or
          three steps away
        </li>
        <li>Numbers on the lines: interactions; select one to list them</li>
        {domains.map((domain) => (
          <li key={domain.id}>
            <span
              className={`rd-swatch rd-dot rd-slot-${domainSlot(model, domain.id)}`}
              aria-hidden="true"
            />{' '}
            {domain.name}
          </li>
        ))}
        <li>
          <span className="rd-swatch rd-dot rd-slot-0" aria-hidden="true" /> Not in a domain
        </li>
      </ul>
    </Bubble>
  );
}

function round(value: number, by = 10): number {
  return Math.round(value * by) / by;
}
