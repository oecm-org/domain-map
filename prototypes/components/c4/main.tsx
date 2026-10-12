import {
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StrictMode, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { domainOf, domains, model } from '../../shared/data.ts';
import { Details, type Selection } from '../../shared/Details.tsx';
import { kindInfo, KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './c4.css';
import {
  layoutView,
  roundedPath,
  type EdgeLabel,
  type Laid,
  type Placed,
  type Point,
} from './layoutView.ts';
import { buildView, viewTitle, type View, type ViewEdge, type ViewGraph } from './views.ts';

type BoxNode = Node<
  { componentId: string; muted: boolean; focus: boolean; dimmed: boolean; selected: boolean },
  'box'
>;
type DomainNode = Node<{ domainId: string; dimmed: boolean; selected: boolean }, 'domain'>;
type BoundaryNode = Node<{ name: string; slot: number }, 'boundary'>;
type RoutedEdge = Edge<
  { edge: ViewEdge; points: Point[]; label?: EdgeLabel; state: 'normal' | 'lit' | 'dim' },
  'routed'
>;

const nodeTypes = { box: BoxView, domain: DomainView, boundary: BoundaryView };
const edgeTypes = { routed: RoutedView };

function App() {
  const [trail, setTrail] = useState<View[]>([{ type: 'landscape' }]);
  const view = trail.at(-1) ?? { type: 'landscape' };
  const [selection, setSelection] = useState<Selection | undefined>({
    type: 'domain',
    id: 'payments',
  });
  const [state, setState] = useState<{ view: View; graph: ViewGraph; laid: Laid }>();

  useEffect(() => {
    let current = true;
    const graph = buildView(view);
    void layoutView(graph, view).then((laid) => {
      if (current) setState({ view, graph, laid });
    });
    return () => {
      current = false;
    };
  }, [view]);

  const open = (next: View) => {
    if (next.type === 'landscape' || next.type === 'all') setTrail([next]);
    else if (next.type === 'domain') setTrail([{ type: 'landscape' }, next]);
    else {
      const domain = domainOf(next.id);
      setTrail([
        { type: 'landscape' },
        ...(domain ? [{ type: 'domain' as const, id: domain.id }] : []),
        next,
      ]);
      setSelection({ type: 'component', id: next.id });
    }
  };

  const actions =
    selection?.type === 'component'
      ? [{ label: 'Show its context', run: () => open({ type: 'component', id: selection.id }) }]
      : selection?.type === 'domain'
        ? [{ label: 'Open the domain', run: () => open({ type: 'domain', id: selection.id }) }]
        : [];

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <nav className="segmented" aria-label="View">
          <button
            type="button"
            aria-pressed={view.type === 'landscape'}
            onClick={() => open({ type: 'landscape' })}
          >
            Landscape
          </button>
          <button
            type="button"
            aria-pressed={view.type === 'all'}
            onClick={() => open({ type: 'all' })}
          >
            All components
          </button>
        </nav>
        <nav className="crumbs" aria-label="Where you are">
          {trail.map((item, index) => (
            <span key={index}>
              {index > 0 && <span className="muted"> › </span>}
              <button
                type="button"
                aria-current={index === trail.length - 1 ? 'page' : undefined}
                onClick={() => setTrail(trail.slice(0, index + 1))}
              >
                {viewTitle(item)}
              </button>
            </span>
          ))}
        </nav>
        <Search onPick={(id) => open({ type: 'component', id })} />
        <span className="hint">Double-click a domain or component to go in.</span>
      </header>
      <div className="workspace">
        <div className="stage">
          {state && (
            <ReactFlowProvider key={JSON.stringify(state.view)}>
              <Diagram
                graph={state.graph}
                laid={state.laid}
                view={state.view}
                selection={selection}
                onSelect={setSelection}
                onOpen={open}
              />
            </ReactFlowProvider>
          )}
          <Legend />
        </div>
        <Details selection={selection} onSelect={setSelection} actions={actions} />
      </div>
    </div>
  );
}

function Diagram({
  graph,
  laid,
  view,
  selection,
  onSelect,
  onOpen,
}: {
  graph: ViewGraph;
  laid: Laid;
  view: View;
  selection: Selection | undefined;
  onSelect(selection: Selection): void;
  onOpen(view: View): void;
}) {
  const flow = useReactFlow();
  const selectedNode =
    selection?.type === 'component'
      ? selection.id
      : selection?.type === 'domain'
        ? `domain:${selection.id}`
        : undefined;
  const lit = useMemo(() => {
    if (selectedNode === undefined || !graph.nodes.some((node) => node.id === selectedNode))
      return undefined;
    // Everything in a context view touches its component, so lighting it all says nothing.
    if (view.type === 'component' && view.id === selectedNode) return undefined;
    const nodes = new Set([selectedNode]);
    const edges = new Set<string>();
    for (const edge of graph.edges) {
      if (edge.source === selectedNode || edge.target === selectedNode) {
        edges.add(edge.id);
        nodes.add(edge.source);
        nodes.add(edge.target);
      }
    }
    return { nodes, edges };
  }, [graph, selectedNode, view]);

  const nodes = useMemo(() => {
    const result: Node[] = [];
    for (const group of graph.groups) {
      const placed = laid.groups.get(group.id);
      if (!placed) continue;
      result.push({
        id: `group:${group.id}`,
        type: 'boundary',
        position: { x: placed.x, y: placed.y },
        width: placed.width,
        height: placed.height,
        data: { name: group.name, slot: group.slot },
        selectable: false,
        focusable: false,
        className: 'boundary-node',
      } satisfies BoundaryNode);
    }
    for (const node of graph.nodes) {
      const placed = laid.nodes.get(node.id);
      if (!placed) continue;
      const common = {
        id: node.id,
        position: { x: placed.x, y: placed.y },
        width: placed.width,
        height: placed.height,
        ...(placed.parentId ? { parentId: `group:${placed.parentId}` } : {}),
        selectable: false,
      };
      const dimmed = lit !== undefined && !lit.nodes.has(node.id);
      if (node.type === 'domain') {
        result.push({
          ...common,
          type: 'domain',
          data: { domainId: node.refId, dimmed, selected: selectedNode === node.id },
        } satisfies DomainNode);
      } else {
        result.push({
          ...common,
          type: 'box',
          data: {
            componentId: node.refId,
            muted: node.muted === true,
            focus: node.side === 'center',
            dimmed,
            selected: selectedNode === node.id,
          },
        } satisfies BoxNode);
      }
    }
    return result;
  }, [graph, laid, lit, selectedNode]);

  const edges = useMemo(
    () =>
      graph.edges.flatMap((edge): RoutedEdge[] => {
        const routed = laid.edges.get(edge.id);
        if (!routed) return [];
        const state = lit === undefined ? 'normal' : lit.edges.has(edge.id) ? 'lit' : 'dim';
        return [
          {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: 'routed',
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 14,
              height: 14,
              color: state === 'lit' ? 'var(--accent)' : 'var(--muted)',
            },
            data: {
              edge,
              points: routed.points,
              ...(routed.label ? { label: routed.label } : {}),
              state,
            },
            selectable: false,
            focusable: false,
          },
        ];
      }),
    [graph, laid, lit],
  );

  const select = (node: Node) => {
    if (node.type === 'domain')
      onSelect({ type: 'domain', id: (node as DomainNode).data.domainId });
    else if (node.type === 'box')
      onSelect({ type: 'component', id: (node as BoxNode).data.componentId });
  };

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      zoomOnDoubleClick={false}
      elementsSelectable={false}
      minZoom={0.15}
      maxZoom={2}
      onInit={() => initialView(flow, laid, view)}
      onNodeClick={(_, node) => select(node)}
      onNodeDoubleClick={(_, node) => {
        if (node.type === 'domain')
          onOpen({ type: 'domain', id: (node as DomainNode).data.domainId });
        else if (node.type === 'box')
          onOpen({ type: 'component', id: (node as BoxNode).data.componentId });
      }}
      proOptions={{ hideAttribution: true }}
    >
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}

/**
 * Fits the drawing when its text stays readable. Otherwise it starts readable, centered on the
 * view's subject (the domain or the component), or at the top left of an overview.
 */
function initialView(flow: ReturnType<typeof useReactFlow>, laid: Laid, view: View) {
  const boxes = [...laid.nodes.values(), ...laid.groups.values()];
  if (boxes.length === 0) return;
  const left = Math.min(...boxes.map((box) => box.absolute.x));
  const top = Math.min(...boxes.map((box) => box.absolute.y));
  const right = Math.max(...boxes.map((box) => box.absolute.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.absolute.y + box.height));
  const pane = document.querySelector('.stage')?.getBoundingClientRect();
  if (!pane) return;
  const fit = Math.min((pane.width - 48) / (right - left), (pane.height - 48) / (bottom - top));
  // Overviews are worth seeing whole down to a smaller size than a single neighborhood.
  const readable =
    view.type === 'all' ? 0.45 : view.type === 'landscape' || view.type === 'domain' ? 0.6 : 0.68;
  const zoom = Math.min(1.05, fit >= readable ? fit : readable + 0.1);
  const subject: Placed | undefined =
    view.type === 'domain'
      ? laid.groups.get(view.id)
      : view.type === 'component'
        ? laid.nodes.get(view.id)
        : undefined;
  const axis = (size: number, low: number, high: number, middle: number | undefined) => {
    if ((high - low) * zoom <= size - 48) return size / 2 - ((low + high) / 2) * zoom;
    if (middle === undefined) return 24 - low * zoom;
    // Centered on the subject, without leaving empty space past either end of the drawing.
    const centered = size / 2 - middle * zoom;
    return Math.min(24 - low * zoom, Math.max(size - 24 - high * zoom, centered));
  };
  const x = axis(
    pane.width,
    left,
    right,
    subject ? subject.absolute.x + subject.width / 2 : undefined,
  );
  const y = axis(
    pane.height,
    top,
    bottom,
    subject ? subject.absolute.y + subject.height / 2 : undefined,
  );
  void flow.setViewport({ x, y, zoom });
}

function BoxView({ data }: NodeProps<BoxNode>) {
  const component = model.components.get(data.componentId);
  const kind = kindInfo(component?.kind ?? 'unknown');
  const technology = component?.technology;
  const tech = [technology?.language, technology?.framework, technology?.product]
    .filter(Boolean)
    .join(', ');
  const style = { '--fill': kind.fill } as CSSProperties;
  return (
    <div
      className={`c4 c4-${kind.shape}${data.muted ? ' is-muted' : ''}${data.focus ? ' is-focus' : ''}${data.dimmed ? ' is-dimmed' : ''}${data.selected ? ' is-selected' : ''}`}
      style={style}
      title={component?.purpose}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="c4-handle" />
      {kind.shape === 'cylinder' && <Cylinder />}
      {kind.shape === 'queue' && <Queue />}
      <div className="c4-text">
        <span className="c4-icon">
          <KindIcon kind={component?.kind ?? 'unknown'} size={16} />
        </span>
        <strong className="c4-name">{component?.name}</strong>
        <span className="c4-meta">
          [{kind.label}
          {tech ? `: ${tech}` : ''}]
        </span>
        {!data.muted && <span className="c4-desc">{component?.purpose}</span>}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="c4-handle"
      />
    </div>
  );
}

function Cylinder() {
  return (
    <svg className="c4-shape" viewBox="0 0 232 132" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 16 C2 6 230 6 230 16 L230 116 C230 126 2 126 2 116 Z" className="shape-body" />
      <path d="M2 16 C2 26 230 26 230 16" className="shape-line" />
    </svg>
  );
}

function Queue() {
  return (
    <svg className="c4-shape" viewBox="0 0 232 132" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M18 2 L214 2 C226 2 230 40 230 66 C230 92 226 130 214 130 L18 130 C6 130 2 92 2 66 C2 40 6 2 18 2 Z"
        className="shape-body"
      />
      <path d="M214 2 C202 2 198 40 198 66 C198 92 202 130 214 130" className="shape-line" />
    </svg>
  );
}

function DomainView({ data }: NodeProps<DomainNode>) {
  const domain = domains.find((item) => item.id === data.domainId);
  const count = [...model.components.values()].filter(
    (component) => component.domainId === data.domainId,
  ).length;
  return (
    <div
      className={`c4-domain d${domain?.slot ?? 0}${data.dimmed ? ' is-dimmed' : ''}${data.selected ? ' is-selected' : ''}`}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="c4-handle" />
      <strong className="c4-name">{domain?.name}</strong>
      <span className="c4-meta">[Domain · {count} components]</span>
      <span className="c4-desc">{domain?.description}</span>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="c4-handle"
      />
    </div>
  );
}

function BoundaryView({ data }: NodeProps<BoundaryNode>) {
  return (
    <div className={`c4-boundary s${data.slot}`}>
      <span className="c4-boundary-label">
        <strong>{data.name}</strong> <span>[Domain]</span>
      </span>
    </div>
  );
}

function RoutedView({ id, data, markerEnd }: EdgeProps<RoutedEdge>) {
  if (!data) return null;
  const label = data.label;
  return (
    <>
      <BaseEdge
        id={id}
        path={roundedPath(data.points)}
        markerEnd={markerEnd}
        className={`c4-edge is-${data.state}`}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            className={`c4-edge-label is-${data.state}`}
            style={{
              transform: `translate(${label.x}px, ${label.y}px)`,
              width: label.width,
            }}
            title={data.edge.names.join('\n')}
          >
            {label.lines.map((line, index) => (
              <span
                key={index}
                className={index === label.lines.length - 1 ? 'c4-edge-tech' : undefined}
              >
                {line}
              </span>
            ))}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

function Search({ onPick }: { onPick(id: string): void }) {
  const [text, setText] = useState('');
  const matches = text.trim()
    ? [...model.components.values()]
        .filter((component) => component.name.toLowerCase().includes(text.trim().toLowerCase()))
        .slice(0, 6)
    : [];
  return (
    <div className="search-box">
      <input
        id="search"
        className="search"
        type="search"
        placeholder="Find a component"
        aria-label="Find a component"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {matches.length > 0 && (
        <ul className="search-results">
          {matches.map((component) => (
            <li key={component.id}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(component.id);
                }}
              >
                <KindIcon kind={component.kind} size={14} /> {component.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Legend() {
  const items: [string, string][] = [
    ['service', 'Service, gateway, function or job'],
    ['data-store', 'Data store'],
    ['channel', 'Channel or broker'],
    ['web-client', 'Web client'],
    ['external-system', 'External system'],
    ['unknown', 'Not identified'],
  ];
  return (
    <details className="legend">
      <summary>Legend</summary>
      <ul>
        {items.map(([kind, label]) => (
          <li key={kind}>
            <KindIcon kind={kind} size={14} /> {label}
          </li>
        ))}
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
