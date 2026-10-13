import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ContractDetails, type ContractSelection } from '../../shared/ContractDetails.tsx';
import {
  catalog,
  componentName,
  contractDocument,
  operation as findOperation,
  operations,
  unused,
  verbClass,
} from '../../shared/contracts.ts';
import { model, slotOf } from '../../shared/data.ts';
import { KindIcon, kindInfo } from '../../shared/kinds.tsx';
import { roundedPath } from '../../shared/paths.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import {
  DOCUMENT_ROW_HEIGHT,
  HEADER_HEIGHT,
  layoutGraph,
  ROW_HEIGHT,
  type GraphEdge,
  type GraphLayout,
  type GraphNode,
} from './layout.ts';
import './graph.css';

type Focus = 'all' | 'gaps';

function App() {
  const [laid, setLaid] = useState<GraphLayout>();
  const [selection, setSelection] = useState<ContractSelection | undefined>(() => readHash());
  const [focus, setFocus] = useState<Focus>('all');
  const [centerOn, setCenterOn] = useState<{ id: string; at: number }>();
  const show = (next: ContractSelection) => {
    setSelection(next);
    const id = componentOf(next);
    if (id) setCenterOn({ id, at: Date.now() });
  };
  // A selection lights its own part of the graph, so a view of the whole drops it.
  const showAll = (next: Focus) => {
    setFocus(next);
    setSelection(undefined);
  };
  useEffect(() => {
    void layoutGraph().then((result) => {
      setLaid(result);
      const first = readHash();
      if (first) show(first);
    });
    const onHash = () => {
      const next = readHash();
      if (next) show(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <span className="graph-crumb">Contract graph</span>
        <nav className="segmented" aria-label="What to show">
          <button type="button" aria-pressed={focus === 'all'} onClick={() => showAll('all')}>
            Everything
          </button>
          <button type="button" aria-pressed={focus === 'gaps'} onClick={() => showAll('gaps')}>
            Only the gaps
          </button>
        </nav>
        <span className="gap-buttons">
          <button
            type="button"
            className="gap-button gap-uncovered"
            onClick={() => {
              showAll('gaps');
              const first = catalog.uncovered[0];
              if (first) setCenterOn({ id: first.to, at: Date.now() });
            }}
          >
            {catalog.uncovered.length} calls without a contract
          </button>
          <button
            type="button"
            className="gap-button gap-unused"
            onClick={() => {
              showAll('gaps');
              const first = unused[0]?.providers[0];
              if (first) setCenterOn({ id: first, at: Date.now() });
            }}
          >
            {unused.length} {unused.length === 1 ? 'operation' : 'operations'} nobody uses
          </button>
        </span>
        <Search onPick={show} drawn={laid?.nodes} />
      </header>
      <div className="workspace">
        <div className="stage">
          {laid && (
            <Graph
              laid={laid}
              selection={selection}
              focus={focus}
              centerOn={centerOn}
              onSelect={setSelection}
            />
          )}
          <Legend />
        </div>
        <ContractDetails
          selection={selection}
          onSelect={show}
          actions={
            selection && laid?.nodes.has(componentOf(selection) ?? '')
              ? [
                  {
                    label: 'Show in the graph',
                    run: () => {
                      const id = componentOf(selection);
                      if (id) setCenterOn({ id, at: Date.now() });
                    },
                  },
                ]
              : undefined
          }
        />
      </div>
    </div>
  );
}

function readHash(): ContractSelection | undefined {
  const [kind, ...rest] = location.hash
    .replace(/^#\/?/, '')
    .split('/')
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
  const id = rest.join('/');
  if (!id) return undefined;
  if (kind === 'op') {
    const item = operations.find((candidate) => candidate.key === id || candidate.name === id);
    return item ? { type: 'operation', key: item.key } : undefined;
  }
  if (kind === 'component' && model.components.has(id)) return { type: 'component', id };
  if (kind === 'call') return { type: 'call', id };
  if (kind === 'doc' && contractDocument(id)) return { type: 'document', id };
  return undefined;
}

/** The component a selection sits in, for centering the view. */
function componentOf(selection: ContractSelection): string | undefined {
  switch (selection.type) {
    case 'component':
      return selection.id;
    case 'operation':
      return findOperation(selection.key)?.providers[0];
    case 'document':
      return contractDocument(selection.id)?.providers[0];
    case 'call':
      return catalog.uncovered.find((call) => call.interactionId === selection.id)?.to;
  }
}

interface Lit {
  nodes: Set<string>;
  edges: Set<string>;
  operations: Set<string>;
}

/** What a selection lights up: its edges, the components at their ends and its operations. */
function litBy(
  laid: GraphLayout,
  selection: ContractSelection | undefined,
  focus: Focus,
): Lit | undefined {
  const lit: Lit = { nodes: new Set(), edges: new Set(), operations: new Set() };
  const addEdge = (edge: GraphEdge) => {
    lit.edges.add(edge.id);
    lit.nodes.add(edge.from);
    lit.nodes.add(edge.to);
    if (edge.operationKey) lit.operations.add(edge.operationKey);
  };
  if (selection) {
    switch (selection.type) {
      case 'operation': {
        lit.operations.add(selection.key);
        for (const id of findOperation(selection.key)?.providers ?? []) lit.nodes.add(id);
        laid.edges.filter((edge) => edge.operationKey === selection.key).forEach(addEdge);
        break;
      }
      case 'component': {
        lit.nodes.add(selection.id);
        laid.edges
          .filter((edge) => edge.from === selection.id || edge.to === selection.id)
          .forEach(addEdge);
        break;
      }
      case 'document': {
        const keys = new Set(contractDocument(selection.id)?.operations ?? []);
        for (const key of keys) lit.operations.add(key);
        for (const id of contractDocument(selection.id)?.providers ?? []) lit.nodes.add(id);
        laid.edges
          .filter((edge) => edge.operationKey && keys.has(edge.operationKey))
          .forEach(addEdge);
        break;
      }
      case 'call': {
        laid.edges.filter((edge) => edge.interactionId === selection.id).forEach(addEdge);
        break;
      }
    }
    return lit;
  }
  if (focus === 'gaps') {
    laid.edges.filter((edge) => edge.kind === 'uncovered').forEach(addEdge);
    for (const item of unused) {
      lit.operations.add(item.key);
      for (const id of item.providers) lit.nodes.add(id);
    }
    return lit;
  }
  return undefined;
}

function Graph({
  laid,
  selection,
  focus,
  centerOn,
  onSelect,
}: {
  laid: GraphLayout;
  selection: ContractSelection | undefined;
  focus: Focus;
  centerOn: { id: string; at: number } | undefined;
  onSelect(selection: ContractSelection | undefined): void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown>>(undefined);
  const [hovered, setHovered] = useState<ContractSelection>();
  const lit = useMemo(
    () => litBy(laid, hovered ?? selection, focus),
    [laid, hovered, selection, focus],
  );

  // The whole graph when it is readable that way; otherwise readable, from the left.
  const fit = () => {
    const element = svg.current;
    if (!element || !behavior.current) return;
    const { width, height } = element.getBoundingClientRect();
    const whole = Math.min(1, (width - 20) / laid.width, (height - 20) / laid.height);
    const k = Math.max(0.72, whole);
    const x = whole >= 0.72 ? (width - laid.width * k) / 2 : 0;
    const y = (height - laid.height * k) / 2;
    behavior.current.transform(select(element), zoomIdentity.translate(x, y).scale(k));
  };

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    // A click that moves the pointer a little is still a click, not a pan.
    const zoomer = zoom<SVGSVGElement, unknown>()
      .clickDistance(4)
      .scaleExtent([0.25, 2.5])
      .on('zoom', (event: { transform: ZoomTransform }) => {
        layer.current?.setAttribute('transform', event.transform.toString());
      });
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    fit();
    // Set up once for this layout.
  }, [laid]);

  useEffect(() => {
    const element = svg.current;
    const node = centerOn ? laid.nodes.get(centerOn.id) : undefined;
    const zoomer = behavior.current;
    if (!element || !node || !zoomer) return;
    const { width, height } = element.getBoundingClientRect();
    const k = 0.95;
    const target = zoomIdentity
      .translate(
        width / 2 - (node.x + node.width / 2) * k,
        height / 2 - (node.y + Math.min(node.height, 300) / 2) * k,
      )
      .scale(k);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      zoomer.transform(select(element), target);
      return;
    }
    // A short glide to the component, without d3-transition.
    const begin = zoomTransform(element);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 550);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      zoomer.transform(
        select(element),
        zoomIdentity
          .translate(begin.x + (target.x - begin.x) * e, begin.y + (target.y - begin.y) * e)
          .scale(begin.k + (target.k - begin.k) * e),
      );
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [centerOn, laid]);

  const edgeState = (edge: GraphEdge) =>
    lit === undefined ? 'normal' : lit.edges.has(edge.id) ? 'lit' : 'dim';
  // Lit edges are drawn last, so they stay on top.
  const ordered = [...laid.edges].sort(
    (a, b) => Number(edgeState(a) === 'lit') - Number(edgeState(b) === 'lit'),
  );

  return (
    <div className="graph">
      <svg
        ref={svg}
        className="graph-svg"
        role="img"
        aria-label="Components with the operations they serve, and who uses each"
        onClick={(event) => {
          if (event.target === svg.current) onSelect(undefined);
        }}
      >
        <defs>
          {(['call', 'message', 'file', 'uncovered', 'lit'] as const).map((kind) => (
            <marker
              key={kind}
              id={`head-${kind}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 Z" className={`head head-${kind}`} />
            </marker>
          ))}
        </defs>
        <g ref={layer}>
          {ordered.map((edge) => (
            <EdgeView
              key={edge.id}
              edge={edge}
              state={edgeState(edge)}
              onHover={setHovered}
              onSelect={onSelect}
            />
          ))}
          {[...laid.nodes.values()].map((node) => (
            <NodeView
              key={node.id}
              node={node}
              lit={lit}
              selection={selection}
              onHover={setHovered}
              onSelect={onSelect}
            />
          ))}
        </g>
      </svg>
      <div className="zoom-buttons">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => svg.current && behavior.current?.scaleBy(select(svg.current), 1.25)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => svg.current && behavior.current?.scaleBy(select(svg.current), 0.8)}
        >
          −
        </button>
        <button type="button" aria-label="Fit" onClick={fit}>
          ⤢
        </button>
      </div>
    </div>
  );
}

function EdgeView({
  edge,
  state,
  onHover,
  onSelect,
}: {
  edge: GraphEdge;
  state: 'normal' | 'lit' | 'dim';
  onHover(selection: ContractSelection | undefined): void;
  onSelect(selection: ContractSelection): void;
}) {
  if (edge.points.length < 2) return null;
  const path = roundedPath(edge.points, 8);
  const target: ContractSelection = edge.operationKey
    ? { type: 'operation', key: edge.operationKey }
    : { type: 'call', id: edge.interactionId };
  const interaction = model.interactions.get(edge.interactionId);
  return (
    <g
      className={`edge edge-${edge.kind} is-${state}`}
      onMouseEnter={() => onHover(target)}
      onMouseLeave={() => onHover(undefined)}
      onClick={() => onSelect(target)}
    >
      <title>
        {interaction?.name ?? edge.interactionId}: {componentName(edge.from)} →{' '}
        {componentName(edge.to)}
      </title>
      <path d={path} className="edge-hit" />
      <path
        d={path}
        className="edge-line"
        markerEnd={`url(#head-${state === 'lit' ? 'lit' : edge.kind})`}
      />
    </g>
  );
}

function NodeView({
  node,
  lit,
  selection,
  onHover,
  onSelect,
}: {
  node: GraphNode;
  lit: Lit | undefined;
  selection: ContractSelection | undefined;
  onHover(selection: ContractSelection | undefined): void;
  onSelect(selection: ContractSelection): void;
}) {
  const component = model.components.get(node.id);
  const kind = kindInfo(component?.kind ?? 'unknown');
  const dim = lit !== undefined && !lit.nodes.has(node.id);
  const selected = selection?.type === 'component' && selection.id === node.id;
  const self: ContractSelection = { type: 'component', id: node.id };
  return (
    <g
      transform={`translate(${node.x}, ${node.y})`}
      className={`node s${slotOf(node.id)}${dim ? ' is-dim' : ''}${selected ? ' is-selected' : ''}${node.uncovered ? ' is-uncovered' : ''}`}
    >
      <rect className="node-box" width={node.width} height={node.height} rx={10} />
      <rect className="node-strip" width={6} height={node.height} rx={3} />
      <g
        className="node-head"
        onMouseEnter={() => onHover(self)}
        onMouseLeave={() => onHover(undefined)}
        onClick={() => onSelect(self)}
      >
        <title>{component?.name ?? node.id}</title>
        <rect width={node.width} height={HEADER_HEIGHT} className="node-head-hit" rx={10} />
        <foreignObject x={16} y={11} width={22} height={22}>
          <span className="node-icon">
            <KindIcon kind={component?.kind ?? 'unknown'} size={20} />
          </span>
        </foreignObject>
        <text x={46} y={24} className="node-name">
          {fit(component?.name ?? node.id, 22)}
        </text>
        <text x={46} y={41} className="node-kind">
          {node.uncovered ? `${kind.label} · no contract` : kind.label}
        </text>
      </g>
      {node.rows.map((row) =>
        row.type === 'document' ? (
          <g key={`doc-${row.documentId}`} transform={`translate(0, ${row.y})`}>
            <line x1={14} x2={node.width - 10} y1={0.5} y2={0.5} className="node-rule" />
            <text
              x={16}
              y={DOCUMENT_ROW_HEIGHT / 2 + 4}
              className="node-document"
              onClick={() => onSelect({ type: 'document', id: row.documentId })}
            >
              {fit(contractDocument(row.documentId)?.name ?? row.documentId, 29)}
            </text>
          </g>
        ) : (
          <OperationRow
            key={row.operation.key}
            node={node}
            row={row}
            lit={lit}
            selected={selection?.type === 'operation' && selection.key === row.operation.key}
            onHover={onHover}
            onSelect={onSelect}
          />
        ),
      )}
    </g>
  );
}

function OperationRow({
  node,
  row,
  lit,
  selected,
  onHover,
  onSelect,
}: {
  node: GraphNode;
  row: Extract<GraphNode['rows'][number], { type: 'operation' }>;
  lit: Lit | undefined;
  selected: boolean;
  onHover(selection: ContractSelection | undefined): void;
  onSelect(selection: ContractSelection): void;
}) {
  const item = row.operation;
  const idle = item.uses.length === 0;
  const target: ContractSelection = { type: 'operation', key: item.key };
  const isLit = lit?.operations.has(item.key) ?? false;
  return (
    <g
      transform={`translate(0, ${row.y})`}
      className={`op-row${idle ? ' is-unused' : ''}${isLit ? ' is-lit' : ''}${selected ? ' is-selected' : ''}`}
      onMouseEnter={() => onHover(target)}
      onMouseLeave={() => onHover(undefined)}
      onClick={() => onSelect(target)}
    >
      <rect x={8} y={1} width={node.width - 16} height={ROW_HEIGHT - 2} rx={5} className="op-bg" />
      <foreignObject x={14} y={4} width={62} height={18}>
        <span className={verbClass(item)}>{item.verb}</span>
      </foreignObject>
      <text x={82} y={ROW_HEIGHT / 2 + 4} className="op-name">
        {fit(item.name, 21)}
      </text>
      {idle && (
        // Where its users would come in, a loose end says that nobody does.
        <g className="op-loose">
          <path
            d={
              row.side === 'west'
                ? `M-34,${ROW_HEIGHT / 2} H-4`
                : `M${node.width + 4},${ROW_HEIGHT / 2} h30`
            }
          />
          <text
            x={row.side === 'west' ? -40 : node.width + 40}
            y={ROW_HEIGHT / 2 + 4}
            textAnchor={row.side === 'west' ? 'end' : 'start'}
          >
            nobody uses it
          </text>
        </g>
      )}
      <circle
        cx={row.side === 'west' ? 0 : node.width}
        cy={ROW_HEIGHT / 2}
        r={4}
        className={`op-port verb-${item.verb.toLowerCase()}`}
      />
      <title>
        {item.verb} {item.address}
        {item.summary ? ` — ${item.summary}` : ''}
      </title>
    </g>
  );
}

function fit(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function Search({
  onPick,
  drawn,
}: {
  onPick(selection: ContractSelection): void;
  /** The components in the graph; only they can be found. */
  drawn: ReadonlyMap<string, unknown> | undefined;
}) {
  const [text, setText] = useState('');
  const wanted = text.trim().toLowerCase();
  const found: { label: string; selection: ContractSelection; verb?: string }[] = wanted
    ? [
        ...operations
          .filter((item) => `${item.name} ${item.address}`.toLowerCase().includes(wanted))
          .map((item) => ({
            label: item.name,
            verb: item.verb,
            selection: { type: 'operation', key: item.key } as ContractSelection,
          })),
        ...[...model.components.values()]
          .filter(
            (component) =>
              drawn?.has(component.id) && component.name.toLowerCase().includes(wanted),
          )
          .map((component) => ({
            label: component.name,
            selection: { type: 'component', id: component.id } as ContractSelection,
          })),
      ].slice(0, 8)
    : [];
  return (
    <div className="search-box">
      <input
        className="search"
        type="search"
        placeholder="Find an operation or a component"
        aria-label="Find an operation or a component"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {found.length > 0 && (
        <ul className="search-results">
          {found.map((item) => (
            <li key={item.label + (item.verb ?? '')}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(item.selection);
                }}
              >
                {item.verb ? (
                  <span className={`verb verb-${item.verb.toLowerCase()}`}>{item.verb}</span>
                ) : (
                  <span className="search-kind">component</span>
                )}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Legend() {
  return (
    <details className="legend graph-legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-call" />
          </svg>
          Calls a documented operation
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-message" />
          </svg>
          Publishes or receives a message
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-file" />
          </svg>
          Downloads a file
        </li>
        <li>
          <svg width="34" height="8" aria-hidden="true">
            <path d="M1,4 H33" className="legend-uncovered" />
          </svg>
          Calls without a contract
        </li>
        <li>
          <span className="legend-unused">unused</span>
          An operation nobody uses
        </li>
      </ul>
      <p className="legend-note">Database access is left out; the data structures describe it.</p>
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
