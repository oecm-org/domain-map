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
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from 'react';
import { useModel } from '../../app/dataset.tsx';
import { EvidenceFlags } from '../../components/EvidenceFlags.tsx';
import { KindBadge } from '../../components/links.tsx';
import type { DerivedEdge, GraphData, GraphEdge, GraphGroup, GraphNode } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import { layoutInWorker } from './elk.ts';
import {
  edgeSummary,
  fromElk,
  initialView,
  mapLayout,
  modeFor,
  NODE_HEIGHT,
  NODE_WIDTH,
  pathThrough,
  toElk,
  type Box,
  type DiagramLayout,
  type Point,
} from './layout.ts';
import { DIAGRAM_CLASS, registerController } from './registry.ts';
import './xyflow-elk.css';

type Role = 'focus' | 'upstream' | 'downstream' | 'plain';
type EdgeState = 'normal' | 'highlighted' | 'dimmed';

type ComponentFlowNode = Node<{ node: GraphNode; role: Role; dimmed: boolean }, 'component'>;
type GroupFlowNode = Node<{ group: GraphGroup; depth: number }, 'group-box'>;
type RoutedFlowEdge = Edge<
  {
    points: Point[];
    label?: Box;
    edge?: GraphEdge;
    derived?: DerivedEdge;
    expanded: boolean;
    state: EdgeState;
  },
  'routed'
>;

interface Actions {
  select(id: string): void;
  toggle(key: string): void;
  openPair(sourceId: string, targetId: string): void;
  /** Pans to a component that received keyboard focus outside the visible area. */
  showFocused(id: string, element: HTMLElement): void;
  nameOf(id: string): string;
}

const ActionsContext = createContext<Actions | undefined>(undefined);

function useActions(): Actions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('Diagram actions are missing');
  return actions;
}

const nodeTypes = { component: ComponentNode, 'group-box': GroupNode };
const edgeTypes = { routed: RoutedEdgeView };

export default function XyflowGraph(props: GraphRendererProps) {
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
  layout: DiagramLayout;
  /** Changes with every new layout, which remounts the diagram so that it fits the view. */
  version: number;
}

let versions = 0;

function useDiagramLayout(graph: GraphData, nameOf: (id: string) => string): LayoutState {
  const [state, setState] = useState<LayoutState>({ status: 'pending' });
  useEffect(() => {
    if (modeFor(graph) === 'map') {
      setState({ status: 'ready', layout: mapLayout(graph), version: ++versions });
      return undefined;
    }
    let current = true;
    setState((previous) =>
      previous.status === 'ready' ? { status: 'pending', previous } : { status: 'pending' },
    );
    layoutInWorker(toElk(graph, nameOf)).then(
      (result) => {
        if (current)
          setState({ status: 'ready', layout: fromElk(result, graph), version: ++versions });
      },
      (error: unknown) => {
        if (current) setState({ status: 'failed', message: String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [graph, nameOf]);
  return state;
}

function Diagram({
  graph,
  expandedEdges,
  onToggleEdge,
  onSelectComponent,
  onOpenPair,
}: GraphRendererProps) {
  const { model } = useModel();
  const nameOf = useCallback((id: string) => model.components.get(id)?.name ?? id, [model]);
  const state = useDiagramLayout(graph, nameOf);
  const ready =
    state.status === 'ready' ? state : state.status === 'pending' ? state.previous : undefined;
  const [hovered, setHovered] = useState<string>();
  const container = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const focus = graph.focusId !== undefined;
  const mode = ready?.layout.mode ?? modeFor(graph);
  const [whole, setWhole] = useState(true);

  // Centers of components and edge labels, for revealing them.
  const centers = useMemo(() => {
    const map = new Map<string, Point>();
    for (const item of ready?.layout.placed ?? []) {
      if (item.type === 'component') {
        map.set(item.id, {
          x: item.absolute.x + item.width / 2,
          y: item.absolute.y + item.height / 2,
        });
      }
    }
    for (const edge of ready?.layout.edges ?? []) {
      const middle = edge.label
        ? { x: edge.label.x + edge.label.width / 2, y: edge.label.y + edge.label.height / 2 }
        : edge.points[Math.floor(edge.points.length / 2)];
      if (middle) map.set(edge.key, middle);
    }
    return map;
  }, [ready]);

  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (idOrKey) => {
        const center = centers.get(idOrKey);
        if (!center) return;
        // The diagram can be below the fold: bring it into the page view, then pan to the item.
        const box = element.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) {
          element.scrollIntoView({ block: 'center' });
        }
        void flow.setCenter(center.x, center.y, {
          zoom: Math.max(flow.getZoom(), 1),
          duration: 0,
        });
      },
    });
  }, [centers, flow]);

  // Focusing an element scrolls its nearest scrollable ancestor; the diagram pans instead.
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
      toggle: onToggleEdge,
      openPair: onOpenPair,
      nameOf,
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
    [onSelectComponent, onToggleEdge, onOpenPair, nameOf, centers, flow],
  );

  // What hovering a component highlights: its connections and the components at their ends.
  const highlight = useMemo(() => {
    if (hovered === undefined) return undefined;
    const nodes = new Set([hovered]);
    const edges = new Set<string>();
    for (const edge of graph.edges) {
      if (edge.sourceId === hovered || edge.targetId === hovered) {
        edges.add(edge.key);
        nodes.add(edge.sourceId);
        nodes.add(edge.targetId);
      }
    }
    return { nodes, edges };
  }, [hovered, graph]);

  const nodes = useMemo<(ComponentFlowNode | GroupFlowNode)[]>(
    () =>
      (ready?.layout.placed ?? []).map((item) => {
        const parent = item.parentId === undefined ? {} : { parentId: `group:${item.parentId}` };
        if (item.type === 'group') {
          return {
            id: `group:${item.id}`,
            type: 'group-box',
            position: { x: item.x, y: item.y },
            width: item.width,
            height: item.height,
            data: { group: item.group, depth: item.depth },
            className: 'xf-group-node',
            selectable: false,
            focusable: false,
            draggable: false,
            ...parent,
          };
        }
        const distance = item.node.distance;
        const role: Role =
          distance === undefined
            ? 'plain'
            : distance === 0
              ? 'focus'
              : distance < 0
                ? 'upstream'
                : 'downstream';
        return {
          id: item.id,
          type: 'component',
          position: { x: item.x, y: item.y },
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
          data: {
            node: item.node,
            role,
            dimmed: highlight !== undefined && !highlight.nodes.has(item.id),
          },
          selectable: false,
          focusable: false,
          draggable: false,
          ...parent,
        };
      }),
    [ready, highlight],
  );

  const edges = useMemo<Edge[]>(() => {
    const marker = (color: string) => ({
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color,
    });
    const ACCENT = '#1f5fbf';
    const MUTED = '#7b8496';
    if (mode === 'map') {
      // A map draws only the connections of the component under the pointer.
      return graph.edges
        .filter((edge) => highlight?.edges.has(edge.key))
        .map((edge) => ({
          id: edge.key,
          source: edge.sourceId,
          target: edge.targetId,
          type: 'straight',
          markerEnd: marker(ACCENT),
          className: 'xf-map-edge',
          focusable: false,
          selectable: false,
        }));
    }
    return (ready?.layout.edges ?? []).map((routed): RoutedFlowEdge => {
      const state: EdgeState =
        highlight === undefined
          ? 'normal'
          : highlight.edges.has(routed.key)
            ? 'highlighted'
            : 'dimmed';
      const data: RoutedFlowEdge['data'] = {
        points: routed.points,
        expanded: expandedEdges.has(routed.key),
        state,
      };
      if (routed.label) data.label = routed.label;
      if (routed.edge) data.edge = routed.edge;
      if (routed.derived) data.derived = routed.derived;
      return {
        id: routed.key,
        source: routed.sourceId,
        target: routed.targetId,
        type: 'routed',
        markerEnd: marker(state === 'highlighted' ? ACCENT : MUTED),
        data,
        focusable: false,
        selectable: false,
      };
    });
  }, [mode, graph, ready, highlight, expandedEdges]);

  if (graph.nodes.length === 0) {
    return <p className="empty">Nothing matches the current filters.</p>;
  }

  return (
    <ActionsContext.Provider value={actions}>
      {mode === 'map' && (
        <p className="xf-note">
          {graph.nodes.length.toLocaleString('en')} components are too many to draw every
          connection. Point at a component to see its connections, or open it to see its
          neighborhood.
        </p>
      )}
      <div
        ref={container}
        className={`${DIAGRAM_CLASS} ${focus ? 'xf-focus' : 'xf-overview'}`}
        aria-busy={state.status === 'pending'}
      >
        {state.status === 'pending' && (
          <p className="xf-status" role="status">
            Arranging {graph.nodes.length} components...
          </p>
        )}
        {state.status === 'failed' && (
          <p className="xf-status xf-failed" role="alert">
            The diagram could not be arranged ({state.message}). The list shows the same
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
            onInit={(instance) => {
              const box = container.current?.getBoundingClientRect();
              if (!box) return;
              const view = initialView(ready.layout, { width: box.width, height: box.height });
              void instance.setViewport({ x: view.x, y: view.y, zoom: view.zoom });
              setWhole(view.whole);
            }}
            minZoom={0.02}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            zoomOnDoubleClick={false}
            zoomOnScroll={!focus}
            preventScrolling={!focus}
            onlyRenderVisibleElements={mode === 'map'}
            onNodeMouseEnter={(_, node) => {
              if (node.type === 'component') setHovered(node.id);
            }}
            onNodeMouseLeave={() => setHovered(undefined)}
            proOptions={{ hideAttribution: true }}
          >
            <Controls showInteractive={false} position="bottom-left" />
            {(mode === 'map' || !whole) && (
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                ariaLabel="Overview of the diagram"
                nodeColor={(node) =>
                  node.type === 'group-box' ? 'rgb(31 95 191 / 12%)' : '#1f5fbf'
                }
              />
            )}
          </ReactFlow>
        )}
        {focus && <p className="xf-hint">Hold Ctrl and scroll, or pinch, to zoom.</p>}
      </div>
    </ActionsContext.Provider>
  );
}

function ComponentNode({ data }: NodeProps<ComponentFlowNode>) {
  const actions = useActions();
  const { node, role, dimmed } = data;
  return (
    <div className={`xf-node xf-${role}${dimmed ? ' is-dimmed' : ''}`} data-component-id={node.id}>
      <Handle type="target" position={Position.Left} isConnectable={false} className="xf-handle" />
      <button
        type="button"
        className="xf-node-button nodrag nopan"
        data-node-target
        title={[node.name, node.technology, node.purpose].filter(Boolean).join(' · ')}
        onClick={() => actions.select(node.id)}
        onFocus={(event: FocusEvent<HTMLButtonElement>) =>
          actions.showFocused(node.id, event.currentTarget)
        }
      >
        <span className="xf-node-name" data-node-label>
          {node.name}
        </span>
        <span className="xf-node-meta">
          <KindBadge kind={node.kind} />
          {node.technology && <span className="technology">{node.technology}</span>}
        </span>
        <EvidenceFlags flags={node.flags} />
      </button>
      <Handle type="source" position={Position.Right} isConnectable={false} className="xf-handle" />
    </div>
  );
}

function GroupNode({ data }: NodeProps<GroupFlowNode>) {
  const { group, depth } = data;
  return (
    <section
      className={`xf-group xf-group-${group.kind} xf-depth-${Math.min(depth, 4)}`}
      aria-label={group.name}
    >
      <h3 className="xf-group-title">
        {group.name} {group.detail && <span className="group-detail">{group.detail}</span>}
      </h3>
    </section>
  );
}

function RoutedEdgeView({ id, data, markerEnd }: EdgeProps<RoutedFlowEdge>) {
  if (!data) return null;
  return (
    <>
      <BaseEdge
        id={id}
        path={pathThrough(data.points)}
        markerEnd={markerEnd}
        className={`xf-edge is-${data.state}${data.derived ? ' is-derived' : ''}`}
      />
      {data.label && (
        <EdgeLabelRenderer>
          {data.edge ? (
            <EdgeLabel
              edge={data.edge}
              box={data.label}
              expanded={data.expanded}
              state={data.state}
            />
          ) : data.derived ? (
            <DerivedLabel derived={data.derived} box={data.label} state={data.state} />
          ) : null}
        </EdgeLabelRenderer>
      )}
    </>
  );
}

function EdgeLabel({
  edge,
  box,
  expanded,
  state,
}: {
  edge: GraphEdge;
  box: Box;
  expanded: boolean;
  state: EdgeState;
}) {
  const actions = useActions();
  const { model } = useModel();
  const count = edge.interactionIds.length;
  return (
    <div
      className={`xf-edge-label nodrag nopan is-${state}${expanded ? ' is-expanded' : ''}`}
      style={{ transform: `translate(${box.x}px, ${box.y}px)`, minWidth: box.width }}
      data-edge-key={edge.key}
      data-source-id={edge.sourceId}
      data-target-id={edge.targetId}
      data-interaction-count={count}
    >
      <button
        type="button"
        className="xf-toggle"
        data-edge-toggle
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${count} interaction${count === 1 ? '' : 's'} from ${actions.nameOf(edge.sourceId)} to ${actions.nameOf(edge.targetId)}`}
        onClick={() => actions.toggle(edge.key)}
      >
        <span aria-hidden="true">{expanded ? '▾' : '▸'}</span> {edgeSummary(edge)}
      </button>
      {expanded && (
        <div className="xf-interactions">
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
      )}
    </div>
  );
}

function DerivedLabel({
  derived,
  box,
  state,
}: {
  derived: DerivedEdge;
  box: Box;
  state: EdgeState;
}) {
  const actions = useActions();
  return (
    <div
      className={`xf-edge-label xf-derived-label nodrag nopan is-${state}`}
      style={{ transform: `translate(${box.x}px, ${box.y}px)`, minWidth: box.width }}
      data-edge-key={derived.key}
      title="Derived from two interactions through a channel"
    >
      via {actions.nameOf(derived.channelId)}
    </div>
  );
}
