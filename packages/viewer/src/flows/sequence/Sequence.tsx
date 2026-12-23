import { flowPhases, type StepFacts, type StepKey } from '@domain-map/core';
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
import { kindInfo } from '../../diagram/kinds.tsx';
import type { FlowRendererProps } from '../renderer.ts';
import { shownStep } from '../shown.ts';
import { StepDetails } from '../StepDetails.tsx';
import {
  HEADER_HEIGHT,
  LANE_WIDTH,
  layoutSequence,
  type Frame,
  type SequenceItem,
  type SequenceLayout,
} from './layout.ts';
import './sequence.css';
import { Bubble } from '../../diagram/Bubble.tsx';

const SIZES = { min: 0.5, max: 1.6, step: 0.1 };

/**
 * A flow as a sequence diagram: the components that take part side by side, time running down.
 * The selected step comes from the address; its details stand next to the drawing.
 */
export default function Sequence({
  flow,
  selected: key,
  walkthrough,
  stepHref,
  onSelectStep,
}: FlowRendererProps) {
  const { model } = useModel();
  const href = useHref();
  const layout = useMemo(() => layoutSequence(model, flow), [model, flow]);
  const selectedId = shownStep(model, flow, key);
  const band = selectedId === undefined ? undefined : layout.bands.get(selectedId);
  // With phases, the steps of other phases than the selected step's fade.
  const phases = flowPhases(flow);
  const phase = key === undefined ? undefined : phases?.phaseOf(key);
  const faded = (stepKey: string) => phase !== undefined && phases?.phaseOf(stepKey) !== phase;
  const numbers = useMemo(
    () => new Map(walkthrough.keys.map((item, index) => [item, index + 1])),
    [walkthrough.keys],
  );
  const [scale, setScale] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const focusFollows = useRef(false);
  const moved = useRef(false);

  // A flow starts fitted to the width, but never smaller than readable.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    setScale(Math.max(0.8, Math.min(1, (element.clientWidth - 8) / layout.width)));
  }, [layout]);

  // The selected step comes into view when it is out of it: at once on arrival, smoothly after.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !band) return;
    const smooth = moved.current && !reducedMotion();
    moved.current = true;
    const header = HEADER_HEIGHT * scale;
    const top = (HEADER_HEIGHT + band.top) * scale;
    const bottom = (HEADER_HEIGHT + band.bottom) * scale;
    if (top - header >= element.scrollTop && bottom <= element.scrollTop + element.clientHeight)
      return;
    element.scrollTo({
      top: Math.max(0, top - header - element.clientHeight / 3),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, [band, scale]);

  useEffect(() => {
    if (!focusFollows.current || selectedId === undefined) return;
    focusFollows.current = false;
    scroller.current
      ?.querySelector<SVGElement>(`[data-step-key="${CSS.escape(selectedId)}"]`)
      ?.focus({ preventScroll: true });
  }, [selectedId]);

  // One step at a time takes the keyboard focus: the selected one, or the first.
  const focusable = selectedId ?? walkthrough.keys[0];
  const flowHref = (flowId: string) => href(['flow', flowId]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { keys, position } = walkthrough;
    let next: StepKey | undefined;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = position < 0 ? keys[0] : keys[position + 1];
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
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
    if (next === undefined || next === selectedId) return;
    focusFollows.current = true;
    onSelectStep(next);
  };

  const resize = (by: number) =>
    setScale(
      (value) => Math.round(Math.min(SIZES.max, Math.max(SIZES.min, value + by)) * 100) / 100,
    );

  return (
    <div className="seq-renderer">
      <div className="seq-toolbar">
        <div className="seq-size" role="group" aria-label="Size">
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
        <Bubble label="Legend" className="seq-legend">
          <ul>
            <li>Solid arrow: waits for an answer</li>
            <li>Open arrow: does not wait</li>
            <li>Dashed arrow: an answer</li>
            <li>alt: a choice</li>
            <li>par: side by side</li>
            <li>loop: retries</li>
            <li>break: on failure</li>
          </ul>
        </Bubble>
      </div>
      <div className="seq-layout">
        <div className="seq-stage" onKeyDown={onKeyDown}>
          <div ref={scroller} className="seq-scroller">
            <Diagram
              layout={layout}
              flowName={flow.name}
              scale={scale}
              selectedId={selectedId}
              focusable={focusable}
              numbers={numbers}
              faded={faded}
              subflowName={(id) => model.flows.get(id)?.name ?? id}
              onSelect={(stepId) => onSelectStep(stepId)}
              onOpenFlow={(flowId) => navigate(flowHref(flowId))}
            />
          </div>
        </div>
        <StepDetails
          flow={flow}
          facts={band?.facts}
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

interface DiagramProps {
  layout: SequenceLayout;
  flowName: string;
  scale: number;
  selectedId: string | undefined;
  focusable: string | undefined;
  numbers: ReadonlyMap<string, number>;
  /** Whether a step lies outside the selected step's phase. */
  faded(key: string): boolean;
  subflowName(id: string): string;
  onSelect(stepId: string): void;
  onOpenFlow(flowId: string): void;
}

function Diagram(props: DiagramProps) {
  const { layout, flowName, scale, selectedId } = props;
  const prefix = `seq${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const band = selectedId === undefined ? undefined : layout.bands.get(selectedId);
  return (
    <div className="seq-drawing" style={{ width: layout.width * scale }}>
      <svg
        className="seq-head"
        width={layout.width * scale}
        height={HEADER_HEIGHT * scale}
        viewBox={`0 0 ${layout.width} ${HEADER_HEIGHT}`}
        aria-hidden="true"
      >
        {layout.lanes.map((lane) => (
          <Participant key={lane.id} id={lane.id} x={lane.x} slot={lane.slot} />
        ))}
      </svg>
      <svg
        className="seq-body"
        width={layout.width * scale}
        height={layout.height * scale}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="group"
        aria-label={`Steps of ${flowName}`}
      >
        <defs>
          <marker
            id={`${prefix}-filled`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 Z" className="seq-head-filled" />
          </marker>
          <marker
            id={`${prefix}-open`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10" className="seq-head-open" />
          </marker>
        </defs>
        {band && (
          <rect
            x={0}
            y={band.top}
            width={layout.width}
            height={band.bottom - band.top}
            className="seq-band"
          />
        )}
        {layout.lanes.map((lane) => (
          <line
            key={lane.id}
            x1={lane.x}
            x2={lane.x}
            y1={0}
            y2={layout.height}
            className="seq-lifeline"
          />
        ))}
        {layout.boundaries.map((y) => (
          <g key={y} className="seq-boundary">
            <line x1={8} x2={layout.width - 8} y1={y} y2={y} />
            <text x={layout.width - 12} y={y - 5}>
              continues in the background
            </text>
          </g>
        ))}
        {layout.frames.map((frame) => (
          <FrameView key={frame.key} frame={frame} {...props} />
        ))}
        {layout.items.map((item) => (
          <Item key={item.key} item={item} prefix={prefix} {...props} />
        ))}
      </svg>
    </div>
  );
}

function Participant({ id, x, slot }: { id: string; x: number; slot: number }) {
  const { model } = useModel();
  const component = model.components.get(id);
  const lines = wrap(component?.name ?? id, 20);
  return (
    <g className={`seq-participant seq-slot-${slot}`} transform={`translate(${x},0)`}>
      <rect x={-LANE_WIDTH / 2 + 10} y={8} width={LANE_WIDTH - 20} height={56} rx={8} />
      <text y={lines.length > 1 ? 28 : 34} className="seq-participant-name">
        {lines.map((line, index) => (
          <tspan key={index} x={0} dy={index === 0 ? 0 : 15}>
            {line}
          </tspan>
        ))}
      </text>
      <text y={lines.length > 1 ? 56 : 52} className="seq-participant-kind">
        {kindInfo(component?.kind ?? 'unknown').label}
      </text>
    </g>
  );
}

/** What makes a drawn step selectable: its mark, focus and keys. */
function stepProps(
  key: string,
  facts: StepFacts,
  { selectedId, focusable, numbers, onSelect }: DiagramProps,
) {
  const number = numbers.get(key);
  return {
    'data-step-key': key,
    'aria-current': key === selectedId ? ('step' as const) : undefined,
    'aria-label': `${number === undefined ? 'Step' : `Step ${number}`}: ${facts.title}`,
    role: 'button',
    tabIndex: key === focusable ? 0 : -1,
    onClick: () => onSelect(key),
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect(key);
      }
    },
  };
}

function FrameView({ frame, ...props }: { frame: Frame } & DiagramProps) {
  const selected = frame.stepKey !== undefined && frame.stepKey === props.selectedId;
  const tag = (
    <>
      <path
        d={`M${frame.x},${frame.y} h46 v12 l-8,8 h-38 Z`}
        className="seq-tag-box"
        data-step-target={frame.stepKey ? '' : undefined}
      />
      <text x={frame.x + 7} y={frame.y + 14} className="seq-tag" data-step-label="">
        {frame.tag}
      </text>
    </>
  );
  return (
    <g className={`seq-frame seq-frame-${frame.tag}${selected ? ' is-selected' : ''}`}>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.width}
        height={frame.height}
        className="seq-frame-box"
      />
      {frame.stepKey && frame.facts ? (
        <g className="seq-step seq-tag-step" {...stepProps(frame.stepKey, frame.facts, props)}>
          {tag}
        </g>
      ) : (
        <g>{tag}</g>
      )}
      {frame.guards.map((guard, index) => (
        <g key={`${guard.y}-${index}`}>
          {index > 0 && (
            <line
              x1={frame.x}
              x2={frame.x + frame.width}
              y1={guard.y}
              y2={guard.y}
              className="seq-frame-divider"
            />
          )}
          <text x={frame.x + (index === 0 ? 56 : 10)} y={guard.y + 16} className="seq-guard">
            {guard.text}
          </text>
        </g>
      ))}
    </g>
  );
}

function Item({ item, prefix, ...props }: { item: SequenceItem; prefix: string } & DiagramProps) {
  const { facts } = item;
  const number = props.numbers.get(item.key);
  const selected = item.key === props.selectedId;
  const common = {
    className: `seq-step seq-${item.kind}${selected ? ' is-selected' : ''}${props.faded(item.key) ? ' seq-out-of-phase' : ''}`,
    ...stepProps(item.key, facts, props),
  };
  switch (item.kind) {
    case 'message': {
      const left = Math.min(item.x1, item.x2);
      const right = Math.max(item.x1, item.x2);
      const style = facts.response ? 'answer' : facts.synchronous ? 'request' : 'message';
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <rect
            x={left - 20}
            y={item.y - 30}
            width={right - left + 40}
            height={40}
            className="seq-hit"
            data-step-target=""
          />
          <line
            x1={item.x1}
            x2={item.x2 + (item.x2 > item.x1 ? -2 : 2)}
            y1={item.y}
            y2={item.y}
            className={`seq-arrow seq-arrow-${style}`}
            markerEnd={`url(#${prefix}-${style === 'request' ? 'filled' : 'open'})`}
          />
          <Badge x={item.x1 + (item.x2 >= item.x1 ? -16 : 16)} y={item.y} number={number} />
          <text x={(item.x1 + item.x2) / 2} y={item.y - 8} className="seq-label">
            <tspan data-step-label="">{facts.title}</tspan>
            {facts.protocol && <tspan className="seq-protocol"> {facts.protocol}</tspan>}
          </text>
        </g>
      );
    }
    case 'self': {
      const lines = wrap(facts.title, 30);
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <rect
            x={item.x - 24}
            y={item.y - 6}
            width={270}
            height={42}
            className="seq-hit"
            data-step-target=""
          />
          <path
            d={`M${item.x},${item.y} h30 v22 h-28`}
            className="seq-arrow seq-arrow-request"
            markerEnd={`url(#${prefix}-filled)`}
          />
          <Badge x={item.x - 16} y={item.y + 11} number={number} />
          <text
            x={item.x + 38}
            y={item.y + 6}
            className="seq-label seq-label-left"
            data-step-label=""
          >
            {lines.map((line, index) => (
              <tspan key={index} x={item.x + 38} dy={index === 0 ? 0 : 15}>
                {line}
              </tspan>
            ))}
          </text>
        </g>
      );
    }
    case 'note': {
      const lines = wrap(facts.title, 34);
      const height = 22 + lines.length * 15 + (facts.timeout ? 15 : 0);
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <path
            d={`M${item.x - 12},${item.y} h244 l12,12 v${height - 12} h-256 Z`}
            className="seq-note"
            data-step-target=""
          />
          <Hourglass x={item.x - 2} y={item.y + 9} />
          <text x={item.x + 18} y={item.y + 19} className="seq-label seq-label-left">
            <tspan data-step-label="">
              {lines.map((line, index) => (
                <tspan key={index} x={item.x + 18} dy={index === 0 ? 0 : 15}>
                  {line}
                </tspan>
              ))}
            </tspan>
            {facts.timeout && (
              <tspan x={item.x + 18} dy={15} className="seq-protocol">
                gives up after {facts.timeout}
              </tspan>
            )}
          </text>
          <Badge x={item.x - 26} y={item.y + 21} number={number} />
        </g>
      );
    }
    case 'ref':
      return (
        <g {...common} onDoubleClick={() => facts.subflowId && props.onOpenFlow(facts.subflowId)}>
          <title>Double-click to open this flow</title>
          <rect
            x={item.x1}
            y={item.y}
            width={item.x2 - item.x1}
            height={36}
            className="seq-ref"
            data-step-target=""
          />
          <path d={`M${item.x1},${item.y} h34 v10 l-7,7 h-27 Z`} className="seq-tag-box" />
          <text x={item.x1 + 6} y={item.y + 13} className="seq-tag">
            ref
          </text>
          <text
            x={(item.x1 + item.x2) / 2}
            y={item.y + 23}
            className="seq-label"
            data-step-label=""
          >
            {facts.subflowId ? props.subflowName(facts.subflowId) : facts.title}
          </text>
          <Badge x={item.x1 - 14} y={item.y + 18} number={number} />
        </g>
      );
    case 'end':
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <rect
            x={item.x - 14}
            y={item.y - 14}
            width={180}
            height={28}
            className="seq-hit"
            data-step-target=""
          />
          <g className={`seq-end seq-end-${facts.outcome ?? 'success'}`}>
            <circle cx={item.x} cy={item.y} r={9} className="seq-end-outer" />
            <circle cx={item.x} cy={item.y} r={5} className="seq-end-inner" />
          </g>
          <text
            x={item.x + 16}
            y={item.y + 4}
            className="seq-label seq-label-left seq-end-label"
            data-step-label=""
          >
            {facts.title}
          </text>
          <Badge x={item.x - 24} y={item.y} number={number} />
        </g>
      );
  }
}

function Badge({ x, y, number }: { x: number; y: number; number: number | undefined }) {
  if (number === undefined) return null;
  return (
    <g className="seq-badge" transform={`translate(${x},${y})`} aria-hidden="true">
      <circle r={9} />
      <text y={4}>{number}</text>
    </g>
  );
}

function Hourglass({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x},${y} h12 M${x},${y + 16} h12 M${x + 1},${y} c0,6 10,6 10,8 c0,2 -10,2 -10,8 M${x + 11},${y} c0,6 -10,6 -10,8 c0,2 10,2 10,8`}
      className="seq-hourglass"
    />
  );
}

/** Up to two lines of about `width` characters; the second ends in an ellipsis when cut. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > 2) return [lines[0] ?? '', `${lines[1] ?? ''}…`];
  return lines;
}
