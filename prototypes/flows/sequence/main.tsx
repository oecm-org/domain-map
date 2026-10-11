import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { model } from '../../shared/data.ts';
import { componentName, FlowPanel, FlowPicker, StepNav } from '../../shared/FlowPanel.tsx';
import { flows } from '../../shared/flows.ts';
import { kindInfo } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import {
  HEADER_HEIGHT,
  LANE_WIDTH,
  layoutSequence,
  type Frame,
  type SequenceItem,
  type SequenceLayout,
} from './layout.ts';
import './sequence.css';

function App() {
  const [flowId, setFlowId] = useState(flows[0]?.id ?? '');
  const flow = model.flows.get(flowId);
  const layout = useMemo(() => (flow ? layoutSequence(flow) : undefined), [flow]);
  const [selected, setSelected] = useState<number>();
  const [scale, setScale] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);

  const open = (id: string) => {
    setFlowId(id);
    setSelected(undefined);
  };

  // A new flow starts fitted to the width, but never smaller than readable.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !layout) return;
    setScale(Math.max(0.8, Math.min(1, (element.clientWidth - 8) / layout.width)));
    element.scrollTo({ top: 0, left: 0 });
  }, [layout]);

  // The selected step stays in view.
  useEffect(() => {
    const element = scroller.current;
    const step = selected === undefined ? undefined : layout?.order[selected];
    if (!element || !step) return;
    const top = (HEADER_HEIGHT + step.top) * scale;
    element.scrollTo({
      top: Math.max(0, top - element.clientHeight / 3),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [selected, layout, scale]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!layout || (event.target as HTMLElement).closest('select, input')) return;
      const count = layout.order.length;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        setSelected((index) => Math.min(count - 1, (index ?? -1) + 1));
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setSelected((index) => Math.max(0, (index ?? 1) - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layout]);

  if (!flow || !layout) return null;
  const step = selected === undefined ? undefined : layout.order[selected];
  const select = (key: string) => {
    const index = layout.order.findIndex((entry) => entry.key === key);
    if (index >= 0) setSelected(index);
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <FlowPicker flowId={flowId} onChange={open} />
        <StepNav index={selected} count={layout.order.length} onMove={setSelected} />
        <div className="zoom-group" role="group" aria-label="Size">
          <button type="button" onClick={() => setScale((value) => Math.max(0.4, value - 0.1))}>
            −
          </button>
          <span className="step-count">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => setScale((value) => Math.min(1.6, value + 0.1))}>
            +
          </button>
        </div>
      </header>
      <div className="workspace">
        <div className="stage">
          <div ref={scroller} className="sequence-scroller">
            <Diagram
              layout={layout}
              scale={scale}
              selectedKey={step?.key}
              onSelect={select}
              onOpenFlow={open}
            />
          </div>
        </div>
        <FlowPanel
          flow={flow}
          step={step?.facts}
          {...(step ? { number: step.number } : {})}
          onOpenFlow={open}
        />
      </div>
    </div>
  );
}

function Diagram({
  layout,
  scale,
  selectedKey,
  onSelect,
  onOpenFlow,
}: {
  layout: SequenceLayout;
  scale: number;
  selectedKey: string | undefined;
  onSelect(key: string): void;
  onOpenFlow(id: string): void;
}) {
  const band = layout.order.find((entry) => entry.key === selectedKey);
  return (
    <div className="sequence" style={{ width: layout.width * scale }}>
      <svg
        className="sequence-head"
        width={layout.width * scale}
        height={HEADER_HEIGHT * scale}
        viewBox={`0 0 ${layout.width} ${HEADER_HEIGHT}`}
        aria-label="Taking part"
      >
        {layout.lanes.map((lane) => (
          <Participant key={lane.id} id={lane.id} x={lane.x} slot={lane.slot} />
        ))}
      </svg>
      <svg
        className="sequence-body"
        width={layout.width * scale}
        height={layout.height * scale}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="list"
        aria-label="Steps"
      >
        <defs>
          <marker
            id="head-filled"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 Z" className="head-filled" />
          </marker>
          <marker
            id="head-open"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10" className="head-open" />
          </marker>
        </defs>
        {band && (
          <rect
            x={0}
            y={band.top}
            width={layout.width}
            height={band.bottom - band.top}
            className="selected-band"
          />
        )}
        {layout.lanes.map((lane) => (
          <line
            key={lane.id}
            x1={lane.x}
            x2={lane.x}
            y1={0}
            y2={layout.height}
            className="lifeline"
          />
        ))}
        {layout.boundaries.map((y) => (
          <g key={y} className="boundary">
            <line x1={8} x2={layout.width - 8} y1={y} y2={y} />
            <text x={layout.width - 12} y={y - 5}>
              continues in the background
            </text>
          </g>
        ))}
        {layout.frames.map((frame) => (
          <FrameView
            key={frame.key}
            frame={frame}
            selected={frame.key === selectedKey}
            onSelect={() => onSelect(frame.key)}
          />
        ))}
        {layout.items.map((item) => (
          <Item
            key={item.key}
            item={item}
            selected={item.key === selectedKey}
            onSelect={() => onSelect(item.key)}
            onOpenFlow={onOpenFlow}
          />
        ))}
      </svg>
    </div>
  );
}

function Participant({ id, x, slot }: { id: string; x: number; slot: number }) {
  const component = model.components.get(id);
  const lines = wrap(componentName(id), 20).slice(0, 2);
  return (
    <g className={`participant s${slot}`} transform={`translate(${x},0)`}>
      <title>{component?.purpose ?? componentName(id)}</title>
      <rect x={-LANE_WIDTH / 2 + 10} y={8} width={LANE_WIDTH - 20} height={56} rx={8} />
      <text y={lines.length > 1 ? 28 : 34} className="participant-name">
        {lines.map((line, index) => (
          <tspan key={index} x={0} dy={index === 0 ? 0 : 15}>
            {line}
          </tspan>
        ))}
      </text>
      <text y={lines.length > 1 ? 56 : 52} className="participant-kind">
        {kindInfo(component?.kind ?? 'unknown').label}
      </text>
    </g>
  );
}

function FrameView({
  frame,
  selected,
  onSelect,
}: {
  frame: Frame;
  selected: boolean;
  onSelect(): void;
}) {
  const clickable = frame.tag === 'alt' || frame.tag === 'par';
  return (
    <g className={`frame frame-${frame.tag}${selected ? ' is-selected' : ''}`}>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.width}
        height={frame.height}
        className="frame-box"
      />
      <g
        onClick={clickable ? onSelect : undefined}
        className={clickable ? 'frame-tag is-clickable' : 'frame-tag'}
      >
        <path d={`M${frame.x},${frame.y} h46 v12 l-8,8 h-38 Z`} className="frame-tag-box" />
        <text x={frame.x + 7} y={frame.y + 14}>
          {frame.tag}
        </text>
      </g>
      {frame.guards.map((guard, index) => (
        <g key={`${guard.y}-${index}`}>
          {index > 0 && (
            <line
              x1={frame.x}
              x2={frame.x + frame.width}
              y1={guard.y}
              y2={guard.y}
              className="frame-divider"
            />
          )}
          <text x={frame.x + (index === 0 ? 56 : 10)} y={guard.y + 16} className="frame-guard">
            {guard.text}
          </text>
        </g>
      ))}
    </g>
  );
}

function Item({
  item,
  selected,
  onSelect,
  onOpenFlow,
}: {
  item: SequenceItem;
  selected: boolean;
  onSelect(): void;
  onOpenFlow(id: string): void;
}) {
  const { facts } = item;
  const common = {
    className: `item item-${item.kind}${selected ? ' is-selected' : ''}`,
    role: 'listitem',
    tabIndex: 0,
    'aria-label': `Step ${item.number}: ${facts.title}`,
    onClick: onSelect,
    onKeyDown: (event: ReactKeyEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect();
      }
    },
  };
  switch (item.kind) {
    case 'message': {
      const left = Math.min(item.x1, item.x2);
      const right = Math.max(item.x1, item.x2);
      const style = facts.response ? 'answer' : facts.synchronous ? 'request' : 'message';
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <rect x={left} y={item.y - 30} width={right - left} height={40} className="hit" />
          <line
            x1={item.x1}
            x2={item.x2 + (item.x2 > item.x1 ? -2 : 2)}
            y1={item.y}
            y2={item.y}
            className={`arrow arrow-${style}`}
            markerEnd={style === 'request' ? 'url(#head-filled)' : 'url(#head-open)'}
          />
          <Badge x={item.x1 + (item.x2 >= item.x1 ? -16 : 16)} y={item.y} number={item.number} />
          <text x={(item.x1 + item.x2) / 2} y={item.y - 8} className="label">
            {facts.title}
            {facts.protocol && <tspan className="label-protocol"> {facts.protocol}</tspan>}
          </text>
        </g>
      );
    }
    case 'self': {
      const lines = wrap(facts.title, 30).slice(0, 2);
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <rect x={item.x - 4} y={item.y - 6} width={250} height={42} className="hit" />
          <path
            d={`M${item.x},${item.y} h30 v22 h-28`}
            className="arrow arrow-request"
            markerEnd="url(#head-filled)"
          />
          <Badge x={item.x - 16} y={item.y + 11} number={item.number} />
          <text x={item.x + 38} y={item.y + 6} className="label label-left">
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
      const lines = wrap(facts.title, 34).slice(0, 2);
      const height = 22 + lines.length * 15 + (facts.timeout ? 15 : 0);
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <path
            d={`M${item.x - 12},${item.y} h244 l12,12 v${height - 12} h-256 Z`}
            className="note"
          />
          <Hourglass x={item.x - 2} y={item.y + 9} />
          <text x={item.x + 18} y={item.y + 19} className="label label-left">
            {lines.map((line, index) => (
              <tspan key={index} x={item.x + 18} dy={index === 0 ? 0 : 15}>
                {line}
              </tspan>
            ))}
            {facts.timeout && (
              <tspan x={item.x + 18} dy={15} className="label-protocol">
                gives up after {facts.timeout}
              </tspan>
            )}
          </text>
          <Badge x={item.x - 26} y={item.y + 21} number={item.number} />
        </g>
      );
    }
    case 'ref':
      return (
        <g
          {...common}
          onClick={() => {
            onSelect();
          }}
          onDoubleClick={() => facts.subflowId && onOpenFlow(facts.subflowId)}
        >
          <title>Double-click to open this flow</title>
          <rect x={item.x1} y={item.y} width={item.x2 - item.x1} height={36} className="ref" />
          <path d={`M${item.x1},${item.y} h34 v10 l-7,7 h-27 Z`} className="frame-tag-box" />
          <text x={item.x1 + 6} y={item.y + 13} className="frame-tag-text">
            ref
          </text>
          <text x={(item.x1 + item.x2) / 2} y={item.y + 23} className="label">
            {facts.subflowId
              ? (model.flows.get(facts.subflowId)?.name ?? facts.title)
              : facts.title}
          </text>
          <Badge x={item.x1 - 14} y={item.y + 18} number={item.number} />
        </g>
      );
    case 'end':
      return (
        <g {...common}>
          <title>{facts.description ?? facts.title}</title>
          <g className={`end end-${facts.outcome ?? 'success'}`}>
            <circle cx={item.x} cy={item.y} r={9} className="end-outer" />
            <circle cx={item.x} cy={item.y} r={5} className="end-inner" />
          </g>
          <text x={item.x + 16} y={item.y + 4} className="label label-left end-label">
            {facts.title}
          </text>
          <Badge x={item.x - 24} y={item.y} number={item.number} />
        </g>
      );
  }
}

function Badge({ x, y, number }: { x: number; y: number; number: number }) {
  return (
    <g className="badge" transform={`translate(${x},${y})`}>
      <circle r={9} />
      <text y={4}>{number}</text>
    </g>
  );
}

function Hourglass({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x},${y} h12 M${x},${y + 16} h12 M${x + 1},${y} c0,6 10,6 10,8 c0,2 -10,2 -10,8 M${x + 11},${y} c0,6 -10,6 -10,8 c0,2 10,2 10,8`}
      className="hourglass"
    />
  );
}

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
  if (lines.length > 2) lines[1] = `${lines[1]}…`;
  return lines;
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
