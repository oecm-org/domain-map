import {
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { arc, layoutMap, type Arc, type MapLayout } from '../../components/map/layout.ts';
import '../../components/map/map.css';
import {
  CardView,
  LEVELS,
  levelOf,
  RegionView,
  type CardNode,
  type RegionNode,
} from '../../components/map/views.tsx';
import { ContractDetails, type ContractSelection } from '../../shared/ContractDetails.tsx';
import {
  catalog,
  componentName,
  contractDocument,
  operation as findOperation,
  operationsOfInteraction,
  roleText,
  unused,
  verbClass,
  type Operation,
  type Payload,
} from '../../shared/contracts.ts';
import { model } from '../../shared/data.ts';
import { FlowPicker, StepNav, stepKind } from '../../shared/FlowPanel.tsx';
import { flows, walk, type Walk, type WalkEntry } from '../../shared/flows.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './layer.css';

type Mode = 'map' | 'flow';

/** The interactions between two components that a contract covers, or should. */
interface Pair {
  id: string;
  source: string;
  target: string;
  operations: Operation[];
  /** Interactions between the two that no contract covers. */
  uncovered: string[];
  kind: 'call' | 'message' | 'file';
}

/** How a line is drawn: what it carries, or that no contract covers it. */
type LineKind = Pair['kind'] | 'uncovered' | 'data';

type PinNode = Node<
  { pair?: Pair; unusedOf?: string; open: boolean; lit: boolean; dim: boolean },
  'pin'
>;
type StepCardNode = Node<
  {
    entry: WalkEntry;
    number: number;
    count: number;
    side: 'right' | 'below';
    decision: Walk['decisions'][number] | undefined;
    onPick(option: number): void;
    onSelect(selection: ContractSelection): void;
  },
  'stepcard'
>;
/** The number of the current step, on its line. */
type StepDotNode = Node<{ number: number }, 'stepdot'>;
type LayerEdge = Edge<
  {
    arc: Arc;
    kind: LineKind;
    state: 'normal' | 'lit' | 'dim' | 'past' | 'current' | 'future';
    number?: number;
  },
  'layer'
>;

const nodeTypes = {
  region: RegionView,
  card: CardView,
  pin: PinView,
  stepcard: StepCardView,
  stepdot: StepDotView,
};
const edgeTypes = { layer: LayerEdgeView };

/** Pairs of components with their operations, in dataset order; database access left out. */
const pairs: Pair[] = (() => {
  const result = new Map<string, Pair>();
  for (const interaction of model.interactions.values()) {
    if (catalog.dataAccess.includes(interaction.id)) continue;
    const id = `${interaction.sourceId}->${interaction.targetId}`;
    const pair = result.get(id) ?? {
      id,
      source: interaction.sourceId,
      target: interaction.targetId,
      operations: [],
      uncovered: [],
      kind: 'call',
    };
    result.set(id, pair);
    const used = operationsOfInteraction(interaction.id);
    if (used.length === 0) pair.uncovered.push(interaction.id);
    for (const item of used) {
      if (!pair.operations.includes(item)) pair.operations.push(item);
      if (item.kind === 'send' || item.kind === 'receive') pair.kind = 'message';
      if (item.kind === 'file') pair.kind = 'file';
    }
  }
  return [...result.values()];
})();

/** Components that serve operations nobody uses. */
const unusedProviders = [...new Set(unused.flatMap((item) => item.providers))];

function App() {
  const [laid, setLaid] = useState<MapLayout>();
  const [mode, setMode] = useState<Mode>(() => (location.hash.includes('flow') ? 'flow' : 'map'));
  const [selection, setSelection] = useState<ContractSelection>();
  const [open, setOpen] = useState<string | undefined>(
    () => new URLSearchParams(location.hash.replace(/^#/, '')).get('pin') ?? undefined,
  );
  const [flowId, setFlowId] = useState(() => {
    const wanted = new URLSearchParams(location.hash.replace(/^#/, '')).get('flow');
    return wanted && model.flows.has(wanted) ? wanted : (flows[0]?.id ?? '');
  });
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(
    () => Number(new URLSearchParams(location.hash.replace(/^#/, '')).get('step') ?? 1) - 1,
  );
  useEffect(() => {
    void layoutMap().then(setLaid);
  }, []);
  useEffect(() => {
    const onHash = () => {
      const params = new URLSearchParams(location.hash.replace(/^#/, ''));
      const flow = params.get('flow');
      if (flow && model.flows.has(flow)) {
        setMode('flow');
        setFlowId(flow);
        setPicks({});
        setIndex(Number(params.get('step') ?? 1) - 1);
      }
      const pin = params.get('pin');
      if (pin) {
        setMode('map');
        setOpen(pin);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const flow = model.flows.get(flowId);
  const current = useMemo(() => (flow ? walk(flow, picks) : undefined), [flow, picks]);
  const count = current?.entries.length ?? 0;
  const step = Math.max(0, Math.min(index, count - 1));
  const entry = current?.entries[step];

  // In a flow, the details follow the step until the reader picks something else.
  useEffect(() => {
    if (mode !== 'flow' || !entry) return;
    // A decision or an end has nothing of its own to show; the previous step's stays.
    const next = selectionOfEntry(entry);
    if (next) setSelection(next);
  }, [mode, entry]);

  useEffect(() => {
    if (mode !== 'flow') return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('select, input')) return;
      // The index from an address may lie past the end; steps count from the one shown.
      const shown = (value: number) => Math.max(0, Math.min(value, count - 1));
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(count - 1, shown(value) + 1));
      else if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, shown(value) - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, count]);

  const decision = entry
    ? current?.decisions.find((item) => item.stepId === entry.step.id)
    : undefined;

  return (
    <ReactFlowProvider>
      <div className="app">
        <header className="topbar">
          <h1>{model.dataset.dataset.name}</h1>
          <span className="layer-crumb">Contract layer</span>
          <nav className="segmented" aria-label="View">
            <button type="button" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
              On the map
            </button>
            <button
              type="button"
              aria-pressed={mode === 'flow'}
              onClick={() => {
                setMode('flow');
                setOpen(undefined);
              }}
            >
              Along a flow
            </button>
          </nav>
          {mode === 'flow' ? (
            <>
              <FlowPicker
                flowId={flowId}
                onChange={(id) => {
                  setFlowId(id);
                  setPicks({});
                  setIndex(0);
                }}
              />
              <StepNav index={step} count={count} onMove={setIndex} />
            </>
          ) : (
            <>
              <LevelButtons />
              <span className="hint">
                Click an operation tag on a line to open its contract cards.
              </span>
            </>
          )}
        </header>
        <div className="workspace">
          <div className="stage">
            {laid && (
              <LayerMap
                laid={laid}
                mode={mode}
                selection={selection}
                open={open}
                onOpen={setOpen}
                onSelect={setSelection}
                walk={current}
                step={step}
                decision={decision}
                onPick={(option) => decision && setPicks({ ...picks, [decision.stepId]: option })}
              />
            )}
            <Legend mode={mode} />
          </div>
          <ContractDetails selection={selection} onSelect={setSelection} />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

function selectionOfEntry(entry: WalkEntry): ContractSelection | undefined {
  if (entry.step.type === 'interaction') {
    const id = entry.step.interactionId;
    const item = operationsOfInteraction(id)[0];
    if (item) return { type: 'operation', key: item.key };
    if (catalog.uncovered.some((call) => call.interactionId === id)) return { type: 'call', id };
  }
  const id = entry.facts.actor ?? entry.facts.from;
  return id ? { type: 'component', id } : undefined;
}

function LevelButtons() {
  const flow = useReactFlow();
  const level = useStore((state) => levelOf(state.transform[2]));
  return (
    <nav className="segmented" aria-label="Level of detail">
      {LEVELS.map((item, position) => (
        <button
          key={item.name}
          type="button"
          aria-pressed={level === position}
          onClick={() => void flow.zoomTo(item.zoom, { duration: 450 })}
        >
          {item.name}
        </button>
      ))}
    </nav>
  );
}

function center(laid: MapLayout, ids: readonly string[]) {
  const boxes = ids.flatMap((id) => laid.cards.get(id) ?? []);
  if (boxes.length === 0) return undefined;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: right - left,
    height: bottom - top,
  };
}

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function LayerMap({
  laid,
  mode,
  selection,
  open,
  onOpen,
  onSelect,
  walk: route,
  step,
  decision,
  onPick,
}: {
  laid: MapLayout;
  mode: Mode;
  selection: ContractSelection | undefined;
  open: string | undefined;
  onOpen(id: string | undefined): void;
  onSelect(selection: ContractSelection): void;
  walk: Walk | undefined;
  step: number;
  decision: Walk['decisions'][number] | undefined;
  onPick(option: number): void;
}) {
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const level = useStore((state) => levelOf(state.transform[2]));
  const entry = route?.entries[step];

  // What the selection touches, on the map.
  const lit = useMemo(() => {
    if (mode !== 'map' || !selection) return undefined;
    const ids = new Set<string>();
    const pairIds = new Set<string>();
    for (const pair of pairs) {
      const touches =
        selection.type === 'component'
          ? pair.source === selection.id || pair.target === selection.id
          : selection.type === 'operation'
            ? pair.operations.some((item) => item.key === selection.key)
            : selection.type === 'document'
              ? pair.operations.some((item) => item.documentId === selection.id)
              : pair.uncovered.includes(selection.id);
      if (!touches) continue;
      pairIds.add(pair.id);
      ids.add(pair.source);
      ids.add(pair.target);
    }
    if (selection.type === 'component') ids.add(selection.id);
    if (selection.type === 'operation')
      for (const id of findOperation(selection.key)?.providers ?? []) ids.add(id);
    return { ids, pairIds };
  }, [mode, selection]);

  const involved = useMemo(() => {
    const ids = new Set<string>();
    for (const item of route?.entries ?? [])
      for (const id of [item.facts.from, item.facts.to, item.facts.actor]) if (id) ids.add(id);
    return ids;
  }, [route]);

  // Every tag gets its place once per layout, clear of the cards and of the other tags.
  const pinPoints = useMemo(() => {
    const placed: { x: number; y: number }[] = [];
    const points = new Map<string, { x: number; y: number }>();
    for (const pair of pairs) {
      const a = laid.cards.get(pair.source);
      const b = laid.cards.get(pair.target);
      if (!a || !b) continue;
      const point = pinPoint(laid, arc(a, b), placed);
      placed.push(point);
      points.set(pair.id, point);
    }
    return points;
  }, [laid]);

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
    const here = new Set([entry?.facts.from, entry?.facts.to].filter((id): id is string => !!id));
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
          lit:
            mode === 'flow' ? here.has(id) : selection?.type === 'component' && selection.id === id,
          dimmed: mode === 'flow' ? !involved.has(id) : lit !== undefined && !lit.ids.has(id),
          active: mode === 'flow' && !entry?.facts.from && entry?.facts.actor === id,
        },
        className: 'card-node',
        zIndex: 2,
        selectable: false,
      } satisfies CardNode);
    }
    if (mode === 'map') {
      for (const pair of pairs) {
        const position = pinPoints.get(pair.id);
        if (!position) continue;
        result.push({
          id: `pin:${pair.id}`,
          type: 'pin',
          position,
          width: 1,
          height: 1,
          data: {
            pair,
            open: open === pair.id,
            lit: lit?.pairIds.has(pair.id) ?? false,
            // An open stack stays readable whatever else is selected.
            dim: open !== pair.id && lit !== undefined && !lit.pairIds.has(pair.id),
          },
          zIndex: open === pair.id ? 20 : 10,
          selectable: false,
        } satisfies PinNode);
      }
      for (const id of unusedProviders) {
        const card = laid.cards.get(id);
        if (!card) continue;
        result.push({
          id: `pin:unused:${id}`,
          type: 'pin',
          position: { x: card.x + card.width - 18, y: card.y + 4 },
          width: 1,
          height: 1,
          data: {
            unusedOf: id,
            open: open === `unused:${id}`,
            lit: false,
            dim: open !== `unused:${id}` && lit !== undefined && !lit.ids.has(id),
          },
          zIndex: open === `unused:${id}` ? 20 : 11,
          selectable: false,
        } satisfies PinNode);
      }
    }
    if (mode === 'flow' && entry && route) {
      const anchor = anchorAt(laid, route, step);
      if (anchor?.own) {
        result.push({
          id: 'stepdot',
          type: 'stepdot',
          position: anchor.dot,
          width: 1,
          height: 1,
          data: { number: step + 1 },
          zIndex: 31,
          selectable: false,
        } satisfies StepDotNode);
      }
      if (anchor) {
        result.push({
          id: `stepcard:${entry.key}`,
          type: 'stepcard',
          position: anchor.card,
          width: 1,
          height: 1,
          data: {
            entry,
            number: step + 1,
            count: route.entries.length,
            side: anchor.side,
            decision,
            onPick,
            onSelect,
          },
          zIndex: 30,
          selectable: false,
        } satisfies StepCardNode);
      }
    }
    return result;
  }, [
    laid,
    mode,
    selection,
    lit,
    open,
    entry,
    involved,
    route,
    step,
    decision,
    onPick,
    onSelect,
    pinPoints,
  ]);

  const edges = useMemo(() => {
    const result: LayerEdge[] = [];
    if (mode === 'map') {
      for (const pair of pairs) {
        const a = laid.cards.get(pair.source);
        const b = laid.cards.get(pair.target);
        if (!a || !b) continue;
        result.push({
          id: `pair:${pair.id}`,
          source: `card:${pair.source}`,
          target: `card:${pair.target}`,
          type: 'layer',
          zIndex: 1,
          selectable: false,
          focusable: false,
          data: {
            arc: arc(a, b),
            kind: pair.operations.length === 0 ? 'uncovered' : pair.kind,
            state: lit === undefined ? 'normal' : lit.pairIds.has(pair.id) ? 'lit' : 'dim',
          },
        });
      }
      return result;
    }
    const seen = new Map<string, number>();
    route?.entries.forEach((item, position) => {
      const { from, to } = item.facts;
      const a = from ? laid.cards.get(from) : undefined;
      const b = to ? laid.cards.get(to) : undefined;
      if (!a || !b || !from || !to) return;
      const pairKey = `${from}->${to}`;
      const repeat = seen.get(pairKey) ?? 0;
      seen.set(pairKey, repeat + 1);
      const interactionId = item.step.type === 'interaction' ? item.step.interactionId : '';
      const used = operationsOfInteraction(interactionId);
      const kind: LineKind = catalog.dataAccess.includes(interactionId)
        ? 'data'
        : used.length === 0
          ? 'uncovered'
          : used.some((operation) => operation.kind === 'send' || operation.kind === 'receive')
            ? 'message'
            : 'call';
      result.push({
        id: `step:${position}`,
        source: `card:${from}`,
        target: `card:${to}`,
        type: 'layer',
        zIndex: position === step ? 3 : 1,
        selectable: false,
        focusable: false,
        data: {
          arc: arc(a, b, 0.2 + repeat * 0.12),
          kind,
          state: position < step ? 'past' : position === step ? 'current' : 'future',
          number: position + 1,
        },
      });
    });
    return result;
  }, [laid, mode, lit, route, step]);

  // The map starts on the busiest part, readable; a flow starts on everything it touches.
  const started = useRef<Mode>(undefined);
  useEffect(() => {
    if (started.current === mode) return;
    started.current = mode;
    const pane = wrapper.current?.getBoundingClientRect();
    if (!pane) return;
    const ids =
      mode === 'map'
        ? ['api-gateway', 'transfer-service', 'wallet-service', 'payment-provider']
        : [...involved];
    const box = center(laid, ids);
    if (!box) return;
    const zoom = Math.max(
      0.62,
      Math.min(0.85, (pane.width - 80) / box.width, (pane.height - 80) / box.height),
    );
    void flow.setCenter(box.x, box.y, { zoom, duration: 0 });
  }, [flow, laid, mode, involved]);

  // In a flow, the view follows the step and its card.
  useEffect(() => {
    if (mode !== 'flow' || !entry || !route) return;
    const anchor = anchorAt(laid, route, step);
    const pane = wrapper.current?.getBoundingClientRect();
    if (!anchor || !pane) return;
    const zoom = Math.max(0.62, flow.getZoom());
    // The card hangs right of or below its point; keep it and the step's line in sight.
    const cardX = anchor.card.x + (anchor.side === 'right' ? 170 / zoom : 0);
    const cardY = anchor.card.y + (anchor.side === 'below' ? 140 / zoom : 0);
    void flow.setCenter((cardX + anchor.dot.x) / 2, (cardY + anchor.dot.y) / 2, {
      zoom,
      duration: REDUCED ? 0 : 600,
    });
  }, [flow, laid, mode, entry, route, step]);

  // An opened tag brings its cards into view; they hang below it.
  useEffect(() => {
    if (mode !== 'map' || !open) return;
    const pair = pairs.find((item) => item.id === open);
    const a = pair ? laid.cards.get(pair.source) : undefined;
    const b = pair ? laid.cards.get(pair.target) : undefined;
    const unusedCard = open.startsWith('unused:')
      ? laid.cards.get(open.slice('unused:'.length))
      : undefined;
    const point =
      a && b && pair
        ? pinPoints.get(pair.id)
        : unusedCard
          ? { x: unusedCard.x + unusedCard.width, y: unusedCard.y }
          : undefined;
    const pane = wrapper.current?.getBoundingClientRect();
    if (!point || !pane) return;
    const zoom = flow.getZoom();
    void flow.setCenter(point.x, point.y + (pane.height / 2 - 60) / zoom, {
      zoom,
      duration: REDUCED ? 0 : 500,
    });
  }, [flow, laid, mode, open, pinPoints]);

  return (
    <div ref={wrapper} className={`map layer layer-${mode} level-${level}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        minZoom={0.15}
        maxZoom={2.2}
        onMove={(_, viewport) =>
          wrapper.current?.style.setProperty('--inv', String(1 / viewport.zoom))
        }
        onInit={(instance) =>
          wrapper.current?.style.setProperty('--inv', String(1 / instance.getZoom()))
        }
        onNodeClick={(event, node) => {
          if (node.type === 'card') {
            onSelect({ type: 'component', id: (node as CardNode).data.componentId });
          } else if (node.type === 'pin') {
            const clicked = event.target as HTMLElement;
            const target = clicked.closest<HTMLElement>('[data-operation], [data-call]');
            const data = (node as PinNode).data;
            const pinId = data.pair?.id ?? `unused:${data.unusedOf ?? ''}`;
            if (target?.dataset['operation']) {
              onSelect({ type: 'operation', key: target.dataset['operation'] });
            } else if (target?.dataset['call']) {
              onSelect({ type: 'call', id: target.dataset['call'] });
            } else if (clicked.closest('[data-close]')) {
              onOpen(undefined);
            } else if (clicked.closest('.pin-stack')) {
              // A click inside an open stack, off its cards, changes nothing.
            } else {
              onOpen(open === pinId ? undefined : pinId);
              const first =
                data.pair?.operations[0] ??
                unused.find((item) => item.providers.includes(data.unusedOf ?? ''));
              if (first) onSelect({ type: 'operation', key: first.key });
              else if (data.pair?.uncovered[0])
                onSelect({ type: 'call', id: data.pair.uncovered[0] });
            }
          }
        }}
        onPaneClick={() => onOpen(undefined)}
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}

/**
 * Where a line's tag sits: the middle of the line, or the nearest point along it that is
 * clear of the component cards, which the lines of the map sometimes cross.
 */
function pinPoint(
  laid: MapLayout,
  curve: Arc,
  placed: readonly { x: number; y: number }[] = [],
): { x: number; y: number } {
  const numbers = curve.path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const [x0 = 0, y0 = 0, cx = 0, cy = 0, x1 = 0, y1 = 0] = numbers;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1,
    y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1,
  });
  const clear = (point: { x: number; y: number }) =>
    [...laid.cards.values()].every(
      (card) =>
        point.x < card.x - 16 ||
        point.x > card.x + card.width + 16 ||
        point.y < card.y - 16 ||
        point.y > card.y + card.height + 16,
    );
  const apart = (point: { x: number; y: number }) =>
    placed.every((other) => Math.hypot(other.x - point.x, other.y - point.y) >= 40);
  const steps = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];
  return (
    steps.map(at).find((point) => clear(point) && apart(point)) ??
    steps.map(at).find(clear) ??
    curve.middle
  );
}

interface Anchor {
  /** The step's own place: the middle of its line, or the side of its component. */
  dot: { x: number; y: number };
  /** Where its card hangs, beside the components of the step rather than over them. */
  card: { x: number; y: number };
  side: 'right' | 'below';
  /** False when the step has no place of its own and borrows a neighbour's. */
  own: boolean;
}

/** Where a step of the walk shows; a decision or an end uses the nearest step that has one. */
function anchorAt(laid: MapLayout, route: Walk, step: number): Anchor | undefined {
  const own = anchorOf(laid, route, step);
  if (own) return own;
  for (const position of [
    ...Array.from({ length: step }, (_, index) => step - 1 - index),
    ...Array.from({ length: route.entries.length - step - 1 }, (_, index) => step + 1 + index),
  ]) {
    const near = anchorOf(laid, route, position);
    if (near) return { ...near, own: false };
  }
  return undefined;
}

function anchorOf(laid: MapLayout, route: Walk, step: number): Anchor | undefined {
  const entry = route.entries[step];
  if (!entry) return undefined;
  const { from, to, actor } = entry.facts;
  const a = from ? laid.cards.get(from) : undefined;
  const b = to ? laid.cards.get(to) : undefined;
  if (a && b) {
    // The same bend as the step's line, which bends further for each repeat of a pair.
    const repeat = route.entries
      .slice(0, step)
      .filter((item) => item.facts.from === from && item.facts.to === to).length;
    const curve = arc(a, b, 0.2 + repeat * 0.12);
    const vertical = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
    return vertical
      ? {
          dot: curve.middle,
          card: { x: Math.max(a.x + a.width, b.x + b.width) + 24, y: curve.middle.y },
          side: 'right',
          own: true,
        }
      : {
          dot: curve.middle,
          card: { x: curve.middle.x, y: Math.max(a.y + a.height, b.y + b.height) + 24 },
          side: 'below',
          own: true,
        };
  }
  const card = actor ? laid.cards.get(actor) : undefined;
  if (card) {
    const side = { x: card.x + card.width + 8, y: card.y + card.height / 2 };
    return { dot: side, card: { x: side.x + 24, y: side.y }, side: 'right', own: true };
  }
  return undefined;
}

function LayerEdgeView({ data }: EdgeProps<LayerEdge>) {
  if (!data) return null;
  const { arc: curve } = data;
  return (
    <g className={`layer-arc layer-${data.kind} is-${data.state}`}>
      <path d={curve.path} className="layer-line" />
      <path
        d="M0,0 L-11,-5.5 L-11,5.5 Z"
        className="layer-head"
        style={{
          transform: `translate(${curve.end.x}px, ${curve.end.y}px) rotate(${curve.angle}deg) scale(var(--inv, 1))`,
        }}
      />
      {data.number !== undefined && data.state !== 'current' && (
        <g
          className="layer-number"
          style={{
            transform: `translate(${curve.middle.x}px, ${curve.middle.y}px) scale(var(--inv, 1))`,
          }}
        >
          <circle r={11} />
          <text y={4}>{data.number}</text>
        </g>
      )}
    </g>
  );
}

function PinView({ data }: NodeProps<PinNode>) {
  const { pair, unusedOf } = data;
  const list = pair
    ? pair.operations
    : unused.filter((item) => item.providers.includes(unusedOf ?? ''));
  const uncovered = pair?.uncovered ?? [];
  const state = `${data.open ? ' is-open' : ''}${data.lit ? ' is-lit' : ''}${data.dim ? ' is-dim' : ''}`;
  if (data.open) {
    return (
      <div className={`pin-anchor${state}`}>
        <div className="pin-stack nowheel" role="dialog" aria-label="Contracts on this line">
          <p className="pin-stack-head">
            <span>
              {pair ? (
                <>
                  {componentName(pair.source)} → {componentName(pair.target)}
                </>
              ) : (
                <>Offered by {componentName(unusedOf ?? '')}, used by nobody</>
              )}
            </span>
            <button type="button" className="pin-close" data-close aria-label="Close">
              ×
            </button>
          </p>
          {list.map((item) => (
            <OperationCard key={item.key} operation={item} />
          ))}
          {uncovered.map((id) => (
            <button key={id} type="button" className="op-card op-card-uncovered" data-call={id}>
              <span className="op-card-top">
                <span className="no-contract">no contract</span>
                <strong>{model.interactions.get(id)?.name ?? id}</strong>
              </span>
              <span className="op-card-note">
                {catalog.uncovered.find((call) => call.interactionId === id)?.reason}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  const tone = unusedOf ? ' pin-unused' : list.length === 0 ? ' pin-uncovered' : '';
  return (
    <div className={`pin-anchor${state}`}>
      {/* Zoomed out a little, a dot with a count; zoomed in, the names. */}
      <button type="button" className={`pin-dot${tone}`} title="Open the contract cards">
        {unusedOf ? list.length : list.length === 0 ? '!' : list.length}
        {list.length > 0 && uncovered.length > 0 && <span className="pin-dot-extra" />}
      </button>
      <button type="button" className={`pin${tone}`} title="Open the contract cards">
        {unusedOf ? (
          <>
            <span className="pin-count">{list.length}</span> unused
          </>
        ) : list.length === 0 ? (
          <>no contract</>
        ) : list.length === 1 && list[0] ? (
          <>
            <span className={verbClass(list[0])}>{list[0].verb}</span>
            <span className="pin-name">{list[0].name}</span>
          </>
        ) : (
          <>
            <span className="pin-count">{list.length}</span>
            <span className="pin-name">operations</span>
          </>
        )}
        {list.length > 0 && uncovered.length > 0 && (
          <span className="pin-also">+{uncovered.length} no contract</span>
        )}
      </button>
    </div>
  );
}

/** One operation as a card: what it is, what goes in, what comes back, who uses it. */
function OperationCard({
  operation: item,
  leg,
}: {
  operation: Operation;
  leg?: 'request' | 'response';
}) {
  const document = contractDocument(item.documentId);
  const sent = item.payloads.filter((payload) => payload.role !== 'response');
  const answers = item.payloads.filter((payload) => payload.role === 'response');
  const users = [...new Set(item.uses.map((use) => `${componentName(use.user)} ${roleText(use)}`))];
  return (
    <button
      type="button"
      className={`op-card${item.uses.length === 0 ? ' is-unused' : ''}`}
      data-operation={item.key}
    >
      <span className="op-card-top">
        <span className={verbClass(item)}>{item.verb}</span>
        <code className="op-card-address">{item.address}</code>
      </span>
      <span className="op-card-name">
        <code>{item.name}</code> · {document?.name}
      </span>
      {item.summary && <span className="op-card-summary">{item.summary}</span>}
      {leg !== 'response' &&
        sent.map((payload, index) => <PayloadLine key={`s${index}`} payload={payload} />)}
      {leg !== 'request' &&
        answers.map((payload, index) => (
          <PayloadLine key={`a${index}`} payload={payload} compact={leg === undefined} />
        ))}
      <span className="op-card-users">
        {item.uses.length === 0 ? 'Nobody uses it' : users.join(' · ')}
      </span>
    </button>
  );
}

function PayloadLine({ payload, compact = false }: { payload: Payload; compact?: boolean }) {
  return (
    <span className="op-card-payload">
      <span className="op-card-label">
        {payload.status ? (
          <span className={`status status-${payload.status.charAt(0)}`}>{payload.status}</span>
        ) : (
          payload.label
        )}
        {payload.type && <code>{payload.type}</code>}
      </span>
      {!compact && payload.fields.length > 0 && (
        <span className="op-card-fields">
          {payload.fields.slice(0, 7).map((field) => (
            <code key={field.name} className={field.required ? 'is-required' : undefined}>
              {field.name}
              {field.required ? '*' : ''}
            </code>
          ))}
          {payload.fields.length > 7 && <span>+{payload.fields.length - 7}</span>}
        </span>
      )}
    </span>
  );
}

function StepDotView({ data }: NodeProps<StepDotNode>) {
  return (
    <div className="step-anchor">
      <span className="step-dot" aria-hidden="true">
        {data.number}
      </span>
    </div>
  );
}

function StepCardView({ data }: NodeProps<StepCardNode>) {
  const { entry, number, count, side, decision, onPick, onSelect } = data;
  const { facts } = entry;
  const interactionId = entry.step.type === 'interaction' ? entry.step.interactionId : undefined;
  const used = interactionId ? operationsOfInteraction(interactionId) : [];
  const uncovered = interactionId
    ? catalog.uncovered.find((call) => call.interactionId === interactionId)
    : undefined;
  return (
    <div className={`step-anchor step-${side}`}>
      <div className="step-card nowheel" aria-live="polite">
        <p className="step-card-head">
          <span className="step-card-count">
            Step {number} of {count}
          </span>
          <span
            className={`step-badge step-${facts.type}${facts.outcome ? ` outcome-${facts.outcome}` : ''}`}
          >
            {stepKind(facts)}
          </span>
        </p>
        <p className="step-card-title">{facts.title}</p>
        {(facts.from || facts.actor) && (
          <p className="step-card-parties">
            {componentName(facts.from ?? facts.actor ?? '')}
            {facts.to && <> → {componentName(facts.to)}</>}
            {facts.protocol && <span className="muted"> · {facts.protocol}</span>}
          </p>
        )}
        {used.map((item) => (
          <div
            key={item.key}
            className="step-contract"
            onClick={() => onSelect({ type: 'operation', key: item.key })}
          >
            <OperationCard operation={item} leg={facts.response ? 'response' : 'request'} />
          </div>
        ))}
        {uncovered && (
          <button
            type="button"
            className="op-card op-card-uncovered"
            onClick={() => onSelect({ type: 'call', id: uncovered.interactionId })}
          >
            <span className="op-card-top">
              <span className="no-contract">no contract</span>
            </span>
            <span className="op-card-note">{uncovered.reason}</span>
          </button>
        )}
        {interactionId && catalog.dataAccess.includes(interactionId) && (
          <p className="step-card-note">
            Data access, not a contract: the data structures describe what{' '}
            {componentName(facts.to ?? '')} holds.
          </p>
        )}
        {!interactionId && facts.description && facts.description !== `${facts.title}.` && (
          <p className="step-card-note">{facts.description}</p>
        )}
        {decision && (
          <div className="step-card-choice" role="group" aria-label="Which way">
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
    </div>
  );
}

function Legend({ mode }: { mode: Mode }) {
  return (
    <details className="legend layer-legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <span className="pin legend-pin">
            <span className="verb verb-post">POST</span>
            <span className="pin-name">name</span>
          </span>
          {mode === 'map' ? 'The operation a line uses' : 'The step’s operation'}
        </li>
        <li>
          <span className="pin pin-uncovered legend-pin">no contract</span>A call no contract covers
        </li>
        <li>
          <span className="pin pin-unused legend-pin">
            <span className="pin-count">1</span> unused
          </span>
          Operations nobody uses
        </li>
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
