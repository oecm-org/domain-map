import { flowPhases, type StepKey } from '@domain-map/core';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useModel } from '../../app/dataset.tsx';
import { navigate } from '../../app/router.ts';
import { useHref } from '../../components/links.tsx';
import { recall, remember } from '../../diagram/memory.ts';
import { roundedPath } from '../../diagram/paths.ts';
import type { FlowRendererProps } from '../renderer.ts';
import { shownStep } from '../shown.ts';
import { StepDetails, stepKind } from '../StepDetails.tsx';
import {
  boxOf,
  HEADER_WIDTH,
  layoutSwimlane,
  TASK,
  wrap,
  type FlowEdge,
  type FlowNode,
  type LaneMode,
  type SwimlaneLayout,
} from './layout.ts';
import './swimlane.css';

const SIZES = { min: 0.4, max: 1.6, step: 0.1, initial: 0.85 };
/** Set when the keyboard opened a subflow, so that the focus goes into its chart. */
const REFOCUS = 'swimlane:refocus';

/**
 * A flow as a swimlane flowchart. The selected step comes from the address; the details of it
 * stand next to the drawing.
 */
export default function Swimlane({
  flow,
  selected: key,
  walkthrough,
  stepHref,
  onSelectStep,
  state,
  onStateChange,
}: FlowRendererProps) {
  const { model } = useModel();
  const href = useHref();
  const mode: LaneMode = state['lanes'] === 'domain' ? 'domain' : 'component';
  const layout = useMemo(() => layoutSwimlane(model, flow, mode), [model, flow, mode]);
  const selectedId = shownStep(model, flow, key);
  // With phases, the steps of other phases than the selected step's fade.
  const phases = flowPhases(flow);
  const phase = key === undefined ? undefined : phases?.phaseOf(key);
  const faded = (stepId: string) => phase !== undefined && phases?.phaseOf(stepId) !== phase;
  const selectedNode =
    selectedId === undefined ? undefined : layout.nodes.find((item) => item.stepId === selectedId);
  const numbers = useMemo(
    () => new Map(walkthrough.keys.map((item, index) => [item, index + 1])),
    [walkthrough.keys],
  );
  const [scale, setScale] = useState(SIZES.initial);
  const scroller = useRef<HTMLDivElement>(null);
  /** Set when the keyboard moved the selection, so that the focus follows it. */
  const focusFollows = useRef(false);
  const moved = useRef(false);

  // The selected step comes to the middle of the view: at once on arrival, smoothly after.
  // The selected step comes into view when it is out of it, to the middle of the space right of
  // the lane names: at once on arrival, smoothly after. A step in view stays where it is, so that
  // a second click lands where the first did.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !selectedNode) return;
    const smooth = moved.current && !reducedMotion();
    moved.current = true;
    const header = HEADER_WIDTH * scale;
    const box = boxOf(selectedNode);
    const left = box.x * scale - element.scrollLeft;
    const right = (box.x + box.width) * scale - element.scrollLeft;
    const top = box.y * scale - element.scrollTop;
    const bottom = (box.y + box.height) * scale - element.scrollTop;
    const visible =
      left >= header && right <= element.clientWidth && top >= 0 && bottom <= element.clientHeight;
    if (visible) return;
    element.scrollTo({
      left: Math.max(0, selectedNode.x * scale - (element.clientWidth + header) / 2),
      top: Math.max(0, selectedNode.y * scale - element.clientHeight / 2),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, [selectedNode, scale]);

  useEffect(() => {
    if (!focusFollows.current || !selectedNode) return;
    focusFollows.current = false;
    scroller.current
      ?.querySelector<SVGElement>(`[data-step-key="${CSS.escape(selectedNode.id)}"]`)
      ?.focus({ preventScroll: true });
  }, [selectedNode]);

  // One step at a time takes the keyboard focus: the selected one, or the first.
  const focusable = selectedNode?.id ?? layout.nodes.find((item) => item.stepId)?.id;

  // A subflow opens in the same view, with the same lanes.
  const flowHref = (flowId: string) =>
    href(['flow', flowId], mode === 'domain' ? { 'swimlane.lanes': 'domain' } : {});
  const openFlow = (flowId: string) => {
    remember(model, REFOCUS, true);
    navigate(flowHref(flowId));
  };
  // After the keyboard opened a subflow, the focus goes to its first step.
  useEffect(() => {
    if (!recall<boolean>(model, REFOCUS)) return;
    remember(model, REFOCUS, false);
    scroller.current?.querySelector<SVGElement>('[data-step-key]')?.focus({ preventScroll: true });
  }, [model, flow]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { keys, position } = walkthrough;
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
    if (next === undefined) return;
    if (next === selectedId) return;
    focusFollows.current = true;
    onSelectStep(next);
  };

  const setMode = (next: LaneMode) => onStateChange(next === 'domain' ? { lanes: 'domain' } : {});
  const resize = (by: number) =>
    setScale(
      (value) => Math.round(Math.min(SIZES.max, Math.max(SIZES.min, value + by)) * 100) / 100,
    );

  return (
    <div className="swim-renderer">
      <div className="swim-toolbar">
        <div className="segmented" role="group" aria-label="Lanes">
          <button
            type="button"
            aria-pressed={mode === 'component'}
            onClick={() => setMode('component')}
          >
            Lane per component
          </button>
          <button type="button" aria-pressed={mode === 'domain'} onClick={() => setMode('domain')}>
            Lane per domain
          </button>
        </div>
        <div className="swim-size" role="group" aria-label="Size">
          <button
            type="button"
            aria-label="Smaller"
            disabled={scale <= SIZES.min}
            onClick={() => resize(-SIZES.step)}
          >
            −
          </button>
          <output aria-live="polite">{Math.round(scale * 100)}%</output>
          <button
            type="button"
            aria-label="Larger"
            disabled={scale >= SIZES.max}
            onClick={() => resize(SIZES.step)}
          >
            +
          </button>
        </div>
      </div>
      <div className="swim-layout">
        <div className="swim-stage" onKeyDown={onKeyDown}>
          <div ref={scroller} className="swim-scroller">
            <Diagram
              layout={layout}
              flowName={flow.name}
              scale={scale}
              selectedId={selectedNode?.id}
              focusable={focusable}
              numbers={numbers}
              faded={faded}
              subflowName={(id) => model.flows.get(id)?.name ?? id}
              onSelect={(stepId) => onSelectStep(stepId)}
              onOpenFlow={openFlow}
            />
          </div>
        </div>
        <StepDetails
          flow={flow}
          facts={selectedNode?.facts}
          {...(selectedId !== undefined && numbers.has(selectedId)
            ? { number: numbers.get(selectedId) }
            : {})}
          from={stepHref(key).replace(/^#/, '')}
          subflowHref={flowHref}
        />
      </div>
    </div>
  );
}

function reducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function Diagram({
  layout,
  flowName,
  scale,
  selectedId,
  focusable,
  numbers,
  faded,
  subflowName,
  onSelect,
  onOpenFlow,
}: {
  layout: SwimlaneLayout;
  flowName: string;
  scale: number;
  selectedId: string | undefined;
  focusable: string | undefined;
  numbers: ReadonlyMap<string, number>;
  /** Whether a step lies outside the selected step's phase. */
  faded(stepId: string): boolean;
  subflowName(id: string): string;
  onSelect(stepId: string): void;
  onOpenFlow(flowId: string): void;
}) {
  const prefix = `swim${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const bodyWidth = layout.width - HEADER_WIDTH;
  const stepOf = new Map(layout.nodes.map((item) => [item.id, item.stepId]));
  const fadedNode = (id: string) => {
    const stepId = stepOf.get(id);
    return stepId !== undefined && faded(stepId);
  };
  return (
    <div
      className="swim-drawing"
      style={{ width: layout.width * scale, height: layout.height * scale }}
    >
      <svg
        className="swim-head"
        width={HEADER_WIDTH * scale}
        height={layout.height * scale}
        viewBox={`0 0 ${HEADER_WIDTH} ${layout.height}`}
        aria-hidden="true"
      >
        {layout.lanes.map((lane, index) => {
          const lines = wrap(lane.name, 18, 2);
          return (
            <g
              key={lane.id}
              className={`swim-lane-head swim-slot-${lane.slot}${index % 2 ? ' swim-is-odd' : ''}`}
            >
              <rect
                x={0}
                y={lane.y}
                width={HEADER_WIDTH}
                height={lane.height}
                className="swim-lane-box"
              />
              <rect x={0} y={lane.y} width={6} height={lane.height} className="swim-lane-stripe" />
              <text x={16} y={lane.y + lane.height / 2 - 2} className="swim-lane-name">
                {lines.map((line, lineIndex) => (
                  <tspan key={lineIndex} x={16} dy={lineIndex === 0 ? 0 : 16}>
                    {line}
                  </tspan>
                ))}
              </text>
              <text
                x={16}
                y={lane.y + lane.height / 2 + (lines.length > 1 ? 32 : 16)}
                className="swim-lane-detail"
              >
                {lane.detail}
              </text>
            </g>
          );
        })}
      </svg>
      <svg
        className="swim-body"
        width={bodyWidth * scale}
        height={layout.height * scale}
        viewBox={`${HEADER_WIDTH} 0 ${bodyWidth} ${layout.height}`}
        role="group"
        aria-label={`Steps of ${flowName}`}
      >
        <defs>
          {(['normal', 'failure'] as const).map((kind) => (
            <marker
              key={kind}
              id={`${prefix}-${kind}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 Z" className={`swim-arrowhead swim-arrowhead-${kind}`} />
            </marker>
          ))}
        </defs>
        {layout.lanes.map((lane, index) => (
          <rect
            key={lane.id}
            x={HEADER_WIDTH}
            y={lane.y}
            width={bodyWidth}
            height={lane.height}
            className={`swim-lane-band${index % 2 ? ' swim-is-odd' : ''}`}
          />
        ))}
        {layout.edges.map((edge, index) => (
          <EdgeView
            key={`${edge.from}>${edge.to}:${index}`}
            edge={edge}
            marker={`url(#${prefix}-${edge.failure ? 'failure' : 'normal'})`}
            lit={selectedId !== undefined && (edge.from === selectedId || edge.to === selectedId)}
            faded={fadedNode(edge.from) || fadedNode(edge.to)}
          />
        ))}
        {layout.nodes.map((item) => (
          <NodeView
            key={item.id}
            item={item}
            {...(item.stepId !== undefined && numbers.has(item.stepId)
              ? { number: numbers.get(item.stepId) }
              : {})}
            selected={item.id === selectedId}
            faded={fadedNode(item.id)}
            focusable={item.id === focusable}
            subflowName={subflowName}
            onSelect={onSelect}
            onOpenFlow={onOpenFlow}
          />
        ))}
        {/* Labels of arrows go over the steps, so that none is cut off; their tooltips and the
            step details say the same, so assistive technology skips them. */}
        <g aria-hidden="true">
          {layout.edges.map((edge, index) =>
            edge.text ? <EdgeLabel key={`${edge.from}>${edge.to}:${index}`} edge={edge} /> : null,
          )}
        </g>
      </svg>
    </div>
  );
}

function EdgeView({
  edge,
  marker,
  lit,
  faded,
}: {
  edge: FlowEdge;
  marker: string;
  lit: boolean;
  faded: boolean;
}) {
  return (
    <g
      className={`swim-edge${edge.failure ? ' swim-edge-failure' : ''}${lit ? ' swim-is-lit' : ''}${faded ? ' swim-out-of-phase' : ''}`}
    >
      {edge.label && <title>{edge.label}</title>}
      <path d={roundedPath(edge.points, 8)} className="swim-edge-line" markerEnd={marker} />
    </g>
  );
}

function EdgeLabel({ edge }: { edge: FlowEdge }) {
  if (!edge.text) return null;
  const { x, y, lines } = edge.text;
  return (
    <text
      x={x}
      y={y}
      className={`swim-edge-label${edge.failure ? ' swim-edge-label-failure' : ''}`}
    >
      {edge.label && <title>{edge.label}</title>}
      {lines.map((line, index) => (
        <tspan key={index} x={x} dy={index === 0 ? 0 : 14}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function NodeView({
  item,
  number,
  selected,
  faded,
  focusable,
  subflowName,
  onSelect,
  onOpenFlow,
}: {
  item: FlowNode;
  number?: number;
  selected: boolean;
  faded: boolean;
  focusable: boolean;
  subflowName(id: string): string;
  onSelect(stepId: string): void;
  onOpenFlow(flowId: string): void;
}) {
  const facts = item.facts;
  const stepId = item.stepId;
  const subflowId = item.kind === 'call' ? facts?.subflowId : undefined;
  const title =
    subflowId !== undefined ? subflowName(subflowId) : (facts?.title ?? captionOf(item.kind));
  const className = `swim-node swim-node-${item.kind}${selected ? ' swim-is-selected' : ''}${faded ? ' swim-out-of-phase' : ''}`;
  const transform = `translate(${item.x},${item.y})`;
  const badge = number !== undefined && <Badge number={number} kind={item.kind} />;
  const shape = shapeOf(item, title);

  if (stepId === undefined) {
    return (
      <g className={className} transform={transform} aria-hidden="true">
        {shape}
      </g>
    );
  }
  const what = facts ? stepKind(facts) : '';
  const opens = subflowId !== undefined ? '. Press Enter to open it' : '';
  return (
    <g
      className={className}
      transform={transform}
      data-step-key={stepId}
      role="button"
      tabIndex={focusable ? 0 : -1}
      aria-current={selected ? 'step' : undefined}
      aria-label={`${number === undefined ? '' : `Step ${number}: `}${title}${what ? `, ${what.toLowerCase()}` : ''}${opens}`}
      onClick={() => onSelect(stepId)}
      onDoubleClick={() => subflowId !== undefined && onOpenFlow(subflowId)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && subflowId !== undefined) {
          event.preventDefault();
          onOpenFlow(subflowId);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(stepId);
        }
      }}
    >
      {shape}
      {badge}
    </g>
  );
}

function captionOf(kind: FlowNode['kind']): string {
  switch (kind) {
    case 'start':
      return 'Start';
    case 'choice':
      return 'Decision';
    case 'split':
      return 'At the same time';
    case 'join':
      return 'Together again';
    case 'timer':
      return 'Waits';
    default:
      return '';
  }
}

/** The BPMN shape of a node, its label marked for the test API. */
function shapeOf(item: FlowNode, title: string) {
  const facts = item.facts;
  switch (item.kind) {
    case 'start':
      return (
        <>
          <circle r={16} className="swim-event-start" />
          <text y={34} className="swim-caption">
            Start
          </text>
        </>
      );
    case 'task':
    case 'call': {
      const lines = wrap(title, 19, 2);
      const sub =
        item.kind === 'call'
          ? 'runs another flow'
          : facts?.type === 'interaction'
            ? stepKind(facts).toLowerCase()
            : 'inside the component';
      return (
        <>
          <title>{facts?.description ?? title}</title>
          <rect
            x={-TASK.width / 2}
            y={-TASK.height / 2}
            width={TASK.width}
            height={TASK.height}
            rx={10}
            className="swim-task"
            data-step-target
          />
          <text y={lines.length > 1 ? -10 : -3} className="swim-task-title" data-step-label>
            {lines.map((line, index) => (
              <tspan key={index} x={0} dy={index === 0 ? 0 : 15}>
                {line}
              </tspan>
            ))}
          </text>
          <text y={lines.length > 1 ? 22 : 16} className="swim-task-sub">
            {sub}
            {facts?.protocol ? ` · ${facts.protocol}` : ''}
          </text>
          {item.kind === 'call' && (
            <path d="M-7,24 h14 v-12 h-14 Z M0,15 v6 M-3,18 h6" className="swim-marker" />
          )}
          {facts?.retry && (
            <g className="swim-marker" transform={`translate(${item.kind === 'call' ? 16 : 0},24)`}>
              <title>Retried: {facts.retry}</title>
              <path d="M-5,-2 a5,5 0 1,0 5,-5" />
              <path d="M-2,-9 l3,2 l-3,3" />
            </g>
          )}
          {facts?.failure && (
            <g
              className="swim-boundary"
              transform={`translate(${TASK.width / 2 - 8},${TASK.height / 2})`}
            >
              <title>If it fails: {facts.failure}</title>
              <circle r={8} />
              <path d="M1,-5 l-4,6 h4 l-2,5" />
            </g>
          )}
        </>
      );
    }
    case 'timer':
      return (
        <>
          <title>{facts?.description ?? title}</title>
          <circle r={19} className="swim-timer" data-step-target />
          <circle r={15} className="swim-timer" />
          <path d="M0,-9 v9 l6,4" className="swim-clock" />
          <text y={-28} className="swim-caption" data-step-label>
            {shorten(title, 26)}
          </text>
          {facts?.timeout && (
            <text y={36} className="swim-caption swim-caption-muted">
              up to {facts.timeout}
            </text>
          )}
          {facts?.failure && (
            <g className="swim-boundary" transform="translate(15,15)">
              <title>If nothing arrives: {facts.failure}</title>
              <circle r={8} />
              <path d="M1,-5 l-4,6 h4 l-2,5" />
            </g>
          )}
        </>
      );
    case 'choice':
    case 'split':
    case 'join': {
      const caption = item.kind === 'join' ? undefined : shorten(title, 28);
      return (
        <>
          <title>{title}</title>
          <path d="M0,-22 L22,0 L0,22 L-22,0 Z" className="swim-gateway" data-step-target />
          {item.kind === 'choice' ? (
            <path d="M-7,-7 L7,7 M7,-7 L-7,7" className="swim-gateway-mark" />
          ) : (
            <path d="M0,-9 V9 M-9,0 H9" className="swim-gateway-mark" />
          )}
          {caption && (
            <text y={-30} className="swim-caption swim-caption-muted" data-step-label>
              {caption}
            </text>
          )}
        </>
      );
    }
    case 'end':
      return (
        <>
          <title>{title}</title>
          <circle
            r={16}
            className={`swim-end swim-outcome-${facts?.outcome ?? 'success'}`}
            data-step-target
          />
          <text y={36} className="swim-caption" data-step-label>
            {facts?.outcome === 'failure'
              ? 'Failed'
              : facts?.outcome === 'cancelled'
                ? 'Cancelled'
                : 'Done'}
          </text>
        </>
      );
  }
}

function Badge({ number, kind }: { number: number; kind: FlowNode['kind'] }) {
  const offset =
    kind === 'task' || kind === 'call'
      ? { x: -TASK.width / 2, y: -TASK.height / 2 }
      : kind === 'timer'
        ? { x: -19, y: -19 }
        : { x: -18, y: -18 };
  return (
    <g className="swim-badge" transform={`translate(${offset.x},${offset.y})`} aria-hidden="true">
      <circle r={9} />
      <text y={4}>{number}</text>
    </g>
  );
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
