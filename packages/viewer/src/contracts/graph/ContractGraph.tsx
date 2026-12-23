import type { ContractOperation } from '@domain-map/core';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutInWorker } from '../../diagram/elk.ts';
import { KindIcon, kindInfo } from '../../diagram/kinds.tsx';
import { roundedPath } from '../../diagram/paths.ts';
import { registerController } from '../../diagram/registry.ts';
import { ContractPanel, FormatBadge, OperationBadge } from '../ContractPanel.tsx';
import type { ContractRendererProps, ContractSelection } from '../renderer.ts';
import { useContracts, type ContractScope } from '../scope.ts';
import './graph.css';
import {
  anchorOf,
  graphAround,
  graphFor,
  labelPoint,
  layoutGraph,
  tooLarge,
  type Graph,
  type Laid,
  type Show,
} from './layout.ts';
import { Bubble } from '../../diagram/Bubble.tsx';
import { count } from '../../components/count.ts';
import { Hint } from '../../components/Hint.tsx';

const SHOWS: { value: Show; label: string; param?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'HTTP API', label: 'HTTP', param: 'http' },
  { value: 'GraphQL', label: 'GraphQL', param: 'graphql' },
  { value: 'gRPC', label: 'gRPC', param: 'grpc' },
  { value: 'Events', label: 'Events', param: 'events' },
  { value: 'File format', label: 'Files', param: 'files' },
];

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Focus {
  nodes: Set<string>;
  rows: Set<string>;
  edges: Set<string>;
}

/** What to light up for a selection: its edges, the rows and the boxes at their ends. */
function focusOf(
  scope: ContractScope,
  selection: ContractSelection | undefined,
  graph: Graph,
): Focus | undefined {
  if (!selection) return undefined;
  const focus: Focus = { nodes: new Set(), rows: new Set(), edges: new Set() };
  const addOperation = (operation: ContractOperation) => {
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
      const operation = scope.operations.get(selection.key);
      if (operation) addOperation(operation);
      break;
    }
    case 'document':
      for (const operation of scope.document(selection.id)?.operations ?? [])
        addOperation(operation);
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
        for (const operation of scope.document(edge.documentId)?.operations ?? [])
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

/** Only what is missing: interactions without a contract and unused operations. */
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

/**
 * Each contract as a box with its operations between the components that use them, on the
 * left, and the component that offers it, on the right; interactions no document describes
 * as red dashed lines between the components.
 */
export default function ContractGraph({
  selection,
  selectionHref,
  onSelect,
  state,
  onStateChange,
}: ContractRendererProps) {
  const scope = useContracts();
  const show =
    SHOWS.find((item) => item.param !== undefined && item.param === state['family'])?.value ??
    'all';
  const gapsOnly = state['gaps'] === 'only';
  const change = (next: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...state, ...next }))
      if (value !== undefined) merged[key] = value;
    onStateChange(merged, { replace: true });
  };
  const [hover, setHover] = useState<ContractSelection>();
  const whole = useMemo(() => graphFor(scope, show), [scope, show]);
  // A large graph is drawn around the selection only, or not until something is chosen.
  const partial = tooLarge(whole);
  const anchor = partial ? anchorOf(scope, selection) : undefined;
  const graph = useMemo(
    () => (partial ? (anchor ? graphAround(whole, anchor) : undefined) : whole),
    [whole, partial, anchor],
  );
  const [laid, setLaid] = useState<{ graph: Graph; laid: Laid }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!graph) return;
    let current = true;
    setFailed(false);
    layoutGraph(graph, layoutInWorker).then(
      (result) => {
        if (current) setLaid({ graph, laid: result });
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [graph]);

  const focus = useMemo(
    () =>
      graph &&
      (focusOf(scope, hover ?? selection, graph) ?? (gapsOnly ? gapFocus(graph) : undefined)),
    [scope, hover, selection, graph, gapsOnly],
  );
  const unused = scope.unused.length;
  const gaps = scope.gaps.length;
  const documented = scope.byInteraction.size;
  const firstGap = scope.gaps[0];
  const firstUnused = scope.unused[0];

  return (
    <div className="cgr-view">
      <div className="graph-bar">
        <div className="segmented" role="group" aria-label="Which documents">
          {SHOWS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={show === item.value}
              onClick={() => change({ family: item.param })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="graph-stats">
          <span>
            {count(scope.documents.length, 'document')} ·{' '}
            {count(scope.operations.size, 'operation')} · {count(documented, 'interaction')}
          </span>
          {firstGap && (
            <a
              className="stat stat-gap"
              href={selectionHref({ type: 'gap', id: firstGap.interactionId })}
            >
              {gaps} without a contract
            </a>
          )}
          {graph && partial && (
            <span className="stat-partial">
              Around the selection{' '}
              <Hint label="Why not all">
                {whole.documents.length} documents are too many for one graph.
              </Hint>
            </span>
          )}
          {firstUnused && (
            <a
              className="stat stat-unused"
              href={selectionHref({ type: 'operation', key: firstUnused.key })}
            >
              {unused} unused
            </a>
          )}
        </p>
        <label className="graph-toggle">
          <input
            type="checkbox"
            checked={gapsOnly}
            onChange={(event) => change({ gaps: event.target.checked ? 'only' : undefined })}
          />
          Gaps only
        </label>
      </div>
      <div className="workspace">
        <div className="stage">
          {!graph && <DocumentChooser documents={whole.documents} selectionHref={selectionHref} />}
          {graph && failed && (
            <p className="dm-status dm-failed" role="alert">
              The graph could not be drawn; the reference shows the same contracts.
            </p>
          )}
          {graph && !failed && laid?.graph !== graph && (
            <p className="dm-status" role="status">
              Drawing the contracts…
            </p>
          )}
          {graph && laid && laid.graph === graph && (
            <GraphView
              graph={graph}
              laid={laid.laid}
              focus={focus}
              selection={selection}
              onSelect={(next) => onSelect(next)}
              onHover={setHover}
            />
          )}
          <Legend />
        </div>
        <ContractPanel
          selection={selection}
          selectionHref={selectionHref}
          empty={
            <>
              Each box in the middle is a contract with its operations. Lines come in from the
              components that use an operation and go out to the component that offers it. Red
              dashed lines are interactions no document describes; amber rows are operations nothing
              uses. Select anything to see the details.
            </>
          }
        />
      </div>
    </div>
  );
}

/** The documents to pick from, when the graph would be too large to draw them all. */
function DocumentChooser({
  documents,
  selectionHref,
}: {
  documents: Graph['documents'];
  selectionHref: ContractRendererProps['selectionHref'];
}) {
  const scope = useContracts();
  const sorted = useMemo(
    () => [...documents].sort((a, b) => a.name.localeCompare(b.name)),
    [documents],
  );
  return (
    <div className="graph-chooser">
      <p>
        Pick a document{' '}
        <Hint label="Why not all">
          {documents.length} documents with {scope.operations.size} operations are too many for one
          graph. Pick a document, or a component in the reference view, and the graph shows what is
          around it.
        </Hint>
      </p>
      <ul>
        {sorted.map((document) => {
          const users = new Set(
            document.operations.flatMap((operation) => operation.uses.map((use) => use.user)),
          );
          return (
            <li key={document.id} data-item={`document:${document.id}`}>
              <a
                href={selectionHref({ type: 'document', id: document.id })}
                data-item-label
                data-item-target
              >
                {document.name}
              </a>{' '}
              <span className="muted">
                {document.operations.length} operation
                {document.operations.length === 1 ? '' : 's'} · {users.size} user
                {users.size === 1 ? '' : 's'}
              </span>
            </li>
          );
        })}
      </ul>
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
  const scope = useContracts();
  const stage = useRef<HTMLDivElement>(null);
  const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown>>(undefined);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);

  const move = (target: ZoomTransform, animate: boolean) => {
    const element = stage.current;
    const zoomer = behavior.current;
    if (!element || !zoomer) return;
    const selected = select(element);
    if (!animate || reduced()) {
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
    move(zoomIdentity.translate(x, (height - laid.height * k) / 2).scale(k), false);
  };

  /** Puts a point of the drawing in the middle of the view. */
  const center = (point: { x: number; y: number }, animate = true) => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const k = zoomTransform(element).k;
    move(
      zoomIdentity.translate(width / 2 - point.x * k, height / 2 - point.y * k).scale(k),
      animate,
    );
  };

  /** Brings a box into view when it is outside. */
  const reveal = (box: { x: number; y: number; width: number; height: number }, animate = true) => {
    const element = stage.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const { x, y, k } = zoomTransform(element);
    const left = box.x * k + x;
    const top = box.y * k + y;
    const inside =
      left >= 0 && top >= 0 && left + box.width * k <= width && top + box.height * k <= height;
    if (inside) return;
    center({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, animate);
  };

  useEffect(() => {
    const element = stage.current;
    if (!element) return undefined;
    const zoomer = zoom<HTMLDivElement, unknown>()
      .scaleExtent([0.25, 2])
      .on('zoom', (event: { transform: ZoomTransform }) => setTransform(event.transform));
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    return () => {
      select(element).on('.zoom', null);
    };
  }, []);

  const boxOf = (item: ContractSelection | undefined) => {
    if (!item) return undefined;
    switch (item.type) {
      case 'component':
        return laid.boxes.get(item.id);
      case 'operation':
        return laid.rows.get(item.key);
      case 'document':
        return laid.boxes.get(`doc:${item.id}`);
      case 'gap': {
        const gap = graph.gaps.find((edge) =>
          edge.uses.some((use) => use.interactionId === item.id),
        );
        return gap ? laid.boxes.get(gap.from) : undefined;
      }
    }
  };

  // A new drawing starts at its beginning, or at the selection of the address.
  useEffect(() => {
    start();
    const box = boxOf(selection);
    if (box) reveal(box, false);
    // Only a new drawing starts over.
  }, [laid]);

  // Whatever is selected, in the panel or here, comes into view.
  const target = boxOf(selection);
  useEffect(() => {
    if (target) reveal(target);
  }, [target]);

  // Lets the journeys bring an item into view.
  useEffect(() => {
    const element = stage.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (item) => {
        const split = item.indexOf(':');
        const type = item.slice(0, split);
        const id = item.slice(split + 1);
        const box = boxOf(
          type === 'operation'
            ? { type: 'operation', key: id }
            : type === 'document' || type === 'gap' || type === 'component'
              ? { type, id }
              : undefined,
        );
        if (box) reveal(box, false);
      },
    });
  });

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
      className="graph-stage cgr-stage"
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
                id={`cgr-arrow-${kind}`}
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
                markerEnd={`url(#cgr-arrow-${state ? 'lit' : 'use'})`}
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
                markerEnd="url(#cgr-arrow-gap)"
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
                  data-item={`gap:${use.interactionId}`}
                  aria-current={
                    isSelected({ type: 'gap', id: use.interactionId }) ? 'true' : undefined
                  }
                  aria-pressed={isSelected({ type: 'gap', id: use.interactionId })}
                  onClick={() => onSelect({ type: 'gap', id: use.interactionId })}
                  onMouseEnter={() => onHover({ type: 'gap', id: use.interactionId })}
                  onMouseLeave={() => onHover(undefined)}
                >
                  <span data-item-label>{use.name}</span>
                </button>
              ))}
            </span>
          );
        })}

        {graph.components.map((id) => {
          const box = laid.boxes.get(id);
          const component = scope.model.components.get(id);
          if (!box || !component) return null;
          return (
            <button
              key={id}
              type="button"
              className={`graph-component s${scope.slotOf(id)}${nodeState(id)}`}
              style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
              data-item={`component:${id}`}
              aria-current={isSelected({ type: 'component', id }) ? 'true' : undefined}
              aria-pressed={isSelected({ type: 'component', id })}
              onClick={() => onSelect({ type: 'component', id })}
              onMouseEnter={() => onHover({ type: 'component', id })}
              onMouseLeave={() => onHover(undefined)}
            >
              <KindIcon kind={component.kind} size={20} />
              <span className="graph-component-text">
                <strong data-item-label>{component.name}</strong>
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
              data-item={`document:${document.id}`}
              aria-current={isSelected({ type: 'document', id: document.id }) ? 'true' : undefined}
            >
              <button
                type="button"
                className="graph-document-head"
                data-item-target
                aria-pressed={isSelected({ type: 'document', id: document.id })}
                onClick={() => onSelect({ type: 'document', id: document.id })}
                onMouseEnter={() => onHover({ type: 'document', id: document.id })}
                onMouseLeave={() => onHover(undefined)}
              >
                <span className="graph-document-meta">
                  <FormatBadge document={document} />
                  {document.version && <span>v{document.version.replace(/^v/, '')}</span>}
                </span>
                <strong data-item-label>{document.name}</strong>
              </button>
              <ul>
                {document.operations.map((operation) => {
                  const rowLit = focus?.rows.has(operation.key);
                  const selected = isSelected({ type: 'operation', key: operation.key });
                  return (
                    <li
                      key={operation.key}
                      data-item={`operation:${operation.key}`}
                      aria-current={selected ? 'true' : undefined}
                    >
                      <button
                        type="button"
                        className={`graph-row${operation.uses.length === 0 ? ' is-unused' : ''}${rowLit === true ? ' is-lit' : rowLit === false && focus ? ' is-dim' : ''}`}
                        title={operation.title}
                        data-item-target
                        aria-pressed={selected}
                        onClick={() => onSelect({ type: 'operation', key: operation.key })}
                        onMouseEnter={() => onHover({ type: 'operation', key: operation.key })}
                        onMouseLeave={() => onHover(undefined)}
                      >
                        <OperationBadge operation={operation} />
                        <span className="graph-row-name" data-item-label>
                          {operation.name}
                        </span>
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
          {'−'}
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
  const scope = useContracts();
  const width = 200;
  const scale = width / Math.max(laid.width, 1);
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
        .filter(([key]) => scope.operations.get(key)?.uses.length === 0)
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
    <Bubble label="Legend" className="legend graph-legend" above>
      <ul>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H31" className="edge edge-use" markerEnd="url(#cgr-arrow-use)" />
          </svg>
          Uses the operation
        </li>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H33" className="edge edge-offer" />
          </svg>
          Offered or carried by
        </li>
        <li>
          <svg width="34" height="10" aria-hidden="true">
            <path d="M1,5 H31" className="edge edge-gap" />
          </svg>
          No contract
        </li>
        <li>
          <span className="legend-unused">unused</span> Nothing uses it
        </li>
      </ul>
      <p className="muted">Without database access</p>
    </Bubble>
  );
}
