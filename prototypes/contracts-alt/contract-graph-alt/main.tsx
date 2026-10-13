import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ContractPanel,
  FormatBadge,
  OperationBadge,
  type ContractSelection,
} from '../../shared/ContractPanel.tsx';
import { contracts, documentOf, type Operation } from '../../shared/contracts-alt.ts';
import { model, slotOf } from '../../shared/data.ts';
import { KindIcon, kindInfo } from '../../shared/kinds.tsx';
import { roundedPath } from '../../shared/paths.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/flows.css';
import { graphFor, labelPoint, layoutGraph, type Graph, type Laid, type Show } from './layout.ts';
import './graph.css';

const SHOWS: { value: Show; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'HTTP API', label: 'HTTP' },
  { value: 'gRPC', label: 'gRPC' },
  { value: 'Events', label: 'Events' },
  { value: 'File format', label: 'Files' },
];

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Focus {
  nodes: Set<string>;
  rows: Set<string>;
  edges: Set<string>;
}

/** What to light up for a selection: its edges, the rows and the boxes at their ends. */
function focusOf(selection: ContractSelection | undefined, graph: Graph): Focus | undefined {
  if (!selection) return undefined;
  const focus: Focus = { nodes: new Set(), rows: new Set(), edges: new Set() };
  const addOperation = (operation: Operation) => {
    focus.rows.add(operation.key);
    focus.nodes.add(`doc:${operation.documentId}`);
    for (const edge of graph.uses.filter((item) => item.operationKey === operation.key)) {
      focus.edges.add(edge.id);
      focus.nodes.add(edge.user);
    }
    for (const provider of operation.providers) {
      focus.edges.add(`o:${operation.documentId}:${provider}`);
      focus.nodes.add(provider);
    }
  };
  switch (selection.type) {
    case 'operation': {
      const operation = contracts.operations.get(selection.key);
      if (operation) addOperation(operation);
      break;
    }
    case 'document':
      for (const operation of documentOf(selection.id)?.operations ?? []) addOperation(operation);
      break;
    case 'gap': {
      const edge = graph.gaps.find((item) =>
        item.uses.some((use) => use.interactionId === selection.id),
      );
      if (edge) {
        focus.edges.add(edge.id);
        focus.nodes.add(edge.from).add(edge.to);
      }
      break;
    }
    case 'component': {
      focus.nodes.add(selection.id);
      for (const edge of graph.uses.filter((item) => item.user === selection.id)) {
        focus.edges.add(edge.id);
        focus.rows.add(edge.operationKey);
        focus.nodes.add(`doc:${edge.documentId}`);
      }
      for (const edge of graph.offers.filter((item) => item.provider === selection.id)) {
        focus.edges.add(edge.id);
        focus.nodes.add(`doc:${edge.documentId}`);
        for (const operation of documentOf(edge.documentId)?.operations ?? [])
          if (operation.providers.includes(selection.id)) focus.rows.add(operation.key);
      }
      for (const edge of graph.gaps.filter(
        (item) => item.from === selection.id || item.to === selection.id,
      )) {
        focus.edges.add(edge.id);
        focus.nodes.add(edge.from).add(edge.to);
      }
      break;
    }
  }
  return focus;
}

/** Only what is missing: interactions without a contract and operations nobody uses. */
function gapFocus(graph: Graph): Focus {
  const focus: Focus = { nodes: new Set(), rows: new Set(), edges: new Set() };
  for (const edge of graph.gaps) {
    focus.edges.add(edge.id);
    focus.nodes.add(edge.from).add(edge.to);
  }
  for (const document of graph.documents) {
    for (const operation of document.operations) {
      if (operation.uses.length > 0) continue;
      focus.rows.add(operation.key);
      focus.nodes.add(`doc:${document.id}`);
    }
  }
  return focus;
}

function App() {
  const [show, setShow] = useState<Show>('all');
  const [gapsOnly, setGapsOnly] = useState(false);
  const [selection, setSelection] = useState<ContractSelection>();
  const [hover, setHover] = useState<ContractSelection>();
  const graph = useMemo(() => graphFor(show), [show]);
  const [laid, setLaid] = useState<{ show: Show; laid: Laid }>();
  useEffect(() => {
    let current = true;
    void layoutGraph(graph).then((result) => {
      if (current) setLaid({ show, laid: result });
    });
    return () => {
      current = false;
    };
  }, [graph, show]);

  const focus = useMemo(
    () => focusOf(hover ?? selection, graph) ?? (gapsOnly ? gapFocus(graph) : undefined),
    [hover, selection, graph, gapsOnly],
  );
  const unused = contracts.unused.length;
  const gaps = contracts.gaps.length;
  const documented = contracts.byInteraction.size;

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <div className="segmented" role="group" aria-label="Which documents">
          {SHOWS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={show === item.value}
              onClick={() => setShow(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="graph-stats">
          <span>
            {documented} interactions use {contracts.operations.size} operations in{' '}
            {contracts.documents.length} documents
          </span>
          <button
            type="button"
            className="stat stat-gap"
            onClick={() => {
              const first = contracts.gaps[0];
              if (first) setSelection({ type: 'gap', id: first.interactionId });
            }}
          >
            {gaps} without a contract
          </button>
          <button
            type="button"
            className="stat stat-unused"
            onClick={() => {
              const first = contracts.unused[0];
              if (first) setSelection({ type: 'operation', key: first.key });
            }}
          >
            {unused} operation{unused === 1 ? '' : 's'} nobody uses
          </button>
        </p>
        <label className="graph-toggle">
          <input
            id="gaps-only"
            type="checkbox"
            checked={gapsOnly}
            onChange={(event) => {
              setGapsOnly(event.target.checked);
              setSelection(undefined);
            }}
          />
          Light up only what is missing
        </label>
      </header>
      <div className="workspace">
        <div className="stage">
          {laid && laid.show === show && (
            <GraphView
              graph={graph}
              laid={laid.laid}
              focus={focus}
              selection={selection}
              onSelect={(next) => setSelection(next)}
              onHover={setHover}
            />
          )}
          <Legend />
        </div>
        <ContractPanel
          selection={selection}
          onSelect={setSelection}
          empty={
            <>
              Each box in the middle is a contract with its operations. Lines come in from the
              components that use an operation and go out to the component that offers it. Red
              dashed lines are interactions no document describes; amber rows are operations nothing
              uses. Select anything to see the details.
            </>
          }
          actions={
            selection
              ? [{ label: 'Clear the selection', run: () => setSelection(undefined) }]
              : undefined
          }
        />
      </div>
    </div>
  );
}

function GraphView({
  graph,
  laid,
  focus,
  selection,
  onSelect,
  onHover,
}: {
  graph: Graph;
  laid: Laid;
  focus: Focus | undefined;
  selection: ContractSelection | undefined;
  onSelect(selection: ContractSelection | undefined): void;
  onHover(selection: ContractSelection | undefined): void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown>>(undefined);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);

  const move = (target: ZoomTransform, animate: boolean) => {
    const element = stage.current;
    const zoomer = behavior.current;
    if (!element || !zoomer) return;
    const selected = select(element);
    if (!animate || REDUCED) {
      selected.call(zoomer.transform, target);
      return;
    }
    // Eases from where the view is to the target; d3-transition is not needed for one move.
    const from = zoomTransform(element);
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 450);
      const ease = 1 - (1 - t) ** 3;
      const k = from.k + (target.k - from.k) * ease;
      const x = from.x + (target.x - from.x) * ease;
      const y = from.y + (target.y - from.y) * ease;
      selected.call(zoomer.transform, zoomIdentity.translate(x, y).scale(k));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  /** The whole drawing in view. */
  const fit = () => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const k = Math.min(1, (width - 40) / laid.width, (height - 40) / laid.height);
    move(
      zoomIdentity.translate((width - laid.width * k) / 2, (height - laid.height * k) / 2).scale(k),
      true,
    );
  };

  /** Readable from the start: where requests begin, at a size the rows can be read. */
  const start = () => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const k = Math.min(0.9, Math.max(0.8, (width - 40) / laid.width));
    const x = laid.width * k < width - 40 ? (width - laid.width * k) / 2 : 10;
    // The middle of the drawing in the middle of the view; the minimap shows the rest.
    move(zoomIdentity.translate(x, (height - laid.height * k) / 2).scale(k), false);
  };

  /** Puts a point of the drawing in the middle of the view. */
  const center = (point: { x: number; y: number }) => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const k = transform.k;
    move(zoomIdentity.translate(width / 2 - point.x * k, height / 2 - point.y * k).scale(k), true);
  };

  /** Brings a box into view when it is outside. */
  const reveal = (box: { x: number; y: number; width: number; height: number }) => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const { x, y, k } = transform;
    const left = box.x * k + x;
    const top = box.y * k + y;
    const inside =
      left >= 0 && top >= 0 && left + box.width * k <= width && top + box.height * k <= height;
    if (inside) return;
    move(
      zoomIdentity
        .translate(
          width / 2 - (box.x + box.width / 2) * k,
          height / 2 - (box.y + box.height / 2) * k,
        )
        .scale(k),
      true,
    );
  };

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const zoomer = zoom<HTMLDivElement, unknown>()
      .scaleExtent([0.25, 2])
      .on('zoom', (event: { transform: ZoomTransform }) => setTransform(event.transform));
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    return () => {
      select(element).on('.zoom', null);
    };
  }, []);

  // A new drawing starts at its beginning.
  useEffect(() => start(), [laid]);

  // Whatever is selected, in the panel or here, comes into view.
  const target =
    selection?.type === 'component'
      ? laid.boxes.get(selection.id)
      : selection?.type === 'operation'
        ? laid.rows.get(selection.key)
        : selection?.type === 'document'
          ? laid.boxes.get(`doc:${selection.id}`)
          : selection?.type === 'gap'
            ? (() => {
                const gap = graph.gaps.find((item) =>
                  item.uses.some((use) => use.interactionId === selection.id),
                );
                return gap ? laid.boxes.get(gap.from) : undefined;
              })()
            : undefined;
  useEffect(() => {
    if (target) reveal(target);
  }, [target]);

  const zoomBy = (factor: number) => {
    const element = stage.current;
    if (element && behavior.current) select(element).call(behavior.current.scaleBy, factor);
  };

  const lit = (id: string) => (focus ? focus.edges.has(id) : undefined);
  const nodeState = (id: string) => (focus ? (focus.nodes.has(id) ? ' is-lit' : ' is-dim') : '');
  const isSelected = (candidate: ContractSelection) =>
    selection !== undefined && JSON.stringify(selection) === JSON.stringify(candidate);
  const path = (id: string) => roundedPath(laid.edges.get(id) ?? [], 8);
  /** The middle of the room ELK kept for a label, or of the line's longest stretch. */
  const labelAt = (id: string) => {
    const box = laid.labels.get(id);
    return box
      ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      : labelPoint(laid.edges.get(id) ?? []);
  };

  return (
    <div
      ref={stage}
      className="graph-stage"
      onClick={(event) => {
        if (event.target === event.currentTarget) onSelect(undefined);
      }}
    >
      <div
        className="graph-layer"
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`,
          width: laid.width,
          height: laid.height,
        }}
      >
        <svg
          className="graph-edges"
          width={laid.width}
          height={laid.height}
          viewBox={`0 0 ${laid.width} ${laid.height}`}
          aria-hidden="true"
        >
          <defs>
            {['use', 'lit', 'gap'].map((kind) => (
              <marker
                key={kind}
                id={`arrow-${kind}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
                className={`arrow arrow-${kind}`}
              >
                <path d="M0,0 L10,5 L0,10 z" />
              </marker>
            ))}
          </defs>
          {graph.offers.map((edge) => (
            <path
              key={edge.id}
              d={path(edge.id)}
              className={`edge edge-offer${lit(edge.id) === true ? ' is-lit' : lit(edge.id) === false ? ' is-dim' : ''}`}
            />
          ))}
          {graph.uses.map((edge) => {
            const state = lit(edge.id);
            return (
              <path
                key={edge.id}
                d={path(edge.id)}
                className={`edge edge-use${state === true ? ' is-lit' : state === false ? ' is-dim' : ''}`}
                markerEnd={`url(#arrow-${state ? 'lit' : 'use'})`}
              />
            );
          })}
          {graph.gaps.map((edge) => {
            const state = lit(edge.id);
            return (
              <path
                key={edge.id}
                d={path(edge.id)}
                className={`edge edge-gap${state === true ? ' is-lit' : state === false ? ' is-dim' : ''}`}
                markerEnd="url(#arrow-gap)"
              />
            );
          })}
        </svg>

        {graph.offers
          .filter((edge) => edge.environments.length > 0)
          .map((edge) => {
            const point = labelAt(edge.id);
            return (
              <span
                key={edge.id}
                className={`edge-label offer-label${nodeState(edge.provider)}`}
                style={{ left: point.x, top: point.y }}
              >
                {edge.environments.join(', ')}
              </span>
            );
          })}

        {graph.gaps.map((edge) => {
          const point = labelAt(edge.id);
          const state = lit(edge.id);
          return (
            <span
              key={edge.id}
              className={`edge-label gap-label${state === true ? ' is-lit' : state === false ? ' is-dim' : ''}`}
              style={{ left: point.x, top: point.y }}
            >
              <span className="gap-title">No contract</span>
              {edge.uses.map((use) => (
                <button
                  key={use.interactionId}
                  type="button"
                  aria-pressed={isSelected({ type: 'gap', id: use.interactionId })}
                  onClick={() => onSelect({ type: 'gap', id: use.interactionId })}
                  onMouseEnter={() => onHover({ type: 'gap', id: use.interactionId })}
                  onMouseLeave={() => onHover(undefined)}
                >
                  {use.name}
                </button>
              ))}
            </span>
          );
        })}

        {graph.components.map((id) => {
          const box = laid.boxes.get(id);
          const component = model.components.get(id);
          if (!box || !component) return null;
          return (
            <button
              key={id}
              type="button"
              className={`graph-component s${slotOf(id)}${nodeState(id)}`}
              style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
              aria-pressed={isSelected({ type: 'component', id })}
              onClick={() => onSelect({ type: 'component', id })}
              onMouseEnter={() => onHover({ type: 'component', id })}
              onMouseLeave={() => onHover(undefined)}
            >
              <KindIcon kind={component.kind} size={20} />
              <span className="graph-component-text">
                <strong>{component.name}</strong>
                <small>{kindInfo(component.kind).label}</small>
              </span>
            </button>
          );
        })}

        {graph.documents.map((document) => {
          const box = laid.boxes.get(`doc:${document.id}`);
          if (!box) return null;
          return (
            <div
              key={document.id}
              className={`graph-document family-${document.family.replace(/\s/g, '-').toLowerCase()}${nodeState(`doc:${document.id}`)}`}
              style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
            >
              <button
                type="button"
                className="graph-document-head"
                aria-pressed={isSelected({ type: 'document', id: document.id })}
                onClick={() => onSelect({ type: 'document', id: document.id })}
                onMouseEnter={() => onHover({ type: 'document', id: document.id })}
                onMouseLeave={() => onHover(undefined)}
              >
                <span className="graph-document-meta">
                  <FormatBadge document={document} />
                  {document.version && <span>v{document.version.replace(/^v/, '')}</span>}
                </span>
                <strong>{document.name}</strong>
              </button>
              <ul>
                {document.operations.map((operation) => {
                  const rowLit = focus?.rows.has(operation.key);
                  return (
                    <li key={operation.key}>
                      <button
                        type="button"
                        className={`graph-row${operation.uses.length === 0 ? ' is-unused' : ''}${rowLit === true ? ' is-lit' : rowLit === false && focus ? ' is-dim' : ''}`}
                        title={operation.title}
                        aria-pressed={isSelected({ type: 'operation', key: operation.key })}
                        onClick={() => onSelect({ type: 'operation', key: operation.key })}
                        onMouseEnter={() => onHover({ type: 'operation', key: operation.key })}
                        onMouseLeave={() => onHover(undefined)}
                      >
                        <OperationBadge operation={operation} />
                        <span className="graph-row-name">{operation.name}</span>
                        {operation.uses.length === 0 && (
                          <span className="graph-unused">unused</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <Minimap
        graph={graph}
        laid={laid}
        transform={transform}
        view={stage.current?.getBoundingClientRect()}
        onCenter={center}
      />
      <div className="graph-tools" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
          −
        </button>
        <button type="button" onClick={fit}>
          Fit
        </button>
      </div>
    </div>
  );
}

/** The whole drawing in small, with the part in view; a click moves the view there. */
function Minimap({
  graph,
  laid,
  transform,
  view,
  onCenter,
}: {
  graph: Graph;
  laid: Laid;
  transform: ZoomTransform;
  view: DOMRect | undefined;
  onCenter(point: { x: number; y: number }): void;
}) {
  const width = 200;
  const scale = width / laid.width;
  // Not needed while everything is in view.
  if (view && laid.width * transform.k <= view.width && laid.height * transform.k <= view.height)
    return null;
  const height = laid.height * scale;
  return (
    <svg
      className="graph-minimap"
      width={width}
      height={height}
      viewBox={`0 0 ${laid.width} ${laid.height}`}
      role="img"
      aria-label="Overview of the whole graph; click to move there"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onCenter({
          x: (event.clientX - box.left) / scale,
          y: (event.clientY - box.top) / scale,
        });
      }}
    >
      {graph.gaps.map((edge) => (
        <path
          key={edge.id}
          d={roundedPath(laid.edges.get(edge.id) ?? [], 8)}
          className="mini-gap"
        />
      ))}
      {[...laid.boxes].map(([id, box]) => (
        <rect
          key={id}
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          rx={10}
          className={id.startsWith('doc:') ? 'mini-document' : 'mini-component'}
        />
      ))}
      {[...laid.rows]
        .filter(([key]) => contracts.operations.get(key)?.uses.length === 0)
        .map(([key, box]) => (
          <rect
            key={key}
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            className="mini-unused"
          />
        ))}
      {view && (
        <rect
          x={-transform.x / transform.k}
          y={-transform.y / transform.k}
          width={view.width / transform.k}
          height={view.height / transform.k}
          className="mini-view"
        />
      )}
    </svg>
  );
}

function Legend() {
  return (
    <details className="legend graph-legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H31" className="edge edge-use" markerEnd="url(#arrow-use)" />
          </svg>
          uses the operation of that row
        </li>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H33" className="edge edge-offer" />
          </svg>
          the document is offered by, or carried by
        </li>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H31" className="edge edge-gap" />
          </svg>
          an interaction no document describes
        </li>
        <li>
          <span className="legend-unused">unused</span> an operation nothing in the dataset uses
        </li>
      </ul>
      <p className="muted">Database reads and writes are left out; they are data, not contracts.</p>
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
