import type { EvidenceFlag } from '@domain-map/core';
import cytoscape, { type Core, type ElementDefinition, type NodeSingular } from 'cytoscape';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useModel } from '../../app/dataset.tsx';
import type { GraphData, GraphEdge, GraphNode } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import './cytoscape.css';
import { layoutInWorker } from './elk.ts';
import {
  centersFromElk,
  drawnGroups,
  edgeSummary,
  mapLayout,
  mapGroupOf,
  mapGroups,
  modeFor,
  NODE_HEIGHT,
  NODE_WIDTH,
  routesFromElk,
  segmentsFor,
  toElk,
  type DiagramMode,
  type GroupBox,
  type Point,
} from './layout.ts';
import { DIAGRAM_CLASS, registerDiagram } from './registry.ts';

/** Colors of the viewer's theme; a canvas cannot read CSS variables. */
const COLOR = {
  text: '#1d2433',
  muted: '#5b6577',
  surface: '#ffffff',
  border: '#c3cad6',
  edge: '#7b8496',
  accent: '#1f5fbf',
  accentSoft: '#e6eefb',
  warning: '#8a5a00',
};
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const READABLE_ZOOM = 0.7;
const MARGIN = 16;

const FLAGS: Partial<Record<EvidenceFlag, string>> = {
  unresolved: 'unresolved',
  outdated: 'outdated',
  contradicted: 'contradicted',
  inferred: 'inferred',
  asserted: 'asserted',
};

type LayoutState =
  | { status: 'pending' }
  | {
      status: 'ready';
      graph: GraphData;
      mode: DiagramMode;
      centers: Map<string, Point>;
      routes: Map<string, Point[]>;
      boxes: Map<string, GroupBox>;
    }
  | { status: 'failed'; message: string };

interface Overlay {
  edge: GraphEdge;
  position: Point;
}

export default function CytoscapeGraph(props: GraphRendererProps) {
  const { graph, expandedEdges } = props;
  const { model } = useModel();
  const nameOf = useCallback((id: string) => model.components.get(id)?.name ?? id, [model]);
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const actions = useRef(props);
  actions.current = props;
  const [state, setState] = useState<LayoutState>({ status: 'pending' });
  const [cy, setCy] = useState<Core>();
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const focus = graph.focusId !== undefined;
  const mode = modeFor(graph);
  const edgesByKey = useMemo(() => new Map(graph.edges.map((edge) => [edge.key, edge])), [graph]);

  // Positions: ELK in a worker for a full layout, a packed map for large graphs.
  useEffect(() => {
    if (mode === 'map') {
      const map = mapLayout(graph);
      setState({ status: 'ready', graph, mode, ...map, routes: new Map() });
      return undefined;
    }
    let current = true;
    setState({ status: 'pending' });
    layoutInWorker(toElk(graph)).then(
      (result) => {
        if (current) {
          setState({
            status: 'ready',
            graph,
            mode,
            centers: centersFromElk(result),
            routes: routesFromElk(result),
            boxes: new Map(),
          });
        }
      },
      (error: unknown) => {
        if (current) setState({ status: 'failed', message: String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [graph, mode]);

  // The Cytoscape instance, created for every new layout.
  useEffect(() => {
    const container = host.current;
    const outer = frame.current;
    if (state.status !== 'ready' || !container || !outer) return undefined;
    preventStyleElement();
    const instance = cytoscape({
      container,
      elements: elementsFor(state, nameOf),
      style: stylesheet(state.mode),
      layout: { name: 'preset' },
      minZoom: 0.02,
      maxZoom: 2.5,
      boxSelectionEnabled: false,
      autoungrabify: true,
      autounselectify: true,
      // In a neighborhood the page keeps the mouse wheel; Ctrl with the wheel zooms.
      userZoomingEnabled: state.graph.focusId === undefined,
      hideEdgesOnViewport: state.mode === 'map',
      textureOnViewport: state.mode === 'map',
      // Large maps draw with Cytoscape's WebGL renderer (experimental in Cytoscape 3.3x).
      webgl: state.mode === 'map',
    });
    initialView(instance, state.mode, container);

    instance.on('tap', 'node.component', (event) =>
      actions.current.onSelectComponent(event.target.id()),
    );
    instance.on('tap', 'edge.aggregate', (event) =>
      actions.current.onToggleEdge(event.target.id()),
    );
    instance.on('mouseover', 'node.component', (event) => {
      highlight(instance, event.target as NodeSingular);
      container.style.cursor = 'pointer';
    });
    instance.on('mouseout', 'node.component', () => {
      instance.elements().removeClass('dimmed highlighted');
      container.style.cursor = '';
    });
    instance.on('mouseover', 'edge.aggregate', () => {
      container.style.cursor = 'pointer';
    });
    instance.on('mouseout', 'edge.aggregate', () => {
      container.style.cursor = '';
    });

    const zoomWithCtrl = (event: WheelEvent) => {
      if (!event.ctrlKey || instance.userZoomingEnabled()) return;
      event.preventDefault();
      const box = container.getBoundingClientRect();
      instance.zoom({
        level: instance.zoom() * (event.deltaY < 0 ? 1.15 : 1 / 1.15),
        renderedPosition: { x: event.clientX - box.left, y: event.clientY - box.top },
      });
    };
    container.addEventListener('wheel', zoomWithCtrl, { passive: false });

    // workaround: Cytoscape keeps the canvas position until the page scrolls or resizes,
    // but the page can also move the diagram, for example when a list above it grows.
    const refreshPosition = () => instance.resize();
    container.addEventListener('pointerenter', refreshPosition);
    container.addEventListener('pointerdown', refreshPosition, true);

    const unregister = registerDiagram(outer, {
      cy: instance,
      container,
      reveal: (idOrKey) => {
        const element = instance.getElementById(idOrKey);
        if (element.empty()) return;
        const box = outer.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) {
          outer.scrollIntoView({ block: 'center' });
          // Cytoscape keeps the canvas position until the scroll event arrives; a click
          // right after revealing must already use the new position.
          instance.resize();
        }
        instance.zoom(Math.max(instance.zoom(), 1));
        instance.center(element);
      },
    });
    setCy(instance);
    return () => {
      unregister();
      container.removeEventListener('wheel', zoomWithCtrl);
      container.removeEventListener('pointerenter', refreshPosition);
      container.removeEventListener('pointerdown', refreshPosition, true);
      instance.destroy();
      setCy(undefined);
    };
  }, [state, nameOf]);

  // Expanded edges: a marked label, and the list of interactions beside it.
  useEffect(() => {
    if (!cy) return undefined;
    cy.batch(() => {
      cy.edges('.aggregate').forEach((edge) => {
        const open = expandedEdges.has(edge.id());
        edge.data('expanded', open);
        edge.data('label', `${open ? '▾' : '▸'} ${String(edge.data('summary'))}`);
        if (open) edge.addClass('expanded');
        else edge.removeClass('expanded');
      });
    });
    let request = 0;
    const place = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() =>
        setOverlays(
          [...expandedEdges].flatMap((key) => {
            const element = cy.getElementById(key);
            const edge = edgesByKey.get(key);
            if (element.empty() || !edge || !element.isEdge()) return [];
            return [{ edge, position: element.renderedMidpoint() }];
          }),
        ),
      );
    };
    place();
    cy.on('viewport resize', place);
    return () => {
      cancelAnimationFrame(request);
      cy.off('viewport resize', place);
    };
  }, [cy, expandedEdges, edgesByKey]);

  const zoomBy = (factor: number) => {
    if (!cy || !host.current) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: host.current.clientWidth / 2, y: host.current.clientHeight / 2 },
    });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!cy) return;
    const step = 60;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: step, y: 0 },
      ArrowRight: { x: -step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    };
    const move = moves[event.key];
    if (move) cy.panBy(move);
    else if (event.key === '+' || event.key === '=') zoomBy(1.2);
    else if (event.key === '-') zoomBy(1 / 1.2);
    else if (event.key === '0') cy.fit(undefined, MARGIN);
    else return;
    event.preventDefault();
  };

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

  return (
    <>
      {mode === 'map' && (
        <p className="cy-note">
          {graph.nodes.length.toLocaleString('en')} components are too many to draw every
          connection. Point at a component to see its connections, or open it to see its
          neighborhood.
        </p>
      )}
      <div ref={frame} className={`${DIAGRAM_CLASS} ${focus ? 'cy-focus' : 'cy-overview'}`}>
        <div
          ref={host}
          className="cy-canvas"
          tabIndex={0}
          role="application"
          aria-label={`Diagram of ${graph.nodes.length} components. Arrow keys move it, plus and minus zoom. The list view shows the same information as text.`}
          onKeyDown={onKeyDown}
        />
        <div className="cy-overlays">
          {overlays.map(({ edge, position }) => (
            <InteractionList
              key={edge.key}
              edge={edge}
              position={position}
              nameOf={nameOf}
              onClose={() => actions.current.onToggleEdge(edge.key)}
              onOpenPair={() => actions.current.onOpenPair(edge.sourceId, edge.targetId)}
            />
          ))}
        </div>
        <div className="cy-controls" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.2)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
            −
          </button>
          <button
            type="button"
            aria-label="Show everything"
            onClick={() => cy?.fit(undefined, MARGIN)}
          >
            ⤢
          </button>
        </div>
        {state.status === 'pending' && (
          <p className="cy-status" role="status">
            Arranging {graph.nodes.length} components...
          </p>
        )}
        {state.status === 'failed' && (
          <p className="cy-status cy-failed" role="alert">
            The diagram could not be arranged ({state.message}). The list shows the same
            information.
          </p>
        )}
        {focus && <p className="cy-hint">Hold Ctrl and scroll, or pinch, to zoom.</p>}
      </div>
    </>
  );
}

function InteractionList({
  edge,
  position,
  nameOf,
  onClose,
  onOpenPair,
}: {
  edge: GraphEdge;
  position: Point;
  nameOf: (id: string) => string;
  onClose(): void;
  onOpenPair(): void;
}) {
  const { model } = useModel();
  return (
    <div
      className="cy-interactions"
      style={{
        transform: `translate(${Math.round(position.x - 16)}px, ${Math.round(position.y + 14)}px)`,
      }}
      role="group"
      aria-label={`Interactions from ${nameOf(edge.sourceId)} to ${nameOf(edge.targetId)}`}
    >
      <ul>
        {edge.interactionIds.map((id) => {
          const interaction = model.interactions.get(id);
          if (!interaction) return null;
          return (
            <li key={id}>
              <span className="interaction-name">{interaction.name ?? id}</span>{' '}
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
      <p className="actions">
        <button type="button" className="link-button small" onClick={onOpenPair}>
          details
        </button>{' '}
        <button type="button" className="link-button small" onClick={onClose}>
          collapse
        </button>
      </p>
    </div>
  );
}

/**
 * workaround: Cytoscape adds a style element with one rule unless an element with this ID
 * exists. The Content Security Policy blocks such elements, and the rule is not needed:
 * the viewer's own styles position the container.
 */
function preventStyleElement() {
  const id = '__________cytoscape_stylesheet';
  if (document.getElementById(id)) return;
  const marker = document.createElement('meta');
  marker.id = id;
  document.head.append(marker);
}

/** Dims everything but a component, its connections and the components at their ends. */
function highlight(cy: Core, node: NodeSingular) {
  cy.batch(() => {
    cy.elements().addClass('dimmed');
    const edges = node.connectedEdges();
    edges.removeClass('dimmed').addClass('highlighted');
    edges.connectedNodes().removeClass('dimmed');
    node.removeClass('dimmed');
    node.ancestors().removeClass('dimmed');
    edges.connectedNodes().ancestors().removeClass('dimmed');
  });
}

/**
 * A full layout is shown whole when its text stays readable; otherwise it starts on the
 * left at a readable size, since the flow reads from left to right. Maps are shown whole.
 */
function initialView(cy: Core, mode: DiagramMode, host: HTMLElement) {
  cy.fit(undefined, MARGIN);
  const fitted = cy.zoom();
  if (mode === 'map') return;
  if (fitted >= READABLE_ZOOM) {
    if (fitted > 1) {
      cy.zoom(1);
      cy.center();
    }
    return;
  }
  const box = cy.elements().boundingBox();
  const height = host.clientHeight - MARGIN * 2;
  const zoom = Math.min(1, Math.max(fitted, Math.min(READABLE_ZOOM, height / box.h)));
  cy.zoom(zoom);
  cy.pan({
    x: MARGIN - box.x1 * zoom,
    y:
      box.h * zoom <= height
        ? (host.clientHeight - box.h * zoom) / 2 - box.y1 * zoom
        : MARGIN - box.y1 * zoom,
  });
}

function nodeLabel(node: GraphNode): string {
  const meta = [node.kind, node.technology].filter(Boolean).join(' · ');
  const flags = node.flags.flatMap((flag) => FLAGS[flag] ?? []).join(', ');
  return [shorten(node.name, 28), shorten(meta, 32), flags ? `! ${flags}` : '']
    .filter(Boolean)
    .join('\n');
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function elementsFor(
  state: Extract<LayoutState, { status: 'ready' }>,
  nameOf: (id: string) => string,
): ElementDefinition[] {
  const { graph, mode, centers, routes, boxes } = state;
  const groups = mode === 'full' ? drawnGroups(graph) : mapGroups(graph);
  const ids = new Set(groups.map((group) => group.id));
  const groupOf = mode === 'full' ? (node: GraphNode) => node.groupId : mapGroupOf(graph);
  // Compound nodes in a full layout; on a map, plain boxes, which are much faster to create.
  const inGroup = (id: string | undefined) =>
    mode === 'full' && id !== undefined && ids.has(id) ? { parent: `group:${id}` } : {};
  const elements: ElementDefinition[] = [];
  for (const group of groups) {
    const label = group.detail ? `${group.name} · ${group.detail}` : group.name;
    const box = boxes.get(group.id);
    if (mode === 'map') {
      if (!box) continue;
      elements.push({
        group: 'nodes',
        data: {
          id: `group:${group.id}`,
          label,
          width: box.width,
          height: box.height,
          depth: box.depth,
        },
        position: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        classes: `group group-box group-${group.kind} depth-${Math.min(box.depth, 4)}`,
        selectable: false,
        grabbable: false,
      });
      continue;
    }
    elements.push({
      group: 'nodes',
      data: { id: `group:${group.id}`, label, ...inGroup(group.parentId) },
      classes: `group group-${group.kind}`,
      selectable: false,
      grabbable: false,
    });
  }
  for (const node of graph.nodes) {
    const classes = ['component'];
    if (node.distance === 0) classes.push('focus');
    if (node.flags.some((flag) => FLAGS[flag] !== undefined)) classes.push('flagged');
    elements.push({
      group: 'nodes',
      data: { id: node.id, name: node.name, label: nodeLabel(node), ...inGroup(groupOf(node)) },
      position: centers.get(node.id) ?? { x: 0, y: 0 },
      classes: classes.join(' '),
      grabbable: false,
    });
  }
  for (const edge of graph.edges) {
    const summary = edgeSummary(edge);
    const route = routes.get(edge.key);
    const source = centers.get(edge.sourceId);
    const target = centers.get(edge.targetId);
    const routed = route && source && target ? segmentsFor(route, source, target) : undefined;
    elements.push({
      group: 'edges',
      data: {
        id: edge.key,
        source: edge.sourceId,
        target: edge.targetId,
        summary,
        label: `▸ ${summary}`,
        count: edge.interactionIds.length,
        expanded: false,
        ...(routed ?? {}),
      },
      classes: routed ? `aggregate routed-${routed.curve}` : 'aggregate',
    });
  }
  const visible = new Set(graph.nodes.map((node) => node.id));
  for (const derived of graph.derivedEdges) {
    if (visible.has(derived.channelId)) continue;
    elements.push({
      group: 'edges',
      data: {
        id: derived.key,
        source: derived.sourceId,
        target: derived.targetId,
        label: `via ${nameOf(derived.channelId)}`,
      },
      classes: 'derived',
    });
  }
  return elements;
}

function stylesheet(mode: DiagramMode): cytoscape.StylesheetJson {
  const map = mode === 'map';
  return [
    {
      selector: 'node.component',
      style: {
        shape: 'round-rectangle',
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        'background-color': COLOR.surface,
        'border-width': 1,
        'border-color': COLOR.border,
        label: 'data(label)',
        'text-wrap': 'wrap',
        'text-max-width': `${NODE_WIDTH - 16}px`,
        'text-valign': 'center',
        'text-halign': 'center',
        'font-family': FONT,
        'font-size': 13,
        'line-height': 1.35,
        'min-zoomed-font-size': 7,
        color: COLOR.text,
      },
    },
    {
      selector: 'node.component.flagged',
      style: { 'border-color': COLOR.warning, 'border-style': 'dashed' },
    },
    {
      selector: 'node.component.focus',
      style: {
        'border-width': 3,
        'border-color': COLOR.accent,
        'background-color': COLOR.accentSoft,
      },
    },
    {
      selector: 'node.group',
      style: {
        shape: 'round-rectangle',
        'background-color': COLOR.accent,
        'background-opacity': 0.05,
        'border-width': 1,
        'border-color': COLOR.border,
        label: 'data(label)',
        'text-valign': 'top',
        'text-halign': 'center',
        'font-family': FONT,
        'font-size': 13,
        'font-weight': 'bold',
        'min-zoomed-font-size': 7,
        color: COLOR.text,
        padding: '22px',
      },
    },
    {
      // Boxes of a map: drawn behind the components and transparent to the pointer.
      selector: 'node.group-box',
      style: {
        width: 'data(width)',
        height: 'data(height)',
        'z-index-compare': 'manual',
        events: 'no',
      },
    },
    // Nested boxes above their parents.
    ...[0, 1, 2, 3, 4].map((depth) => ({
      selector: `node.group-box.depth-${depth}`,
      style: { 'z-index': depth },
    })),
    {
      selector: 'node.component',
      style: { 'z-index': 100, 'z-index-compare': 'manual' },
    },
    {
      selector: 'node.group.group-none',
      style: { 'background-opacity': 0.02, 'border-style': 'dotted' },
    },
    {
      selector: 'edge',
      style: {
        width: 1.5,
        'line-color': COLOR.edge,
        'target-arrow-color': COLOR.edge,
        'target-arrow-shape': 'triangle',
        'curve-style': map ? 'straight' : 'bezier',
        label: map ? '' : 'data(label)',
        'font-family': FONT,
        'font-size': 12,
        color: COLOR.text,
        'text-background-color': COLOR.surface,
        'text-background-opacity': 1,
        'text-background-padding': '3px',
        'text-background-shape': 'roundrectangle',
        'text-border-width': 1,
        'text-border-color': COLOR.border,
        'text-border-opacity': 1,
        'text-events': 'yes',
        'min-zoomed-font-size': 7,
        display: map ? 'none' : 'element',
      },
    },
    {
      // Edges follow the routes ELK computed, from their exact start to their exact end.
      selector: 'edge.routed-segments, edge.routed-straight',
      style: {
        'source-endpoint': 'data(sourceEndpoint)',
        'target-endpoint': 'data(targetEndpoint)',
      },
    },
    { selector: 'edge.routed-straight', style: { 'curve-style': 'straight' } },
    {
      selector: 'edge.routed-segments',
      style: {
        'curve-style': 'segments',
        'edge-distances': 'node-position',
        'segment-weights': 'data(weights)',
        'segment-distances': 'data(distances)',
      },
    },
    { selector: 'edge.derived', style: { 'line-style': 'dashed', color: COLOR.muted } },
    {
      selector: 'edge.expanded',
      style: { 'text-border-color': COLOR.accent, color: COLOR.accent },
    },
    {
      selector: 'edge.highlighted',
      style: {
        'line-color': COLOR.accent,
        'target-arrow-color': COLOR.accent,
        width: 2.5,
        'z-index': 10,
        display: 'element',
      },
    },
    { selector: '.dimmed', style: { opacity: 0.25 } },
  ];
}
