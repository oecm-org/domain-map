import {
  Controls,
  EdgeLabelRenderer,
  ViewportPortal,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  arc,
  layoutMap,
  type Arc,
  type MapLayout,
  type RouteKind,
} from '../../components/map/layout.ts';
import '../../components/map/map.css';
import {
  CardView,
  levelOf,
  RegionView,
  type CardNode,
  type RegionNode,
} from '../../components/map/views.tsx';
import '../../flows/route/route.css';
import {
  ContractPanel,
  OperationBadge,
  Party,
  type ContractSelection,
} from '../../shared/ContractPanel.tsx';
import {
  contracts,
  documentOf,
  placeOf,
  type Field,
  type Operation,
  type Use,
} from '../../shared/contracts-alt.ts';
import { model } from '../../shared/data.ts';
import { FlowPicker, StepNav, stepKind } from '../../shared/FlowPanel.tsx';
import { flows, walk, type Walk, type WalkEntry } from '../../shared/flows.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import { nearestPoint, placeCard, type Rect } from './place.ts';
import './layer.css';

type Mode = 'flow' | 'map';

/** What one line of the map carries, contract by contract. */
interface Carried {
  id: string;
  source: string;
  target: string;
  kind: RouteKind;
  operations: Operation[];
  gaps: Use[];
}

/** The card's subject: the operations and missing contracts of one line, or of one step. */
interface Subject {
  key: string;
  operations: Operation[];
  gaps: Use[];
  from: string;
  to: string;
  anchor: { x: number; y: number };
  /** The step is the answer coming back. */
  response: boolean;
}

type ContractEdge = Edge<
  {
    arc: Arc;
    chip: { x: number; y: number };
    carried: Carried;
    state: 'normal' | 'lit' | 'dim';
    open: boolean;
    onOpen(id: string): void;
  },
  'contract'
>;
type StepEdge = Edge<
  { arc: Arc; number: number; state: 'past' | 'current' | 'future'; contract: boolean },
  'step'
>;

const nodeTypes = { region: RegionView, card: CardView };
/** The key of the chip for a component's operations that nothing uses. */
const UNUSED = 'unused:';
const edgeTypes = { step: StepView, contract: LineView };
const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function operationsOf(interactionId: string): Operation[] {
  return (contracts.byInteraction.get(interactionId) ?? []).flatMap((key) => {
    const operation = contracts.operations.get(key);
    return operation ? [operation] : [];
  });
}

function carriedBy(laid: MapLayout): Map<string, Carried> {
  const result = new Map<string, Carried>();
  for (const route of laid.routes) {
    const between = [...model.interactions.values()].filter(
      (interaction) =>
        interaction.sourceId === route.source && interaction.targetId === route.target,
    );
    const operations = [...new Set(between.flatMap((interaction) => operationsOf(interaction.id)))];
    const gaps = contracts.gaps.filter((gap) =>
      between.some((interaction) => interaction.id === gap.interactionId),
    );
    result.set(route.id, {
      id: route.id,
      source: route.source,
      target: route.target,
      kind: route.kind,
      operations,
      gaps,
    });
  }
  return result;
}

function App() {
  const [laid, setLaid] = useState<MapLayout>();
  useEffect(() => {
    void layoutMap().then(setLaid);
  }, []);
  const [mode, setMode] = useState<Mode>('flow');
  // The flow
  const [flowId, setFlowId] = useState(flows[0]?.id ?? '');
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(true);
  // The map
  const [routeId, setRouteId] = useState<string>();
  const [component, setComponent] = useState<string>();
  // Both
  const [tab, setTab] = useState(0);
  const [panel, setPanel] = useState<ContractSelection>();

  const flow = model.flows.get(flowId);
  const current = useMemo(() => (flow ? walk(flow, picks) : undefined), [flow, picks]);
  const count = current?.entries.length ?? 0;
  const entry = current?.entries[Math.min(index, count - 1)];
  const carried = useMemo(() => (laid ? carriedBy(laid) : new Map<string, Carried>()), [laid]);

  const subject = useMemo((): Subject | undefined => {
    if (!laid) return undefined;
    if (mode === 'map') {
      // Operations nothing uses have no line; their chip sits on the component offering them.
      if (routeId?.startsWith(UNUSED)) {
        const id = routeId.slice(UNUSED.length);
        const card = laid.cards.get(id);
        if (!card) return undefined;
        return {
          key: routeId,
          operations: contracts.unused.filter((operation) => operation.providers.includes(id)),
          gaps: [],
          from: id,
          to: id,
          anchor: { x: card.x + card.width - 18, y: card.y },
          response: false,
        };
      }
      const line = routeId ? carried.get(routeId) : undefined;
      const a = line && laid.cards.get(line.source);
      const b = line && laid.cards.get(line.target);
      if (!line || !a || !b) return undefined;
      return {
        key: line.id,
        operations: line.operations,
        gaps: line.gaps,
        from: line.source,
        to: line.target,
        anchor: arc(a, b).middle,
        response: false,
      };
    }
    if (!entry || entry.step.type !== 'interaction' || !entry.facts.from || !entry.facts.to)
      return undefined;
    const interactionId = entry.step.interactionId;
    const operations = operationsOf(interactionId);
    const gaps = contracts.gaps.filter((gap) => gap.interactionId === interactionId);
    const a = laid.cards.get(entry.facts.from);
    const b = laid.cards.get(entry.facts.to);
    if (!a || !b || (operations.length === 0 && gaps.length === 0)) return undefined;
    return {
      key: entry.key,
      operations,
      gaps,
      from: entry.facts.from,
      to: entry.facts.to,
      anchor: stepArcs(laid, current).get(index)?.middle ?? arc(a, b).middle,
      response: entry.facts.response,
    };
  }, [laid, mode, routeId, carried, entry, current, index]);

  // A new subject starts on its first tab, and the panel follows it.
  useEffect(() => {
    setTab(0);
    const first = subject?.operations[0];
    const gap = subject?.gaps[0];
    if (first) setPanel({ type: 'operation', key: first.key });
    else if (gap) setPanel({ type: 'gap', id: gap.interactionId });
    else setPanel(undefined);
  }, [subject?.key, mode]);

  const open = (id: string) => {
    setFlowId(id);
    setPicks({});
    setIndex(0);
    setPlaying(false);
  };

  // Playing moves on by itself, leaving time to read each card.
  useEffect(() => {
    if (mode !== 'flow' || !playing || !entry) return;
    if (index >= count - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setIndex((value) => value + 1), subject ? 3200 : 1600);
    return () => window.clearTimeout(timer);
  }, [mode, playing, index, count, entry, subject]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (mode !== 'flow') return;
      if ((event.target as HTMLElement).closest('select, input, button, [role="tab"]')) return;
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(count - 1, value + 1));
      else if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1));
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, mode]);

  const decision =
    mode === 'flow' && entry
      ? current?.decisions.find((item) => item.stepId === entry.step.id)
      : undefined;
  const actions =
    panel?.type === 'component' && mode === 'map'
      ? [
          {
            label: 'Clear the selection',
            run: () => {
              setComponent(undefined);
              setPanel(undefined);
            },
          },
        ]
      : undefined;

  return (
    <ReactFlowProvider>
      <div className="app">
        <header className="topbar">
          <h1>{model.dataset.dataset.name}</h1>
          <div className="segmented" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === 'flow'} onClick={() => setMode('flow')}>
              Flow
            </button>
            <button type="button" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
              Map
            </button>
          </div>
          {mode === 'flow' ? (
            <>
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
            </>
          ) : (
            <span className="hint">
              Each line carries its operations as a chip; open one to see its card. Red chips mark
              lines without a contract, amber ones operations nothing uses.
            </span>
          )}
        </header>
        <div className="workspace">
          <div className="stage">
            {laid && (
              <LayerMap
                laid={laid}
                mode={mode}
                carried={carried}
                walk={current}
                index={index}
                follow={follow}
                routeId={routeId}
                component={component}
                subject={subject}
                onRoute={(id) => {
                  setRouteId(id);
                  setComponent(undefined);
                }}
                onComponent={(id) => {
                  setComponent(id);
                  setRouteId(undefined);
                  setPanel({ type: 'component', id });
                }}
              >
                {subject && (
                  <Callout
                    subject={subject}
                    tab={tab}
                    onTab={(next) => {
                      setTab(next);
                      const operation = subject.operations[next];
                      const gap = subject.gaps[next - subject.operations.length];
                      if (operation) setPanel({ type: 'operation', key: operation.key });
                      else if (gap) setPanel({ type: 'gap', id: gap.interactionId });
                    }}
                    onClose={mode === 'map' ? () => setRouteId(undefined) : undefined}
                    laid={laid}
                  />
                )}
              </LayerMap>
            )}
            {mode === 'flow' && entry && (
              <StepBanner
                entry={entry}
                index={index}
                count={count}
                hasCard={subject !== undefined}
                decision={decision}
                onPick={(option) => decision && setPicks({ ...picks, [decision.stepId]: option })}
              />
            )}
            <Legend mode={mode} />
          </div>
          <ContractPanel
            selection={panel}
            onSelect={setPanel}
            actions={actions}
            empty={
              mode === 'flow'
                ? 'This step uses no contract: it is work inside one component, a decision or a wait. Step on to the next request or message.'
                : 'Open an operation chip on a line of the map, or select a component.'
            }
          >
            {mode === 'flow' && flow && entry && (
              <section className="layer-step">
                <h3>In the flow</h3>
                <p>
                  <strong>{flow.name}</strong>, step {index + 1} of {count}
                </p>
                <p className="muted">{entry.facts.title}</p>
              </section>
            )}
          </ContractPanel>
        </div>
      </div>
    </ReactFlowProvider>
  );
}

/**
 * Where a line's chip goes: its middle, or the nearest point along it that is not on a
 * component card, so the chip hides no name.
 */
function chipPoint(curve: Arc, laid: MapLayout): { x: number; y: number } {
  const numbers = curve.path.match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? [];
  const [sx = 0, sy = 0, cx = 0, cy = 0, ex = 0, ey = 0] = numbers;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * sx + 2 * (1 - t) * t * cx + t ** 2 * ex,
    y: (1 - t) ** 2 * sy + 2 * (1 - t) * t * cy + t ** 2 * ey,
  });
  const margin = 18;
  const free = (point: { x: number; y: number }) =>
    [...laid.cards.values()].every(
      (card) =>
        point.x < card.x - margin ||
        point.x > card.x + card.width + margin ||
        point.y < card.y - margin ||
        point.y > card.y + card.height + margin,
    );
  for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) {
    const point = at(t);
    if (free(point)) return point;
  }
  return curve.middle;
}

/** The arcs of a walk's steps, with repeated pairs bending further out. */
function stepArcs(laid: MapLayout, route: Walk | undefined): Map<number, Arc> {
  const result = new Map<number, Arc>();
  const seen = new Map<string, number>();
  route?.entries.forEach((item, position) => {
    const { from, to } = item.facts;
    const a = from ? laid.cards.get(from) : undefined;
    const b = to ? laid.cards.get(to) : undefined;
    if (!a || !b || !from || !to) return;
    const pair = `${from}->${to}`;
    const repeat = seen.get(pair) ?? 0;
    seen.set(pair, repeat + 1);
    result.set(position, arc(a, b, 0.2 + repeat * 0.12));
  });
  return result;
}

function LayerMap({
  laid,
  mode,
  carried,
  walk: route,
  index,
  follow,
  routeId,
  component,
  subject,
  onRoute,
  onComponent,
  children,
}: {
  laid: MapLayout;
  mode: Mode;
  carried: Map<string, Carried>;
  walk: Walk | undefined;
  index: number;
  follow: boolean;
  routeId: string | undefined;
  component: string | undefined;
  subject: Subject | undefined;
  onRoute(id: string | undefined): void;
  onComponent(id: string): void;
  children?: ReactNode;
}) {
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const level = useStore((state) => levelOf(state.transform[2]));
  const entry = route?.entries[index];
  const arcs = useMemo(() => stepArcs(laid, route), [laid, route]);

  const involved = useMemo(() => {
    const ids = new Set<string>();
    if (mode === 'flow') {
      for (const item of route?.entries ?? [])
        for (const id of [item.facts.from, item.facts.to, item.facts.actor]) if (id) ids.add(id);
    } else if (component) {
      ids.add(component);
      for (const line of carried.values()) {
        if (line.source === component) ids.add(line.target);
        if (line.target === component) ids.add(line.source);
      }
    }
    return ids;
  }, [mode, route, component, carried]);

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
      mode === 'flow'
        ? [entry?.facts.from, entry?.facts.to].filter((id): id is string => id !== undefined)
        : [subject?.from, subject?.to, component].filter((id): id is string => id !== undefined),
    );
    const doing = mode === 'flow' && !entry?.facts.from ? entry?.facts.actor : undefined;
    for (const [id, card] of laid.cards) {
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
          dimmed: involved.size > 0 && !involved.has(id),
          active: doing === id,
        },
        className: 'card-node',
        zIndex: 2,
        selectable: false,
      } satisfies CardNode);
    }
    return result;
  }, [laid, mode, entry, subject, component, involved]);

  const edges = useMemo((): Edge[] => {
    if (mode === 'flow') {
      const result: StepEdge[] = [];
      route?.entries.forEach((item, position) => {
        const curve = arcs.get(position);
        const { from, to } = item.facts;
        if (!curve || !from || !to) return;
        result.push({
          id: `step:${position}`,
          source: `card:${from}`,
          target: `card:${to}`,
          type: 'step',
          zIndex: position === index ? 3 : 1,
          selectable: false,
          focusable: false,
          data: {
            arc: curve,
            number: position + 1,
            state: position < index ? 'past' : position === index ? 'current' : 'future',
            contract:
              item.step.type === 'interaction' && operationsOf(item.step.interactionId).length > 0,
          },
        });
      });
      return result;
    }
    const result: ContractEdge[] = [];
    for (const line of carried.values()) {
      const a = laid.cards.get(line.source);
      const b = laid.cards.get(line.target);
      if (!a || !b) continue;
      const touches =
        component === undefined || line.source === component || line.target === component;
      result.push({
        id: `line:${line.id}`,
        source: `card:${line.source}`,
        target: `card:${line.target}`,
        type: 'contract',
        zIndex: line.id === routeId ? 4 : 3,
        selectable: false,
        focusable: false,
        className: 'route-edge',
        data: {
          arc: arc(a, b),
          chip: chipPoint(arc(a, b), laid),
          carried: line,
          state: line.id === routeId ? 'lit' : touches ? 'normal' : 'dim',
          open: line.id === routeId,
          onOpen: onRoute,
        },
      });
    }
    return result;
  }, [mode, route, arcs, index, carried, laid, component, routeId, onRoute]);

  // The map starts on the busiest part, readable; the flow starts on what it touches.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const pane = wrapper.current?.getBoundingClientRect();
    const focus = mode === 'flow' ? [...involved] : ['api-gateway', 'transfer-service'];
    const boxes = focus.flatMap((id) => {
      const card = laid.cards.get(id);
      return card ? [card] : [];
    });
    if (!pane || boxes.length === 0) return;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    const zoom = Math.max(
      0.66,
      Math.min(0.9, (pane.width - 80) / (right - left), (pane.height - 80) / (bottom - top)),
    );
    void flow.setViewport({
      x: pane.width / 2 - ((left + right) / 2) * zoom,
      y: pane.height / 2 - ((top + bottom) / 2) * zoom,
      zoom,
    });
  }, [flow, laid, involved, mode]);

  // The map shows as much as it can while the chips stay readable.
  const shown = useRef(mode);
  useEffect(() => {
    if (shown.current === mode) return;
    shown.current = mode;
    if (mode === 'map')
      void flow.fitView({
        padding: 0.04,
        minZoom: 0.64,
        maxZoom: 0.8,
        duration: REDUCED ? 0 : 500,
      });
  }, [flow, mode]);

  // Following keeps the current step and its card in view.
  useEffect(() => {
    if (mode !== 'flow' || !follow || !entry) return;
    const ids = [entry.facts.from, entry.facts.to, entry.facts.actor].filter(
      (id): id is string => id !== undefined,
    );
    const boxes = ids.flatMap((id) => {
      const card = laid.cards.get(id);
      return card ? [card] : [];
    });
    const pane = wrapper.current?.getBoundingClientRect();
    if (boxes.length === 0 || !pane) return;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    // Room for the card beside the pair.
    const zoom = Math.max(
      0.55,
      Math.min(0.72, (pane.width - 420) / (right - left), (pane.height - 160) / (bottom - top)),
    );
    void flow.setCenter((left + right) / 2, (top + bottom) / 2 - 20 / zoom, {
      zoom,
      duration: REDUCED ? 0 : 650,
    });
  }, [flow, laid, entry, follow, mode]);

  return (
    <div ref={wrapper} className={`map route layer level-${level} mode-${mode}`}>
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
        onNodeClick={(_, node) => {
          if (mode === 'map' && node.type === 'card')
            onComponent((node as CardNode).data.componentId);
        }}
        onPaneClick={() => mode === 'map' && onRoute(undefined)}
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} position="top-right" />
        {mode === 'map' && (
          <ViewportPortal>
            {[...laid.cards].map(([id, card]) => {
              const unused = contracts.unused.filter((operation) =>
                operation.providers.includes(id),
              );
              if (unused.length === 0) return null;
              return (
                <div
                  key={id}
                  className={`chip-anchor nodrag nopan${involved.size > 0 && !involved.has(id) ? ' is-dim' : ''}`}
                  style={{ transform: `translate(${card.x + card.width - 18}px, ${card.y}px)` }}
                >
                  <button
                    type="button"
                    className="op-chip is-unused"
                    aria-expanded={routeId === `${UNUSED}${id}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onRoute(`${UNUSED}${id}`);
                    }}
                  >
                    <span className="op-chip-name">{unused.length} not used</span>
                    <span className="op-chip-short">{unused.length} unused</span>
                  </button>
                </div>
              );
            })}
          </ViewportPortal>
        )}
      </ReactFlow>
      {children}
    </div>
  );
}

function StepView({ data }: EdgeProps<StepEdge>) {
  if (!data) return null;
  const { arc: curve, state } = data;
  return (
    <g className={`step-arc is-${state}${data.contract ? ' has-contract' : ''}`}>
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
    </g>
  );
}

/** A line of the map with a chip for what it carries: operations, or no contract at all. */
function LineView({ data }: EdgeProps<ContractEdge>) {
  if (!data) return null;
  const onOpen = data.onOpen;
  const { arc: curve, carried: line } = data;
  const kind = line.kind;
  const first = line.operations[0];
  return (
    <>
      <g
        className={`arc arc-${kind} is-${data.state === 'normal' ? 'normal' : data.state}${line.gaps.length > 0 && line.operations.length === 0 ? ' arc-gap' : ''}`}
      >
        <path d={curve.path} className="arc-line" />
        <path
          d="M0,0 L-11,-5.5 L-11,5.5 Z"
          className="arc-head"
          style={{
            transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(var(--inv, 1))`,
          }}
        />
      </g>
      {(line.operations.length > 0 || line.gaps.length > 0) && (
        <EdgeLabelRenderer>
          <div
            className={`chip-anchor nodrag nopan is-${data.state}`}
            style={{ transform: `translate(${data.chip.x}px, ${data.chip.y}px)` }}
          >
            <button
              type="button"
              className={`op-chip${line.operations.length === 0 ? ' is-gap' : ''}${line.operations.length > 1 ? ' is-deck' : ''}`}
              aria-expanded={data.open}
              aria-label={`${line.operations.length} operations and ${line.gaps.length} interactions without a contract from ${model.components.get(line.source)?.name} to ${model.components.get(line.target)?.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onOpen(line.id);
              }}
            >
              {first ? (
                <>
                  <OperationBadge operation={first} />
                  {line.operations.length > 1 && (
                    <span className="op-chip-count">×{line.operations.length}</span>
                  )}
                  <span className="op-chip-name">
                    {line.operations.length === 1
                      ? first.name
                      : `${line.operations.length} operations`}
                  </span>
                </>
              ) : (
                <span>
                  <span className="op-chip-name">no contract</span>
                  <span className="op-chip-short" aria-hidden="true">
                    ✕
                  </span>
                  {line.gaps.length > 1 ? ` ×${line.gaps.length}` : ''}
                </span>
              )}
              {first && line.gaps.length > 0 && (
                <span className="op-chip-gap">+{line.gaps.length} without</span>
              )}
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** The operation card, beside the line it belongs to, with a leader line to it. */
function Callout({
  subject,
  tab,
  onTab,
  onClose,
  laid,
}: {
  subject: Subject;
  tab: number;
  onTab(tab: number): void;
  onClose: (() => void) | undefined;
  laid: MapLayout;
}) {
  const [x, y, zoom] = useStore((state) => state.transform);
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const card = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 340, height: 260 });
  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const measure = () => setSize({ width: element.offsetWidth, height: element.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [subject.key, tab]);

  const toScreen = (point: { x: number; y: number }) => ({
    x: point.x * zoom + x,
    y: point.y * zoom + y,
  });
  const anchor = toScreen(subject.anchor);
  const screenBox = (id: string) => {
    const box = laid.cards.get(id);
    if (!box) return [];
    const corner = toScreen(box);
    return [{ x: corner.x, y: corner.y, width: box.width * zoom, height: box.height * zoom }];
  };
  const avoid = [subject.from, subject.to].flatMap(screenBox);
  const spare = [...laid.cards.keys()]
    .filter((id) => id !== subject.from && id !== subject.to)
    .flatMap(screenBox);
  // The step banner sits at the top of the view.
  const bounds: Rect = { x: 0, y: 92, width, height: height - 92 };
  const place = placeCard(anchor, size, avoid, bounds, 36, spare);
  const end = nearestPoint(place, anchor);
  // The line starts at the edge of the step number, which sits on the anchor.
  const length = Math.hypot(end.x - anchor.x, end.y - anchor.y) || 1;
  const start = {
    x: anchor.x + ((end.x - anchor.x) / length) * 13,
    y: anchor.y + ((end.y - anchor.y) / length) * 13,
  };
  const visible =
    anchor.x > -40 && anchor.y > -40 && anchor.x < width + 40 && anchor.y < height + 40;

  const items = [
    ...subject.operations.map((operation) => ({ type: 'operation' as const, operation })),
    ...subject.gaps.map((gap) => ({ type: 'gap' as const, gap })),
  ];
  const item = items[Math.min(tab, items.length - 1)];
  if (!item) return null;
  return (
    <div className={`callout${visible ? '' : ' is-away'}`}>
      <svg className="callout-leader" width={width} height={height} aria-hidden="true">
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
      </svg>
      <div
        ref={card}
        className={`op-card${item.type === 'gap' ? ' is-gap' : ''}`}
        style={{ left: place.x, top: place.y }}
        role="region"
        aria-label="Operation card"
      >
        {items.length > 1 && (
          <div className="op-card-tabs" role="tablist" aria-label="Operations on this line">
            {items.map((choice, position) => (
              <button
                key={choice.type === 'operation' ? choice.operation.key : choice.gap.interactionId}
                type="button"
                role="tab"
                aria-selected={position === tab}
                onClick={() => onTab(position)}
              >
                {choice.type === 'operation' ? (
                  <>
                    <OperationBadge operation={choice.operation} />
                    {choice.operation.name}
                  </>
                ) : (
                  <>
                    <span className="op-badge op-none">NONE</span>
                    {choice.gap.name}
                  </>
                )}
              </button>
            ))}
          </div>
        )}
        {onClose && (
          <button
            type="button"
            className="op-card-close"
            aria-label="Close the card"
            onClick={onClose}
          >
            ×
          </button>
        )}
        {item.type === 'operation' ? (
          <OperationCard
            operation={item.operation}
            response={subject.response}
            from={subject.from}
            to={subject.to}
          />
        ) : (
          <GapCard gap={item.gap} />
        )}
      </div>
    </div>
  );
}

function shortFields(fields: readonly Field[], limit = 6) {
  const sorted = [...fields].sort((a, b) => Number(b.required) - Number(a.required));
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}

function FieldLines({ fields }: { fields: readonly Field[] }) {
  const { shown, more } = shortFields(fields);
  return (
    <ul className="op-card-fields">
      {shown.map((field) => (
        <li key={`${field.location ?? ''}:${field.name}`}>
          <code>
            {field.name}
            {field.required && <span className="field-required">*</span>}
          </code>
          {field.location && field.location !== 'body' && (
            <span className="ft-location">{field.location}</span>
          )}
          <span className="op-card-type">
            {field.values ? field.values.join(' | ') : field.type}
          </span>
        </li>
      ))}
      {more > 0 && <li className="muted">and {more} more</li>}
    </ul>
  );
}

function OperationCard({
  operation,
  response,
  from,
  to,
}: {
  operation: Operation;
  response: boolean;
  from: string;
  to: string;
}) {
  const document = documentOf(operation);
  const request = operation.request;
  const outcomes = operation.responses;
  const requestPart = (request || operation.parameters.length > 0) && (
    <section className={response ? 'is-quiet' : undefined}>
      <h4>
        {request?.label ?? 'Parameters'}
        {request && (
          <span>
            {request.list && request.role !== 'record' ? 'list of ' : ''}
            {request.definition ?? request.type}
          </span>
        )}
      </h4>
      <FieldLines
        fields={[
          ...operation.parameters.filter(
            (field) => field.location === 'header' || field.location === 'path',
          ),
          ...(request?.fields ?? []),
        ]}
      />
    </section>
  );
  const responsePart = outcomes.length > 0 && (
    <section className={response ? 'is-now' : undefined}>
      <h4>{operation.kind === 'rpc' ? 'Returns' : 'Responses'}</h4>
      <ul className="op-card-outcomes">
        {outcomes.map((outcome) => (
          <li key={outcome.status}>
            {operation.kind === 'http' && (
              <span className={`status status-${outcome.status.charAt(0)}`}>{outcome.status}</span>
            )}
            <span>
              {outcome.payload ? (
                <code>
                  {outcome.payload.list && outcome.payload.definition
                    ? `list of ${outcome.payload.definition}`
                    : outcome.payload.type}
                </code>
              ) : (
                (outcome.description ?? 'no body')
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="op-card-body">
      <p className="op-card-line">
        <OperationBadge operation={operation} />
        <code>{placeOf(operation)}</code>
      </p>
      <h3>{operation.title}</h3>
      <p className="op-card-doc">
        <code>{operation.name}</code> · {document?.name}
        {document?.version ? ` ${document.version}` : ''}
      </p>
      {from === to ? (
        <p className="op-card-parties">
          <span className="muted">Offered by</span> <Party id={from} />
          <span className="op-card-unused">nothing in the dataset uses it</span>
        </p>
      ) : (
        <p className="op-card-parties">
          <Party id={from} /> <span aria-hidden="true">→</span> <Party id={to} />
          {response && <span className="op-card-answer">the answer comes back</span>}
        </p>
      )}
      {response ? (
        <>
          {responsePart}
          {requestPart}
        </>
      ) : (
        <>
          {requestPart}
          {responsePart}
        </>
      )}
      {operation.uses.length > 1 && (
        <p className="op-card-more">
          Also used by{' '}
          {[...new Set(operation.uses.map((use) => use.user))]
            .filter((id) => id !== from)
            .map((id) => model.components.get(id)?.name ?? id)
            .join(', ') || 'the same caller elsewhere'}
        </p>
      )}
    </div>
  );
}

function GapCard({ gap }: { gap: Use }) {
  return (
    <div className="op-card-body">
      <p className="op-card-line">
        <span className="op-badge op-none">NO CONTRACT</span>
        <span className="muted">{gap.protocol}</span>
      </p>
      <h3>{gap.name}</h3>
      <p className="op-card-parties">
        <Party id={gap.from} /> <span aria-hidden="true">→</span> <Party id={gap.to} />
      </p>
      <p>
        No document in the dataset describes this interaction, so there is no request or response to
        show.
      </p>
    </div>
  );
}

function StepBanner({
  entry,
  index,
  count,
  hasCard,
  decision,
  onPick,
}: {
  entry: WalkEntry;
  index: number;
  count: number;
  hasCard: boolean;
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
    <div className="layer-banner" aria-live="polite">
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
      {!hasCard && facts.type === 'interaction' && (
        <p className="muted">This interaction names no operation.</p>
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

function Legend({ mode }: { mode: Mode }) {
  return (
    <details className="legend layer-legend">
      <summary>Legend</summary>
      <ul>
        {mode === 'map' ? (
          <>
            <li>
              <span className="op-chip legend-chip">
                <span className="op-badge op-post">POST</span>
                <span>startTopUp</span>
              </span>
              an operation the line uses
            </li>
            <li>
              <span className="op-chip is-deck legend-chip">
                <span className="op-badge op-post">POST</span>
                <span>5 operations</span>
              </span>
              several; the card has a tab for each
            </li>
            <li>
              <span className="op-chip is-gap legend-chip">
                <span>no contract</span>
              </span>
              no document describes it
            </li>
            <li>
              <span className="op-chip is-unused legend-chip">
                <span>1 not used</span>
              </span>
              offered, but nothing uses it
            </li>
          </>
        ) : (
          <>
            <li>
              <span className="legend-step has-contract">3</span> a step with an operation; its card
              opens beside the line
            </li>
            <li>
              <span className="legend-step">4</span> a step without one
            </li>
          </>
        )}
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
