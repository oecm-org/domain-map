import { flattenSteps } from '@domain-map/core';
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
import { flows, stepFacts } from '../../shared/flows.ts';
import { roundedPath } from '../../shared/paths.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import {
  HEADER_WIDTH,
  layoutSwimlane,
  TASK,
  type FlowEdge,
  type FlowNode,
  type LaneMode,
  type SwimlaneLayout,
} from './layout.ts';
import './swimlane.css';

function App() {
  const [flowId, setFlowId] = useState(flows[0]?.id ?? '');
  const [mode, setMode] = useState<LaneMode>('component');
  const flow = model.flows.get(flowId);
  const layout = useMemo(() => (flow ? layoutSwimlane(flow, mode) : undefined), [flow, mode]);
  const order = useMemo(
    () => (flow ? flattenSteps(flow.steps).map(({ step }) => step) : []),
    [flow],
  );
  const [selected, setSelected] = useState<number>();
  const [scale, setScale] = useState(0.85);
  const scroller = useRef<HTMLDivElement>(null);

  const open = (id: string) => {
    setFlowId(id);
    setSelected(undefined);
  };

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0, left: 0 });
  }, [flowId]);

  const selectedStep = selected === undefined ? undefined : order[selected];
  const selectedNode = selectedStep
    ? layout?.nodes.find((item) => item.stepId === selectedStep.id)
    : undefined;

  // The selected step comes to the middle of the view.
  useEffect(() => {
    const element = scroller.current;
    if (!element || !selectedNode) return;
    element.scrollTo({
      left: Math.max(0, selectedNode.x * scale - element.clientWidth / 2),
      top: Math.max(0, selectedNode.y * scale - element.clientHeight / 2),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [selectedNode, scale]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('select, input')) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        setSelected((index) => Math.min(order.length - 1, (index ?? -1) + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        setSelected((index) => Math.max(0, (index ?? 1) - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [order]);

  if (!flow || !layout) return null;
  const facts = selectedStep ? (selectedNode?.facts ?? stepFacts(selectedStep)) : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <FlowPicker flowId={flowId} onChange={open} />
        <StepNav index={selected} count={order.length} onMove={setSelected} />
        <nav className="segmented" aria-label="Lanes">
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
        </nav>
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
          <div ref={scroller} className="swim-scroller">
            <Diagram
              layout={layout}
              scale={scale}
              selectedId={selectedNode?.id}
              onSelect={(stepId) => {
                const index = order.findIndex((step) => step.id === stepId);
                if (index >= 0) setSelected(index);
              }}
              onOpenFlow={open}
            />
          </div>
        </div>
        <FlowPanel
          flow={flow}
          step={facts}
          {...(selected === undefined ? {} : { number: selected + 1 })}
          onOpenFlow={open}
        />
      </div>
    </div>
  );
}

function Diagram({
  layout,
  scale,
  selectedId,
  onSelect,
  onOpenFlow,
}: {
  layout: SwimlaneLayout;
  scale: number;
  selectedId: string | undefined;
  onSelect(stepId: string): void;
  onOpenFlow(id: string): void;
}) {
  const bodyWidth = layout.width - HEADER_WIDTH;
  return (
    <div className="swim" style={{ width: layout.width * scale, height: layout.height * scale }}>
      <svg
        className="swim-head"
        width={HEADER_WIDTH * scale}
        height={layout.height * scale}
        viewBox={`0 0 ${HEADER_WIDTH} ${layout.height}`}
        aria-label="Lanes"
      >
        {layout.lanes.map((lane, index) => (
          <g key={lane.id} className={`lane-head s${lane.slot}${index % 2 ? ' is-odd' : ''}`}>
            <rect
              x={0}
              y={lane.y}
              width={HEADER_WIDTH}
              height={lane.height}
              className="lane-head-box"
            />
            <rect x={0} y={lane.y} width={6} height={lane.height} className="lane-stripe" />
            <text x={16} y={lane.y + lane.height / 2 - 2} className="lane-name">
              {wrap(lane.name, 18).map((line, lineIndex) => (
                <tspan key={lineIndex} x={16} dy={lineIndex === 0 ? 0 : 16}>
                  {line}
                </tspan>
              ))}
            </text>
            <text
              x={16}
              y={lane.y + lane.height / 2 + (wrap(lane.name, 18).length > 1 ? 32 : 16)}
              className="lane-detail"
            >
              {lane.detail}
            </text>
          </g>
        ))}
      </svg>
      <svg
        className="swim-body"
        width={bodyWidth * scale}
        height={layout.height * scale}
        viewBox={`${HEADER_WIDTH} 0 ${bodyWidth} ${layout.height}`}
        role="list"
        aria-label="Steps"
      >
        <defs>
          <marker
            id="swim-head"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 Z" className="swim-arrowhead" />
          </marker>
          <marker
            id="swim-head-failure"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 Z" className="swim-arrowhead-failure" />
          </marker>
        </defs>
        {layout.lanes.map((lane, index) => (
          <rect
            key={lane.id}
            x={HEADER_WIDTH}
            y={lane.y}
            width={bodyWidth}
            height={lane.height}
            className={`lane-band${index % 2 ? ' is-odd' : ''}`}
          />
        ))}
        {layout.edges.map((edge, index) => (
          <EdgeView
            key={`${edge.from}-${edge.to}-${index}`}
            edge={edge}
            lit={edge.from === selectedId || edge.to === selectedId}
          />
        ))}
        {layout.nodes.map((item) => (
          <NodeView
            key={item.id}
            item={item}
            selected={item.id === selectedId}
            onSelect={() => item.stepId && onSelect(item.stepId)}
            onOpenFlow={onOpenFlow}
          />
        ))}
      </svg>
    </div>
  );
}

function EdgeView({ edge, lit }: { edge: FlowEdge; lit: boolean }) {
  return (
    <g className={`swim-edge${edge.failure ? ' is-failure' : ''}${lit ? ' is-lit' : ''}`}>
      <path
        d={roundedPath(edge.points, 8)}
        markerEnd={edge.failure ? 'url(#swim-head-failure)' : 'url(#swim-head)'}
      />
      {edge.text && (
        <text x={edge.text.x} y={edge.text.y} className="swim-edge-label">
          <title>{edge.label}</title>
          {edge.text.lines.map((line, index) => (
            <tspan key={index} x={edge.text?.x} dy={index === 0 ? 0 : 14}>
              {line}
            </tspan>
          ))}
        </text>
      )}
    </g>
  );
}

function NodeView({
  item,
  selected,
  onSelect,
  onOpenFlow,
}: {
  item: FlowNode;
  selected: boolean;
  onSelect(): void;
  onOpenFlow(id: string): void;
}) {
  const facts = item.facts;
  const common = {
    className: `swim-node node-${item.kind}${selected ? ' is-selected' : ''}`,
    transform: `translate(${item.x},${item.y})`,
    ...(item.stepId
      ? {
          role: 'listitem',
          tabIndex: 0,
          'aria-label': `Step ${item.number ?? ''}: ${facts?.title ?? item.kind}`,
          onClick: onSelect,
          onKeyDown: (event: ReactKeyEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect();
            }
          },
        }
      : {}),
  };
  const badge = item.number !== undefined && <Badge number={item.number} kind={item.kind} />;
  switch (item.kind) {
    case 'start':
      return (
        <g {...common}>
          <circle r={16} className="event-start" />
          <text y={34} className="node-caption">
            Start
          </text>
        </g>
      );
    case 'task':
    case 'call': {
      const title =
        item.kind === 'call' && facts?.subflowId
          ? (model.flows.get(facts.subflowId)?.name ?? facts.title)
          : (facts?.title ?? '');
      const lines = wrap(title, 19);
      const sub =
        item.kind === 'call'
          ? 'runs another flow'
          : facts?.from
            ? `from ${shorten(componentName(facts.from), 18)}`
            : 'inside the component';
      return (
        <g
          {...common}
          onDoubleClick={() =>
            item.kind === 'call' && facts?.subflowId && onOpenFlow(facts.subflowId)
          }
        >
          <title>{facts?.description ?? title}</title>
          <rect
            x={-TASK.width / 2}
            y={-TASK.height / 2}
            width={TASK.width}
            height={TASK.height}
            rx={10}
            className="task"
          />
          <text y={lines.length > 1 ? -10 : -3} className="task-title">
            {lines.map((line, index) => (
              <tspan key={index} x={0} dy={index === 0 ? 0 : 15}>
                {line}
              </tspan>
            ))}
          </text>
          <text y={lines.length > 1 ? 22 : 16} className="task-sub">
            {sub}
            {facts?.protocol ? ` · ${facts.protocol}` : ''}
          </text>
          {item.kind === 'call' && (
            <path d="M-7,24 h14 v-12 h-14 Z M0,15 v6 M-3,18 h6" className="call-marker" />
          )}
          {facts?.retry && (
            <g
              className="retry-marker"
              transform={`translate(${item.kind === 'call' ? 16 : 0},24)`}
            >
              <title>Retried: {facts.retry}</title>
              <path d="M-5,-2 a5,5 0 1,0 5,-5" />
              <path d="M-2,-9 l3,2 l-3,3" />
            </g>
          )}
          {facts?.failure && (
            <g
              className="boundary-marker"
              transform={`translate(${TASK.width / 2 - 8},${TASK.height / 2})`}
            >
              <title>If it fails: {facts.failure}</title>
              <circle r={8} />
              <path d="M1,-5 l-4,6 h4 l-2,5" />
            </g>
          )}
          {badge}
        </g>
      );
    }
    case 'timer':
      return (
        <g {...common}>
          <title>{facts?.description ?? facts?.title}</title>
          <circle r={19} className="event-timer" />
          <circle r={15} className="event-timer-inner" />
          <path d="M0,-9 v9 l6,4" className="clock-hands" />
          <text y={-28} className="node-caption">
            {shorten(facts?.title ?? 'Waits', 26)}
          </text>
          {facts?.timeout && (
            <text y={36} className="node-caption is-muted">
              up to {facts.timeout}
            </text>
          )}
          {facts?.failure && (
            <g className="boundary-marker" transform="translate(15,15)">
              <title>If nothing arrives: {facts.failure}</title>
              <circle r={8} />
              <path d="M1,-5 l-4,6 h4 l-2,5" />
            </g>
          )}
          {badge}
        </g>
      );
    case 'choice':
    case 'split':
    case 'join':
      return (
        <g {...common}>
          {facts && <title>{facts.title}</title>}
          <path d="M0,-22 L22,0 L0,22 L-22,0 Z" className="gateway" />
          {item.kind === 'choice' ? (
            <path d="M-7,-7 L7,7 M7,-7 L-7,7" className="gateway-mark" />
          ) : (
            <path d="M0,-9 V9 M-9,0 H9" className="gateway-mark" />
          )}
          {item.kind === 'choice' && facts && facts.title !== 'Decision' && (
            <text y={-30} className="node-caption is-muted">
              {shorten(facts.title, 28)}
            </text>
          )}
          {badge}
        </g>
      );
    case 'end':
      return (
        <g {...common}>
          <circle r={16} className={`event-end outcome-${facts?.outcome ?? 'success'}`} />
          <text y={36} className="node-caption">
            {facts?.outcome === 'success'
              ? 'Done'
              : facts?.outcome === 'failure'
                ? 'Failed'
                : 'Cancelled'}
          </text>
          {badge}
        </g>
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
    <g className="badge" transform={`translate(${offset.x},${offset.y})`}>
      <circle r={9} />
      <text y={4}>{number}</text>
    </g>
  );
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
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
  if (lines.length > 2) return [lines[0] ?? '', `${shorten(lines[1] ?? '', width - 1)}…`];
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
