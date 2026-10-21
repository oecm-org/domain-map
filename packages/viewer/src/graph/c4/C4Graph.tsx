import {
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
} from 'react';
import { useModel } from '../../app/dataset.tsx';
import { navigate, routeHash, useRoute } from '../../app/router.ts';
import { PairLink } from '../../components/links.tsx';
import { layoutInWorker } from '../../diagram/elk.ts';
import { kindInfo, KindIcon } from '../../diagram/kinds.tsx';
import { boundsOf, roundedPath, type Point } from '../../diagram/paths.ts';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import '../../diagram/diagram.css';
import type { GraphEdge } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import './c4.css';
import { layoutC4, layoutMode, type EdgeLabel, type Laid, type Placed } from './layout.ts';
import { buildC4View, type C4Edge, type C4Level, type C4Node, type C4View } from './views.ts';
import { Bubble } from '../../diagram/Bubble.tsx';

type BoxNode = Node<{ node: C4Node; focus: boolean; dimmed: boolean }, 'box'>;
type DomainNode = Node<{ node: C4Node; dimmed: boolean }, 'domain'>;
type BoundaryNode = Node<
  { name: string; detail?: string; kind: string; slot: number; depth: number },
  'boundary'
>;
type RoutedEdge = Edge<
  { edge: C4Edge; points: Point[]; label?: EdgeLabel; state: EdgeState; expanded: boolean },
  'routed'
>;
type EdgeState = 'normal' | 'lit' | 'dim';

interface Actions {
  select(id: string): void;
  openDomain(id: string): void;
  toggle(key: string): void;
  openPair(sourceId: string, targetId: string): void;
  /** Pans to a box that received keyboard focus outside the visible area. */
  showFocused(id: string, element: HTMLElement): void;
  hover(id: string | undefined): void;
  nameOf(id: string): string;
}

const ActionsContext = createContext<Actions | undefined>(undefined);

function useActions(): Actions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('Diagram actions are missing');
  return actions;
}

const nodeTypes = { box: BoxView, domain: DomainView, boundary: BoundaryView };
const edgeTypes = { routed: RoutedView };

export default function C4Graph(props: GraphRendererProps) {
  return (
    <ReactFlowProvider>
      <Diagram {...props} />
    </ReactFlowProvider>
  );
}

type LayoutState =
  { status: 'pending'; previous?: Ready } | Ready | { status: 'failed'; message: string };

interface Ready {
  status: 'ready';
  view: C4View;
  laid: Laid;
  /** Changes with every new layout, which remounts the drawing so that it fits the view. */
  version: number;
}

let versions = 0;

function useLayout(view: C4View): LayoutState {
  const [state, setState] = useState<LayoutState>({ status: 'pending' });
  useEffect(() => {
    let current = true;
    setState((previous) =>
      previous.status === 'ready' ? { status: 'pending', previous } : { status: 'pending' },
    );
    layoutC4(view, layoutInWorker).then(
      (laid) => {
        if (current) setState({ status: 'ready', view, laid, version: ++versions });
      },
      (error: unknown) => {
        if (current) setState({ status: 'failed', message: String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [view]);
  return state;
}

function Diagram({
  graph,
  context,
  expandedEdges,
  onToggleEdge,
  onSelectComponent,
  onOpenPair,
  state: rendererState,
  onStateChange,
}: GraphRendererProps) {
  const { model } = useModel();
  const route = useRoute();
  const level: C4Level = rendererState['level'] === 'landscape' ? 'landscape' : 'all';
  const view = useMemo(() => buildC4View(graph, context, level), [graph, context, level]);
  const layout = useLayout(view);
  const ready =
    layout.status === 'ready' ? layout : layout.status === 'pending' ? layout.previous : undefined;
  const [hovered, setHovered] = useState<string>();
  const container = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const focus = graph.focusId !== undefined;
  const grid = (ready ? ready.laid.mode : layoutMode(view)) === 'grid';

  // Centers of boxes and edge labels, for revealing them.
  const centers = useMemo(() => {
    const map = new Map<string, Point>();
    for (const item of ready?.laid.nodes.values() ?? [])
      map.set(item.id, {
        x: item.absolute.x + item.width / 2,
        y: item.absolute.y + item.height / 2,
      });
    for (const edge of ready?.laid.edges.values() ?? []) {
      const middle = edge.label
        ? { x: edge.label.x + edge.label.width / 2, y: edge.label.y + edge.label.height / 2 }
        : edge.points[Math.floor(edge.points.length / 2)];
      if (middle) map.set(edge.id, middle);
    }
    return map;
  }, [ready]);

  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (key) => {
        const center = centers.get(key);
        if (!center) return;
        // The diagram can be below the fold: bring it into the page view, then pan to the item.
        const box = element.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight)
          element.scrollIntoView({ block: 'center' });
        void flow.setCenter(center.x, center.y, { zoom: Math.max(flow.getZoom(), 1), duration: 0 });
      },
    });
  }, [centers, flow]);

  // Focusing a box scrolls its nearest scrollable ancestor; the diagram pans instead.
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    const reset = (event: Event) => {
      const target = event.target as HTMLElement;
      if (target.scrollTop !== 0 || target.scrollLeft !== 0) target.scrollTo(0, 0);
    };
    element.addEventListener('scroll', reset, true);
    return () => element.removeEventListener('scroll', reset, true);
  }, []);

  const actions = useMemo<Actions>(
    () => ({
      select: onSelectComponent,
      openDomain: (id) => navigate(routeHash(route, { domain: id, 'c4.level': undefined })),
      toggle: onToggleEdge,
      openPair: onOpenPair,
      hover: setHovered,
      nameOf: (id) =>
        id.startsWith('domain:')
          ? (model.domains.get(id.slice('domain:'.length))?.name ?? id)
          : (model.components.get(id)?.name ?? id),
      showFocused: (id, element) => {
        const box = element.getBoundingClientRect();
        const area = container.current?.getBoundingClientRect();
        const center = centers.get(id);
        if (!area || !center) return;
        const visible =
          box.left >= area.left &&
          box.right <= area.right &&
          box.top >= area.top &&
          box.bottom <= area.bottom;
        if (!visible)
          void flow.setCenter(center.x, center.y, { zoom: flow.getZoom(), duration: 150 });
      },
    }),
    [onSelectComponent, onToggleEdge, onOpenPair, model, route, centers, flow],
  );

  // What hovering a box lights: its relationships and the boxes at their ends. Everything in a
  // context view touches its component, so lighting the component itself says nothing.
  const lit = useMemo(() => {
    const shown = ready?.view;
    if (hovered === undefined || !shown || hovered === shown.subject) return undefined;
    const nodes = new Set([hovered]);
    const edges = new Set<string>();
    for (const edge of shown.edges) {
      if (edge.source === hovered || edge.target === hovered) {
        edges.add(edge.id);
        nodes.add(edge.source);
        nodes.add(edge.target);
      }
    }
    return { nodes, edges };
  }, [hovered, ready]);

  const nodes = useMemo<Node[]>(() => {
    if (!ready) return [];
    const result: Node[] = [];
    for (const placed of ready.laid.groups.values()) {
      const group = ready.view.groups.find((item) => item.id === placed.id);
      if (!group) continue;
      result.push({
        id: `group:${group.id}`,
        type: 'boundary',
        position: { x: placed.x, y: placed.y },
        width: placed.width,
        height: placed.height,
        data: {
          name: group.name,
          ...(group.detail !== undefined ? { detail: group.detail } : {}),
          kind: group.kind === 'domain' ? 'Domain' : 'Deployment',
          slot: group.slot,
          depth: placed.depth ?? 0,
        },
        selectable: false,
        focusable: false,
        draggable: false,
        className: 'c4-boundary-node',
        // Boundaries let the pointer through, so that the drawing can be panned over them.
        style: { pointerEvents: 'none' },
        ...(placed.parentId !== undefined ? { parentId: `group:${placed.parentId}` } : {}),
      } satisfies BoundaryNode);
    }
    for (const node of ready.view.nodes) {
      const placed = ready.laid.nodes.get(node.id);
      if (!placed) continue;
      const common = {
        id: node.id,
        position: { x: placed.x, y: placed.y },
        width: placed.width,
        height: placed.height,
        selectable: false,
        focusable: false,
        draggable: false,
        ...(placed.parentId !== undefined ? { parentId: `group:${placed.parentId}` } : {}),
      };
      const dimmed = lit !== undefined && !lit.nodes.has(node.id);
      if (node.type === 'domain') {
        result.push({ ...common, type: 'domain', data: { node, dimmed } } satisfies DomainNode);
      } else {
        result.push({
          ...common,
          type: 'box',
          data: { node, focus: node.side === 'center' || node.id === graph.focusId, dimmed },
        } satisfies BoxNode);
      }
    }
    return result;
  }, [ready, lit, graph.focusId]);

  const edges = useMemo<Edge[]>(() => {
    if (!ready) return [];
    const marker = (state: EdgeState) => ({
      type: MarkerType.ArrowClosed,
      width: 14,
      height: 14,
      color: state === 'lit' ? 'var(--accent)' : 'var(--muted)',
    });
    if (ready.laid.mode === 'grid') {
      // A large graph draws only the relationships of the box under the pointer.
      return ready.view.edges
        .filter((edge) => lit?.edges.has(edge.id))
        .map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'straight',
          markerEnd: marker('lit'),
          className: 'c4-grid-edge',
          focusable: false,
          selectable: false,
        }));
    }
    return ready.view.edges.flatMap((edge): RoutedEdge[] => {
      const routed = ready.laid.edges.get(edge.id);
      if (!routed) return [];
      const state: EdgeState =
        lit === undefined ? 'normal' : lit.edges.has(edge.id) ? 'lit' : 'dim';
      return [
        {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'routed',
          markerEnd: marker(state),
          data: {
            edge,
            points: routed.points,
            ...(routed.label ? { label: routed.label } : {}),
            state,
            expanded: expandedEdges.has(edge.id),
          },
          focusable: false,
          selectable: false,
        },
      ];
    });
  }, [ready, lit, expandedEdges]);

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

  const domainId = view.kind === 'domain' ? view.subject : undefined;
  return (
    <ActionsContext.Provider value={actions}>
      {graph.focusId === undefined && graph.perspective === 'logical' && (
        <div className="dm-toolbar">
          {domainId === undefined ? (
            <nav className="segmented" aria-label="Level of detail">
              <button
                type="button"
                aria-pressed={level === 'all'}
                onClick={() => onStateChange({})}
              >
                All components
              </button>
              <button
                type="button"
                aria-pressed={level === 'landscape'}
                onClick={() => onStateChange({ level: 'landscape' })}
              >
                Landscape (one box per domain)
              </button>
            </nav>
          ) : (
            <p className="dm-note">
              {model.domains.get(domainId)?.name ?? domainId}, with what calls it and what it calls
              outside, drawn smaller.{' '}
              <a href={routeHash(route, { domain: undefined })}>Show all domains</a>
            </p>
          )}
          <Legend />
        </div>
      )}
      {grid && (
        <p className="dm-note">
          {graph.nodes.length.toLocaleString('en')} components are too many to draw every
          relationship. Point at a component to see its relationships, or open it to see its
          neighborhood.
        </p>
      )}
      <div
        ref={container}
        className={`${DIAGRAM_CLASS} c4-diagram${focus ? ' dm-focus' : ''}`}
        aria-busy={layout.status === 'pending'}
        aria-label="C4 chart"
        role="group"
      >
        {layout.status === 'pending' && (
          <p className="dm-status" role="status">
            Arranging {graph.nodes.length} components...
          </p>
        )}
        {layout.status === 'failed' && (
          <p className="dm-status dm-failed" role="alert">
            The chart could not be arranged ({layout.message}).{' '}
            <a href={routeHash(route, { graph: 'list' })}>Show the list</a>, which has the same
            information.
          </p>
        )}
        {ready && (
          <ReactFlow
            key={ready.version}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onInit={(instance) => initialView(instance, ready, container.current)}
            minZoom={0.05}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            zoomOnDoubleClick={false}
            zoomOnScroll={!focus}
            preventScrolling={!focus}
            // The chart listens to keys only on its own elements, never on the document.
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            panActivationKeyCode={null}
            zoomActivationKeyCode={null}
            onlyRenderVisibleElements={ready.laid.mode === 'grid'}
            // Hover handlers also give the boxes pointer events, which their buttons need.
            onNodeMouseEnter={(_, node) => {
              if (node.type !== 'boundary') setHovered(node.id);
            }}
            onNodeMouseLeave={() => setHovered(undefined)}
            proOptions={{ hideAttribution: true }}
          >
            <Controls showInteractive={false} position="bottom-left" />
            {(grid || ready.laid.nodes.size > 24) && (
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                ariaLabel="Where you are in the chart"
                nodeColor={(node) =>
                  node.type === 'boundary' ? 'rgb(31 95 191 / 12%)' : 'var(--box-container)'
                }
              />
            )}
          </ReactFlow>
        )}
        {focus && <p className="dm-hint">Hold Ctrl and scroll, or pinch, to zoom.</p>}
      </div>
    </ActionsContext.Provider>
  );
}

/**
 * Fits the drawing when its text stays readable. Otherwise it starts readable, centered on the
 * view's subject (the domain or the component), or at the top left of an overview.
 */
function initialView(flow: ReactFlowInstance, ready: Ready, element: HTMLElement | null) {
  const pane = element?.getBoundingClientRect();
  if (!pane) return;
  const boxes: Placed[] = [...ready.laid.nodes.values(), ...ready.laid.groups.values()];
  if (boxes.length === 0) return;
  const bounds = boundsOf(boxes.map((box) => ({ ...box, ...box.absolute })));
  const fit = Math.min((pane.width - 48) / bounds.width, (pane.height - 48) / bounds.height);
  const { kind, subject } = ready.view;
  // Overviews are worth seeing whole down to a smaller size than a single neighborhood.
  const readable = kind === 'overview' ? 0.45 : kind === 'context' ? 0.68 : 0.6;
  const zoom = Math.min(1.05, fit >= readable ? fit : readable + 0.1);
  const placed =
    subject === undefined
      ? undefined
      : kind === 'domain'
        ? ready.laid.groups.get(subject)
        : ready.laid.nodes.get(subject);
  const axis = (size: number, low: number, high: number, middle: number | undefined) => {
    if ((high - low) * zoom <= size - 48) return size / 2 - ((low + high) / 2) * zoom;
    if (middle === undefined) return 24 - low * zoom;
    // Centered on the subject, without leaving empty space past either end of the drawing.
    const centered = size / 2 - middle * zoom;
    return Math.min(24 - low * zoom, Math.max(size - 24 - high * zoom, centered));
  };
  const x = axis(
    pane.width,
    bounds.x,
    bounds.x + bounds.width,
    placed ? placed.absolute.x + placed.width / 2 : undefined,
  );
  const y = axis(
    pane.height,
    bounds.y,
    bounds.y + bounds.height,
    placed ? placed.absolute.y + placed.height / 2 : undefined,
  );
  void flow.setViewport({ x, y, zoom });
}

function BoxView({ data }: NodeProps<BoxNode>) {
  const actions = useActions();
  const { node: item, focus, dimmed } = data;
  const node = item.node;
  if (!node) return null;
  const kind = kindInfo(node.kind);
  const style = { '--c4-fill': kind.fill } as CSSProperties;
  const classes = [
    'c4-box',
    `c4-${kind.shape}`,
    item.muted ? 'is-muted' : '',
    focus ? 'is-focus' : '',
    dimmed ? 'is-dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes} style={style} data-component-id={node.id}>
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      {kind.shape === 'cylinder' && <Cylinder />}
      {kind.shape === 'queue' && <Queue />}
      <button
        type="button"
        className="c4-box-button nodrag nopan"
        data-node-target
        title={node.purpose || undefined}
        onClick={() => actions.select(node.id)}
        onFocus={(event: FocusEvent<HTMLButtonElement>) => {
          actions.hover(node.id);
          actions.showFocused(node.id, event.currentTarget);
        }}
        onBlur={() => actions.hover(undefined)}
      >
        <span className="c4-icon">
          <KindIcon kind={node.kind} size={16} />
        </span>
        <strong className="c4-name" data-node-label>
          {node.name}
        </strong>
        <span className="c4-meta">
          [{kind.label}
          {node.technology ? `: ${node.technology}` : ''}]
        </span>
        {!item.muted && node.purpose && <span className="c4-desc">{node.purpose}</span>}
      </button>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}

function Cylinder() {
  return (
    <svg className="c4-shape" viewBox="0 0 232 132" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 16 C2 6 230 6 230 16 L230 116 C230 126 2 126 2 116 Z" className="c4-shape-body" />
      <path d="M2 16 C2 26 230 26 230 16" className="c4-shape-line" />
    </svg>
  );
}

function Queue() {
  return (
    <svg className="c4-shape" viewBox="0 0 232 132" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M18 2 L214 2 C226 2 230 40 230 66 C230 92 226 130 214 130 L18 130 C6 130 2 92 2 66 C2 40 6 2 18 2 Z"
        className="c4-shape-body"
      />
      <path d="M214 2 C202 2 198 40 198 66 C198 92 202 130 214 130" className="c4-shape-line" />
    </svg>
  );
}

function DomainView({ data }: NodeProps<DomainNode>) {
  const actions = useActions();
  const domain = data.node.domain;
  if (!domain) return null;
  return (
    <div className={`c4-domain c4-slot-${domain.slot}${data.dimmed ? ' is-dimmed' : ''}`}>
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="c4-box-button nodrag nopan"
        title={`Open ${domain.name}`}
        onClick={() => actions.openDomain(domain.id)}
      >
        <strong className="c4-name">{domain.name}</strong>
        <span className="c4-meta">
          [Domain · {domain.members} component{domain.members === 1 ? '' : 's'}]
        </span>
        {domain.description && <span className="c4-desc">{domain.description}</span>}
      </button>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}

function BoundaryView({ data }: NodeProps<BoundaryNode>) {
  return (
    <div className={`c4-boundary c4-slot-${data.slot} c4-depth-${Math.min(data.depth, 3)}`}>
      <span className="c4-boundary-label">
        <strong>{data.name}</strong> <span>[{data.detail ?? data.kind}]</span>
      </span>
    </div>
  );
}

function RoutedView({ id, data, markerEnd }: EdgeProps<RoutedEdge>) {
  if (!data) return null;
  const { edge, label, state, expanded } = data;
  return (
    <>
      <BaseEdge
        id={id}
        path={roundedPath(data.points)}
        markerEnd={markerEnd}
        className={`c4-edge is-${state}${edge.derived ? ' is-derived' : ''}`}
      />
      {label && (
        <EdgeLabelRenderer>
          <RelationshipLabel edge={edge} label={label} state={state} expanded={expanded} />
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/**
 * The label of a relationship: what happens and how. A component edge expands into its
 * interactions, an edge between domains into the component edges behind it.
 */
function RelationshipLabel({
  edge,
  label,
  state,
  expanded,
}: {
  edge: C4Edge;
  label: EdgeLabel;
  state: EdgeState;
  expanded: boolean;
}) {
  const actions = useActions();
  const style = { transform: `translate(${label.x}px, ${label.y}px)`, minWidth: label.width };
  const lines = label.lines.map((line, index) => (
    <span key={index} className={index === label.lines.length - 1 ? 'c4-edge-tech' : undefined}>
      {line}
    </span>
  ));
  if (edge.derived) {
    return (
      <div
        className={`c4-edge-label is-${state} is-derived nodrag nopan`}
        style={style}
        data-edge-key={edge.id}
        title="Derived from two interactions through a channel"
      >
        {lines}
      </div>
    );
  }
  const count = edge.edge?.interactionIds.length ?? edge.names.length;
  const between = `from ${actions.nameOf(edge.source)} to ${actions.nameOf(edge.target)}`;
  return (
    <div
      className={`c4-edge-label is-${state}${expanded ? ' is-expanded' : ''} nodrag nopan`}
      style={style}
      data-edge-key={edge.id}
      {...(edge.edge
        ? {
            'data-source-id': edge.edge.sourceId,
            'data-target-id': edge.edge.targetId,
            'data-interaction-count': edge.edge.interactionIds.length,
          }
        : {})}
    >
      <button
        type="button"
        className="c4-edge-toggle"
        data-edge-toggle
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${count} interaction${count === 1 ? '' : 's'} ${between}`}
        onClick={() => actions.toggle(edge.id)}
      >
        <span className="c4-edge-marker" aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
        <span className="c4-edge-lines">{lines}</span>
      </button>
      {expanded && edge.edge && <Interactions edge={edge.edge} />}
      {expanded && edge.members && (
        <div className="dm-interactions">
          <ul>
            {edge.members.map((member) => (
              <li key={member.key}>
                <PairLink first={member.sourceId} second={member.targetId}>
                  {actions.nameOf(member.sourceId)} → {actions.nameOf(member.targetId)}
                </PairLink>{' '}
                <span className="pattern">
                  {member.interactionIds.length} interaction
                  {member.interactionIds.length === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Interactions({ edge }: { edge: GraphEdge }) {
  const actions = useActions();
  const { model } = useModel();
  return (
    <div className="dm-interactions">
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
        onClick={() => actions.openPair(edge.sourceId, edge.targetId)}
      >
        details
      </button>
    </div>
  );
}

function Legend() {
  const items: [string, string][] = [
    ['service', 'Service, gateway, function or job'],
    ['data-store', 'Data store or cache'],
    ['channel', 'Channel or broker'],
    ['web-client', 'Web or mobile client'],
    ['external-system', 'External system'],
    ['unknown', 'Not identified'],
  ];
  return (
    <Bubble label="Legend" className="c4-legend">
      <ul>
        {items.map(([kind, label]) => (
          <li key={kind}>
            <KindIcon kind={kind} size={14} /> {label}
          </li>
        ))}
        <li>Dashed arrows: relationships, labeled with what happens and how</li>
      </ul>
    </Bubble>
  );
}
