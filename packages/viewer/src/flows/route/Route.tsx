import {
  existsIn,
  flowPhases,
  scenarios,
  walk,
  type Decision,
  type Scenario,
  type StepKey,
  type Walk,
  type WalkEntry,
} from '@domain-map/core';
import {
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
  type Edge,
  type EdgeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useModel } from '../../app/dataset.tsx';
import { navigate, parseHash, routeHash, useRoute } from '../../app/router.ts';
import { useHref } from '../../components/links.tsx';
import { useMapLayout, type MapLayoutState } from '../../diagram/map/cache.ts';
import type { Arc, MapLayout, Size } from '../../diagram/map/layout.ts';
import { cardNodeId, LevelControl, MapCanvas, motion } from '../../diagram/map/MapCanvas.tsx';
import { LevelPins, useLevel } from '../../diagram/map/level.tsx';
import { FullscreenButton } from '../../diagram/Fullscreen.tsx';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import { rendererStateHash } from '../../renderers/state.ts';
import type { FlowRendererProps } from '../renderer.ts';
import { StepOperationCards } from '../../contracts/OperationCard.tsx';
import { StepDetails, stepKind } from '../StepDetails.tsx';
import { flowLayout } from './compact.ts';
import { frameCards, markPoint, marksAnchor, placesOf, type Place } from './places.ts';
import { formatWay, routeWalk } from './way.ts';
import './route.css';

/** Before, at, or after the selected step; "all" when no step is selected. */
type StepState = 'all' | 'past' | 'current' | 'future';

type StepEdge = Edge<{ curve: Arc; state: StepState; faded: boolean }, 'route-step'>;

const edgeTypes = { 'route-step': StepEdgeView };
/** The zoom when the camera frames the whole route, and when it follows one step; the cards stay. */
// A step, or the whole route, is framed with both ends in view however far apart they are; the
// route keeps its components drawn at any zoom (see LevelPins below).
const WHOLE_ZOOM = { min: 0.08, max: 1 };
const STEP_ZOOM = { min: 0.08, max: 0.85 };

export default function Route(props: FlowRendererProps) {
  return (
    <ReactFlowProvider>
      {/* The route starts with its components kept, so that zooming out to see a far step
          keeps both ends and the arrow between them. */}
      <LevelPins area="route" initial={1}>
        <RouteView {...props} />
      </LevelPins>
    </ReactFlowProvider>
  );
}

function RouteView({
  flow,
  selected,
  walkthrough,
  stepHref,
  onSelectStep,
  state,
  onStateChange,
  context,
}: FlowRendererProps) {
  const { model } = useModel();
  // In an environment, the steps and subflows that do not exist there are left out.
  const environmentId = existsIn(flow, context.filter.environmentId)
    ? context.filter.environmentId
    : undefined;
  const route = useRoute();
  const href = useHref();
  // On a map of only the components of the flow, which is drawn at once, or on the whole map.
  const local = state['scope'] !== 'map';
  const whole = useMapLayout(model, undefined, 'mixed', !local);
  const compact = useMemo(
    () => (local ? flowLayout(model, flow, environmentId) : undefined),
    [local, model, flow, environmentId],
  );
  const layout: MapLayoutState = compact ? { status: 'ready', layout: compact } : whole;
  const current = routeWalk(model, flow, state, selected, environmentId);
  const ways = useMemo(
    () => scenarios(model, flow, environmentId === undefined ? {} : { environmentId }),
    [model, flow, environmentId],
  );
  const usual = routeWalk(model, flow, {}, undefined, environmentId);
  const { keys, position } = walkthrough;
  const entry = position >= 0 ? current.entries[position] : undefined;
  const decision = entry && current.decisions.find((item) => item.key === entry.key);
  const container = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(true);
  // With phases, the steps of the selected step's phase stand out and the others fade.
  const phases = flowPhases(flow);
  const phase = selected === undefined ? undefined : phases?.phaseOf(selected);
  const inPhase = useCallback(
    (key: StepKey) => phase === undefined || phases?.phaseOf(key) === phase,
    [phases, phase],
  );

  // An old link to a step on another way gets the way that leads there, and every address
  // names only the choices that differ from the usual way.
  const way = formatWay(current);
  const written = state['way'];
  // A way keeps the other choices of the route, such as what the map draws.
  const withWay = (next: string | undefined): Record<string, string> => {
    const others = Object.fromEntries(Object.entries(state).filter(([name]) => name !== 'way'));
    return next === undefined ? others : { ...others, way: next };
  };
  useEffect(() => {
    if (way !== written) onStateChange(withWay(way), { replace: true });
    // Only a change of the way matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [way, written]);

  /** Moves to a step on another way in one step. */
  const goTo = (key: StepKey | undefined, next: Walk) => {
    const nextWay = formatWay(next);
    navigate(rendererStateHash(parseHash(stepHref(key)), 'route', withWay(nextWay)));
  };
  const pick = (choice: Decision, option: number) => {
    const picks = Object.fromEntries(current.decisions.map((item) => [item.key, item.chosen]));
    const next = walk(
      model,
      flow,
      { ...picks, [choice.key]: option },
      environmentId === undefined ? {} : { environmentId },
    );
    onStateChange(withWay(formatWay(next)));
  };
  const choose = (scenario: Scenario) => {
    const onIt = scenario.walk.entries.some((item) => item.key === selected);
    if (selected === undefined || onIt) {
      onStateChange(withWay(formatWay(scenario.walk)));
      return;
    }
    // The selected step is not on the chosen way: the walk stays where the two ways part.
    let shared: StepKey | undefined;
    for (const [index, item] of current.entries.entries()) {
      if (scenario.walk.entries[index]?.key !== item.key) break;
      shared = item.key;
    }
    goTo(shared, scenario.walk);
  };

  // Playing moves on by itself, leaving time to read each step, and stops at the end. Steps it
  // takes replace each other in the history; any other move, such as Back or a click on another
  // step, stops it.
  const starting = useRef(false);
  const movedTo = useRef<StepKey | undefined>(undefined);
  useEffect(() => {
    if (!playing) return undefined;
    // Playing from the start waits until the first step is shown.
    if (starting.current) {
      if (position !== 0) return undefined;
      starting.current = false;
    }
    if (keys[position] !== movedTo.current || position >= keys.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const facts = current.entries[position]?.facts;
    const words = `${facts?.title ?? ''} ${facts?.description ?? ''}`.split(/\s+/).length;
    const next = keys[position + 1];
    const timer = window.setTimeout(
      () => {
        if (next === undefined) return;
        movedTo.current = next;
        onSelectStep(next, { replace: true });
      },
      1400 + words * 110,
    );
    return () => window.clearTimeout(timer);
    // The timer starts again only when the step or the way changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, position, keys]);
  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    const first = keys[0];
    if (first === undefined || keys.length < 2) return;
    const restart = position < 0 || position >= keys.length - 1;
    movedTo.current = restart ? first : keys[position];
    if (restart) {
      starting.current = position !== 0;
      if (position !== 0) onSelectStep(first);
    }
    setPlaying(true);
  };

  const subflowHref = (id: string) => href(['flow', id]);
  const listHref = routeHash(route, { flows: 'list' });

  return (
    <div className="route-renderer">
      <div className="dm-toolbar route-toolbar">
        <button type="button" className="secondary" disabled={keys.length === 0} onClick={play}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <label className="route-follow">
          <input
            type="checkbox"
            checked={follow}
            onChange={(event) => setFollow(event.target.checked)}
          />
          Follow the steps
        </label>
        <LevelControl />
        <FullscreenButton target={() => container.current?.closest('.route-renderer')} />
        <p className="dm-note route-note">Hold Ctrl and scroll, or pinch, to zoom.</p>
      </div>
      <div className="route-layout">
        <div
          ref={container}
          className={`${DIAGRAM_CLASS} route-diagram`}
          aria-busy={layout.status === 'pending'}
          aria-label={`${flow.name} on the map of the components`}
          role="group"
        >
          {layout.status === 'pending' && (
            <p className="dm-status" role="status">
              Drawing the map of {model.components.size.toLocaleString('en')} components...
            </p>
          )}
          {layout.status === 'failed' && (
            <p className="dm-status dm-failed" role="alert">
              The map could not be drawn ({layout.message}). <a href={listHref}>Show the list</a>,
              which has the same steps.
            </p>
          )}
          {layout.status === 'ready' && (
            <RouteStage
              layout={layout.layout}
              walk={current}
              keys={keys}
              position={position}
              follow={follow}
              inPhase={inPhase}
              container={container}
              caption={caption}
              onSelectStep={onSelectStep}
              onSelectComponent={(id) => navigate(href(['component', id]))}
            />
          )}
          <Caption
            ref={caption}
            entry={entry}
            count={keys.length}
            decision={decision}
            onPick={pick}
          />
        </div>
        <aside className="route-side">
          <StepDetails
            flow={flow}
            facts={entry?.facts}
            {...(entry ? { number: position + 1 } : {})}
            from={stepHref(selected).replace(/^#/, '')}
            subflowHref={subflowHref}
          />
          <StepOperationCards facts={entry?.facts} from={stepHref(selected).replace(/^#/, '')} />
          <Ways ways={ways} current={current} usual={usual} onChoose={choose} />
        </aside>
      </div>
    </div>
  );
}

interface StageProps {
  layout: MapLayout;
  walk: Walk;
  keys: readonly StepKey[];
  position: number;
  follow: boolean;
  inPhase(key: StepKey): boolean;
  container: RefObject<HTMLDivElement | null>;
  caption: RefObject<HTMLDivElement | null>;
  onSelectStep(key: StepKey): void;
  onSelectComponent(id: string): void;
}

function RouteStage({
  layout,
  walk: current,
  keys,
  position,
  follow,
  inPhase,
  container,
  caption,
  onSelectStep,
  onSelectComponent,
}: StageProps) {
  const flow = useReactFlow();
  const places = useMemo(() => placesOf(layout, current), [layout, current]);
  const byKey = useMemo(() => new Map(places.map((place) => [place.key, place])), [places]);
  const here = position >= 0 ? byKey.get(keys[position] ?? '') : undefined;
  const involved = useMemo(() => new Set(places.flatMap((place) => place.cards)), [places]);
  // A large map draws only what the flow touches.
  const shown = useMemo(
    () => (layout.mode === 'grid' ? involved : new Set(layout.cards.keys())),
    [layout, involved],
  );
  const active = useMemo(() => new Set(here?.cards ?? []), [here]);
  const stateOf = useCallback(
    (place: Place): StepState =>
      position < 0
        ? 'all'
        : place.number - 1 < position
          ? 'past'
          : place.number - 1 === position
            ? 'current'
            : 'future',
    [position],
  );

  const edges = useMemo<StepEdge[]>(
    () =>
      places.flatMap((place) => {
        const [from, to] = place.cards;
        if (!place.curve || from === undefined || to === undefined) return [];
        const state = stateOf(place);
        return [
          {
            id: `step:${place.key}`,
            source: cardNodeId(from),
            target: cardNodeId(to),
            type: 'route-step',
            zIndex: state === 'current' ? 3 : 1,
            selectable: false,
            focusable: false,
            data: { curve: place.curve, state, faded: !inPhase(place.key) },
          },
        ];
      }),
    [places, stateOf, inPhase],
  );

  const pane = useCallback((): Size => {
    const box = container.current?.getBoundingClientRect();
    return { width: box?.width ?? 800, height: box?.height ?? 600 };
  }, [container]);
  const cameraFor = useCallback(
    (place: Place | undefined) =>
      place
        ? frameCards(layout, place.cards, pane(), caption.current?.offsetHeight ?? 0, STEP_ZOOM)
        : frameCards(layout, involved, pane(), caption.current?.offsetHeight ?? 0, WHOLE_ZOOM),
    [layout, involved, pane, caption],
  );

  // The view starts on the selected step when it follows the steps, and on the whole route
  // otherwise; then it follows each step.
  const onInit = useCallback(
    (instance: ReactFlowInstance) => {
      const camera = cameraFor(follow ? here : undefined);
      if (camera) void instance.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 0 });
    },
    // The first view only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Another map, such as one of only the components of the flow, is framed anew.
  const framed = useRef(layout);
  useEffect(() => {
    if (framed.current === layout) return;
    framed.current = layout;
    const camera = cameraFor(follow ? here : undefined);
    if (camera) void flow.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 0 });
    // Only another map moves the view here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  // The arrow keys move along the walk; the keyboard focus follows onto the new step's mark,
  // before the camera moves, so that the camera frames the step rather than only the mark.
  const focusFollows = useRef(false);
  useEffect(() => {
    if (!focusFollows.current) return;
    focusFollows.current = false;
    if (!here) return;
    container.current
      ?.querySelector<HTMLElement>(`[data-step-key="${CSS.escape(here.key)}"]`)
      ?.focus({ preventScroll: true });
  }, [here, container]);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      return;
    }
    if (!follow || !here) return;
    const camera = cameraFor(here);
    if (camera)
      void flow.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: motion(700) });
    // Only a new step, or following again, moves the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here?.key, follow]);

  // The test controller brings a step's mark into view, zoomed in far enough for it to be drawn.
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (key) => {
        const box = element.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight)
          element.scrollIntoView({ block: 'center' });
        const place = byKey.get(key);
        const point = place && markPoint(layout, place);
        if (point)
          void flow.setCenter(point.x, point.y, {
            zoom: Math.max(flow.getZoom(), 0.8),
            duration: 0,
          });
      },
    });
  }, [container, byKey, layout, flow]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next: StepKey | undefined;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = position < 0 ? keys[0] : keys[position + 1];
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = position > 0 ? keys[position - 1] : undefined;
        break;
      case 'Home':
        next = keys[0];
        break;
      case 'End':
        next = keys.at(-1);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next === undefined || next === keys[position]) return;
    focusFollows.current = true;
    onSelectStep(next);
  };

  // One mark at a time takes the keyboard focus: the selected step's, or the first.
  const focusable = here?.key ?? places[0]?.key;

  return (
    <div className="route-stage" onKeyDown={onKeyDown}>
      <MapCanvas
        layout={layout}
        shown={shown}
        lit={involved}
        active={active}
        extraEdges={edges}
        extraEdgeTypes={edgeTypes}
        onSelectCard={onSelectComponent}
        onInit={onInit}
        zoomOnScroll={false}
        minimap={false}
      >
        <StepMarks
          layout={layout}
          places={places}
          stateOf={stateOf}
          inPhase={inPhase}
          focusable={focusable}
          onSelect={onSelectStep}
        />
      </MapCanvas>
    </div>
  );
}

/** The arrow of a step between two components; the current one carries a travelling dot. */
function StepEdgeView({ data }: EdgeProps<StepEdge>) {
  if (!data) return null;
  const { curve, state, faded } = data;
  return (
    <g className={`route-step route-is-${state}${faded ? ' route-out-of-phase' : ''}`}>
      <path d={curve.path} className="route-step-line" />
      <path
        d="M0,0 L-11,-5.5 L-11,5.5 Z"
        className="route-step-head"
        style={{
          transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(var(--inv, 1))`,
        }}
      />
      {state === 'current' && <Traveller path={curve.path} end={curve.end} />}
    </g>
  );
}

/** A dot that travels the current step from the sender to the receiver. */
function Traveller({ path, end }: { path: string; end: { x: number; y: number } }) {
  const moving = useRef<SVGAnimateMotionElement>(null);
  const still = motion(1) === 0;
  useEffect(() => {
    moving.current?.beginElement();
  }, [path]);
  if (still) return <circle cx={end.x} cy={end.y} r={8} className="route-traveller" />;
  return (
    <circle r={8} className="route-traveller">
      <animateMotion
        ref={moving}
        path={path}
        dur="0.9s"
        begin="indefinite"
        fill="freeze"
        calcMode="spline"
        keyTimes="0;1"
        keySplines="0.4 0 0.2 1"
      />
    </circle>
  );
}

/**
 * The numbered marks of the steps: on the middle of each arc, and in a row on the cards for
 * steps without an arc. They keep their size on screen, and the components level and closer
 * draw them.
 */
function StepMarks({
  layout,
  places,
  stateOf,
  inPhase,
  focusable,
  onSelect,
}: {
  layout: MapLayout;
  places: readonly Place[];
  stateOf(place: Place): StepState;
  inPhase(key: StepKey): boolean;
  focusable: StepKey | undefined;
  onSelect(key: StepKey): void;
}) {
  const level = useLevel();
  const rows = useMemo(() => {
    const result = new Map<string, Place[]>();
    for (const place of places) {
      if (place.cardId === undefined) continue;
      result.set(place.cardId, [...(result.get(place.cardId) ?? []), place]);
    }
    return result;
  }, [places]);
  if (level === 0) return null;
  const mark = (place: Place) => (
    <Mark
      key={place.key}
      place={place}
      state={stateOf(place)}
      faded={!inPhase(place.key)}
      focusable={place.key === focusable}
      onSelect={onSelect}
    />
  );
  return (
    <ViewportPortal>
      {places.map((place) =>
        place.curve ? (
          <div
            key={place.key}
            className="route-marks nodrag nopan"
            style={{
              transform: `translate(${place.curve.middle.x}px, ${place.curve.middle.y}px) scale(var(--inv, 1)) translate(-50%, -50%)`,
            }}
          >
            {mark(place)}
          </div>
        ) : null,
      )}
      {[...rows].map(([cardId, row]) => {
        const at = marksAnchor(layout, cardId);
        if (!at) return null;
        return (
          <div
            key={cardId}
            className="route-marks route-marks-row nodrag nopan"
            style={{
              transform: `translate(${at.x}px, ${at.y}px) scale(var(--inv, 1)) translate(-100%, -50%)`,
            }}
          >
            {row.map(mark)}
          </div>
        );
      })}
    </ViewportPortal>
  );
}

function Mark({
  place,
  state,
  faded,
  focusable,
  onSelect,
}: {
  place: Place;
  state: StepState;
  faded: boolean;
  focusable: boolean;
  onSelect(key: StepKey): void;
}) {
  const { entry, number } = place;
  const { facts } = entry;
  const outcome = facts.outcome ? ` route-outcome-${facts.outcome}` : '';
  return (
    <button
      type="button"
      className={`route-mark route-mark-${facts.type}${outcome} route-is-${state}${faded ? ' route-out-of-phase' : ''}`}
      data-step-key={entry.key}
      aria-current={state === 'current' ? 'step' : undefined}
      aria-label={`Step ${number}: ${facts.title}, ${stepKind(facts).toLowerCase()}`}
      title={facts.title}
      tabIndex={focusable ? 0 : -1}
      onClick={() => onSelect(entry.key)}
    >
      <span data-step-label>{number}</span>
    </button>
  );
}

/** What happens at the current step, over the bottom of the map, with a choice at a decision. */
function Caption({
  ref,
  entry,
  count,
  decision,
  onPick,
}: {
  ref: RefObject<HTMLDivElement | null>;
  entry: WalkEntry | undefined;
  count: number;
  decision: Decision | undefined;
  onPick(decision: Decision, option: number): void;
}) {
  const { model } = useModel();
  const name = (id: string | undefined) =>
    id === undefined ? '' : (model.components.get(id)?.name ?? id);
  if (!entry) {
    return (
      <div ref={ref} className="route-caption">
        <p className="route-caption-title">
          {count} step{count === 1 ? '' : 's'} on this way
        </p>
        <p className="route-caption-hint">
          Play the route, or go through it with Start walkthrough. Each decision on the way lets you
          choose where it goes.
        </p>
      </div>
    );
  }
  const { facts } = entry;
  const where = [
    ...entry.within.map((flowName) => `in “${flowName}”`),
    ...entry.path,
    ...(entry.parallel ? [`at the same time: ${entry.parallel}`] : []),
  ];
  return (
    <div ref={ref} className="route-caption">
      <p className="route-caption-where">
        <span
          className={`flow-kind flow-kind-${facts.type}${facts.outcome ? ` flow-outcome-${facts.outcome}` : ''}`}
        >
          {stepKind(facts)}
        </span>
        {where.length > 0 && <span className="route-caption-path">{where.join(' › ')}</span>}
      </p>
      <p className="route-caption-title">{facts.title}</p>
      {(facts.from ?? facts.actor) !== undefined && (
        <p className="route-caption-parties">
          {name(facts.from ?? facts.actor)}
          {facts.to !== undefined && <> → {name(facts.to)}</>}
          {facts.protocol && <span className="route-caption-muted"> · {facts.protocol}</span>}
        </p>
      )}
      {decision && (
        <div className="route-choice" role="group" aria-label="Which way">
          <span>Which way?</span>
          {decision.options.map((option, index) => (
            <button
              key={option}
              type="button"
              aria-pressed={index === decision.chosen}
              onClick={() => onPick(decision, index)}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Every way through the flow; choosing one shows it. */
function Ways({
  ways,
  current,
  usual,
  onChoose,
}: {
  ways: readonly Scenario[];
  current: Walk;
  usual: Walk;
  onChoose(way: Scenario): void;
}) {
  const id = useId();
  const signature = (value: Walk) => value.entries.map((entry) => entry.key).join(' ');
  if (ways.length < 2) return null;
  // Names come from the options taken and can repeat, such as two failures without a description.
  const seen = new Map<string, number>();
  const named = ways.map((way) => {
    const count = (seen.get(way.name) ?? 0) + 1;
    seen.set(way.name, count);
    return { way, name: count > 1 ? `${way.name} (${count})` : way.name };
  });
  return (
    <section className="route-ways" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Ways through this flow</h2>
      <ul>
        {named.map(({ way, name }) => (
          <li key={signature(way.walk)}>
            <label>
              <input
                type="radio"
                name={`${id}-way`}
                checked={signature(way.walk) === signature(current)}
                onChange={() => onChoose(way)}
              />
              <span>
                {signature(way.walk) === signature(usual) ? `${name} (usual)` : name}
                <small>
                  {way.walk.entries.length} steps, {ending(way.walk)}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {ways.length >= 64 && <p className="muted">The first 64 ways are listed.</p>}
    </section>
  );
}

function ending(value: Walk): string {
  switch (value.entries.at(-1)?.facts.outcome) {
    case 'success':
      return 'ends well';
    case 'failure':
      return 'ends in failure';
    case 'cancelled':
      return 'is cancelled';
    default:
      return 'runs to its last step';
  }
}
