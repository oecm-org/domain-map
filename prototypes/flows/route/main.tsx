import {
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { arc, layoutMap, type Arc, type MapLayout } from '../../components/map/layout.ts';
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
  componentName,
  FlowPanel,
  FlowPicker,
  StepNav,
  stepKind,
} from '../../shared/FlowPanel.tsx';
import { flows, scenarios, walk, type Walk, type WalkEntry } from '../../shared/flows.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './route.css';

type StepEdge = Edge<
  { arc: Arc; number: number; state: 'past' | 'current' | 'future'; reduced: boolean },
  'step'
>;

const nodeTypes = { region: RegionView, card: CardView };
const edgeTypes = { step: StepView };
const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function App() {
  const [laid, setLaid] = useState<MapLayout>();
  useEffect(() => {
    void layoutMap().then(setLaid);
  }, []);
  const [flowId, setFlowId] = useState(flows[0]?.id ?? '');
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(true);
  const flow = model.flows.get(flowId);
  const current = useMemo(() => (flow ? walk(flow, picks) : undefined), [flow, picks]);
  const ways = useMemo(() => (flow ? scenarios(flow) : []), [flow]);
  const count = current?.entries.length ?? 0;
  const entry = current?.entries[Math.min(index, count - 1)];

  const open = (id: string) => {
    setFlowId(id);
    setPicks({});
    setIndex(0);
    setPlaying(false);
  };

  // Playing moves on by itself, leaving time to read each step.
  useEffect(() => {
    if (!playing || !entry) return;
    if (index >= count - 1) {
      setPlaying(false);
      return;
    }
    const words = `${entry.facts.title} ${entry.facts.description ?? ''}`.split(' ').length;
    const timer = window.setTimeout(() => setIndex((value) => value + 1), 1400 + words * 110);
    return () => window.clearTimeout(timer);
  }, [playing, index, count, entry]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('select, input, button')) return;
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(count - 1, value + 1));
      else if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1));
      else if (event.key === ' ') {
        event.preventDefault();
        setPlaying((value) => !value);
      } else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);

  if (!flow || !current || !entry) return null;
  const decision = current.decisions.find((item) => item.stepId === entry.step.id);
  const chosenWay = ways.find((way) => sameWalk(way.walk, current));
  const pick = (stepId: string, option: number) => setPicks({ ...picks, [stepId]: option });

  return (
    <ReactFlowProvider>
      <div className="app">
        <header className="topbar">
          <h1>{model.dataset.dataset.name}</h1>
          <FlowPicker flowId={flowId} onChange={open} />
          <StepNav index={index} count={count} onMove={setIndex}>
            <button
              type="button"
              className={playing ? 'is-on' : undefined}
              aria-pressed={playing}
              onClick={() => {
                if (!playing && index >= count - 1) setIndex(0);
                setPlaying(!playing);
              }}
            >
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>
          </StepNav>
          <label className="follow">
            <input
              id="follow"
              type="checkbox"
              checked={follow}
              onChange={(event) => setFollow(event.target.checked)}
            />
            Follow the steps
          </label>
        </header>
        <div className="workspace">
          <div className="stage">
            {laid && <RouteMap laid={laid} walk={current} index={index} follow={follow} />}
            <Caption
              entry={entry}
              index={index}
              count={count}
              decision={decision}
              onPick={(option) => decision && pick(decision.stepId, option)}
            />
          </div>
          <FlowPanel
            flow={flow}
            step={entry.facts}
            number={index + 1}
            context={[
              ...entry.within.map((name) => `in “${name}”`),
              ...entry.path,
              ...(entry.parallel ? [`at the same time: ${entry.parallel}`] : []),
            ]}
            onOpenFlow={open}
          >
            <section className="ways">
              <h3>Ways through this flow</h3>
              <ul>
                {ways.map((way) => (
                  <li key={way.name}>
                    <label>
                      <input
                        type="radio"
                        name="way"
                        id={`way-${way.name}`}
                        checked={way === chosenWay}
                        onChange={() => {
                          setPicks(way.picks);
                          setIndex(0);
                        }}
                      />
                      <span>
                        {way.name}
                        <small>
                          {way.walk.entries.length} steps ·{' '}
                          {way.walk.entries.at(-1)?.facts.outcome === 'success'
                            ? 'ends well'
                            : 'ends in failure'}
                        </small>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          </FlowPanel>
        </div>
      </div>
    </ReactFlowProvider>
  );
}

function sameWalk(a: Walk, b: Walk): boolean {
  return (
    a.entries.length === b.entries.length &&
    a.entries.every((entry, position) => entry.key === b.entries[position]?.key)
  );
}

function RouteMap({
  laid,
  walk: route,
  index,
  follow,
}: {
  laid: MapLayout;
  walk: Walk;
  index: number;
  follow: boolean;
}) {
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const level = useStore((state) => levelOf(state.transform[2]));
  const entry = route.entries[index];

  const involved = useMemo(() => {
    const ids = new Set<string>();
    for (const item of route.entries) {
      for (const id of [item.facts.from, item.facts.to, item.facts.actor]) if (id) ids.add(id);
    }
    return ids;
  }, [route]);

  const nodes = useMemo(() => {
    const result: Node[] = [];
    for (const region of laid.regions.values()) {
      result.push({
        id: `region:${region.id}`,
        type: 'region',
        position: { x: region.x, y: region.y },
        width: region.width,
        height: region.height,
        data: { region, lit: false },
        className: `region-node s${region.slot}`,
        zIndex: 0,
        selectable: false,
      } satisfies RegionNode);
    }
    const here = new Set(
      [entry?.facts.from, entry?.facts.to].filter((id): id is string => id !== undefined),
    );
    const doing = entry?.facts.from ? undefined : entry?.facts.actor;
    for (const [id, card] of laid.cards) {
      const steps = route.entries
        .map((item, position) => ({ item, position }))
        .filter(({ item }) => !item.facts.from && item.facts.actor === id)
        .map(({ position }) => position + 1);
      result.push({
        id: `card:${id}`,
        type: 'card',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        data: {
          componentId: id,
          slot: laid.regions.get(card.regionId)?.slot ?? 0,
          lit: here.has(id),
          dimmed: !involved.has(id),
          active: doing === id,
          steps,
        },
        className: 'card-node',
        zIndex: 2,
        selectable: false,
      } satisfies CardNode);
    }
    return result;
  }, [laid, route, entry, involved]);

  const edges = useMemo(() => {
    const seen = new Map<string, number>();
    const result: StepEdge[] = [];
    route.entries.forEach((item, position) => {
      const { from, to } = item.facts;
      const a = from ? laid.cards.get(from) : undefined;
      const b = to ? laid.cards.get(to) : undefined;
      if (!a || !b || !from || !to) return;
      // Repeated messages between the same pair bend further out, so they stay apart.
      const pair = `${from}->${to}`;
      const repeat = seen.get(pair) ?? 0;
      seen.set(pair, repeat + 1);
      result.push({
        id: `step:${position}`,
        source: `card:${from}`,
        target: `card:${to}`,
        type: 'step',
        zIndex: position === index ? 3 : 1,
        selectable: false,
        focusable: false,
        data: {
          arc: arc(a, b, 0.2 + repeat * 0.12),
          number: position + 1,
          state: position < index ? 'past' : position === index ? 'current' : 'future',
          reduced: REDUCED,
        },
      });
    });
    return result;
  }, [laid, route, index]);

  // The view starts on everything the flow touches, readable.
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current) return;
    fitted.current = true;
    const boxes = [...involved].flatMap((id) => {
      const card = laid.cards.get(id);
      return card ? [card] : [];
    });
    if (boxes.length === 0) return;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    const pane = wrapper.current?.getBoundingClientRect();
    if (!pane) return;
    const zoom = Math.max(
      0.66,
      Math.min(1, (pane.width - 80) / (right - left), (pane.height - 220) / (bottom - top)),
    );
    void flow.setViewport({
      x: pane.width / 2 - ((left + right) / 2) * zoom,
      y: (pane.height - 140) / 2 - ((top + bottom) / 2) * zoom,
      zoom,
    });
  }, [flow, laid, involved]);

  // Following keeps the current step in the middle, above the caption.
  useEffect(() => {
    if (!follow || !entry) return;
    const ids = [entry.facts.from, entry.facts.to, entry.facts.actor].filter(
      (id): id is string => id !== undefined,
    );
    const boxes = ids.flatMap((id) => {
      const card = laid.cards.get(id);
      return card ? [card] : [];
    });
    if (boxes.length === 0) return;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    const pane = wrapper.current?.getBoundingClientRect();
    if (!pane) return;
    const zoom = Math.max(
      0.66,
      Math.min(0.95, (pane.width - 160) / (right - left), (pane.height - 260) / (bottom - top)),
    );
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2 + 70 / zoom;
    void flow.setCenter(centerX, centerY, { zoom, duration: REDUCED ? 0 : 700 });
  }, [flow, laid, entry, follow]);

  return (
    <div ref={wrapper} className={`map route level-${level}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        minZoom={0.2}
        maxZoom={2}
        onMove={(_, viewport) =>
          wrapper.current?.style.setProperty('--inv', String(1 / viewport.zoom))
        }
        onInit={(instance) =>
          wrapper.current?.style.setProperty('--inv', String(1 / instance.getZoom()))
        }
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} position="top-right" />
      </ReactFlow>
    </div>
  );
}

function StepView({ data }: EdgeProps<StepEdge>) {
  if (!data) return null;
  const { arc: curve, state } = data;
  return (
    <g className={`step-arc is-${state}`}>
      <path d={curve.path} className="step-line" />
      <path
        d="M0,0 L-11,-5.5 L-11,5.5 Z"
        className="step-head"
        style={{
          transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(var(--inv, 1))`,
        }}
      />
      <g
        className="step-number"
        style={{
          transform: `translate(${curve.middle.x}px, ${curve.middle.y}px) scale(var(--inv, 1))`,
        }}
      >
        <circle r={11} />
        <text y={4}>{data.number}</text>
      </g>
      {state === 'current' && <Marker path={curve.path} end={curve.end} reduced={data.reduced} />}
    </g>
  );
}

/** A dot that travels the current message from the sender to the receiver. */
function Marker({
  path,
  end,
  reduced,
}: {
  path: string;
  end: { x: number; y: number };
  reduced: boolean;
}) {
  const motion = useRef<SVGAnimateMotionElement>(null);
  useEffect(() => {
    motion.current?.beginElement();
  }, [path]);
  if (reduced) return <circle cx={end.x} cy={end.y} r={9} className="step-marker" />;
  return (
    <circle r={9} className="step-marker">
      <animateMotion
        ref={motion}
        key={path}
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

function Caption({
  entry,
  index,
  count,
  decision,
  onPick,
}: {
  entry: WalkEntry;
  index: number;
  count: number;
  decision: Walk['decisions'][number] | undefined;
  onPick(option: number): void;
}) {
  const { facts } = entry;
  const where = [
    ...entry.within.map((name) => `in “${name}”`),
    ...entry.path,
    ...(entry.parallel ? [`at the same time: ${entry.parallel}`] : []),
  ];
  return (
    <div className="route-caption" aria-live="polite">
      <p className="route-where">
        <span className="route-count">
          Step {index + 1} of {count}
        </span>
        <span
          className={`step-badge step-${facts.type}${facts.outcome ? ` outcome-${facts.outcome}` : ''}`}
        >
          {stepKind(facts)}
        </span>
        {where.length > 0 && <span className="route-path">{where.join(' › ')}</span>}
      </p>
      <p className="route-title">{facts.title}</p>
      {(facts.from || facts.actor) && (
        <p className="route-parties">
          {componentName(facts.from ?? facts.actor)}
          {facts.to && <> → {componentName(facts.to)}</>}
          {facts.protocol && <span className="route-protocol"> · {facts.protocol}</span>}
          {facts.operations[0] && <code> {facts.operations[0]}</code>}
          {facts.timeout && <span className="route-protocol"> · up to {facts.timeout}</span>}
        </p>
      )}
      {decision && (
        <div className="route-choice" role="group" aria-label="Which way">
          <span>Which way?</span>
          {decision.options.map((option, position) => (
            <button
              key={option}
              type="button"
              aria-pressed={position === decision.chosen}
              onClick={() => onPick(position)}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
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
