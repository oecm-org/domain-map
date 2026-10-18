import { summarizeCounts, type Count } from '@domain-map/core';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useModel } from '../../app/dataset.tsx';
import { navigate, parseHash, routeHash } from '../../app/router.ts';
import { KindBadge } from '../../components/links.tsx';
import { DIAGRAM_CLASS, registerController } from '../../diagram/registry.ts';
import type { GraphEdge } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';
import {
  cellKey,
  componentRow,
  domainMatrix,
  heat,
  parseCell,
  type DomainMatrix,
  type MatrixCell,
} from './matrix.ts';
import './matrix.css';

/**
 * The domains against each other: a row for each domain that calls, sends to or uses, a column
 * for each domain on the other end, and in each cell how many interactions run that way. A row
 * opens into its components; a cell opens into the connections behind it.
 */
export default function MatrixGraph(props: GraphRendererProps) {
  const { graph, state, onStateChange, onSelectDomain, selection } = props;
  const matrix = useMemo(() => domainMatrix(graph), [graph]);
  const container = useRef<HTMLDivElement>(null);
  const open = useMemo(() => new Set((state['open'] ?? '').split(',').filter(Boolean)), [state]);
  const cell = parseCell(state['cell']);
  // A component asked for by the test controller, scrolled to once its row is drawn.
  const [wanted, setWanted] = useState<string>();

  const setState = (changes: Record<string, string | undefined>) => {
    const next: Record<string, string> = { ...state };
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === '') delete next[key];
      else next[key] = value;
    }
    onStateChange(next, { replace: true });
  };
  const toggleRow = (id: string) => {
    const rows = new Set(open);
    if (rows.has(id)) rows.delete(id);
    else rows.add(id);
    setState({ open: [...rows].join(',') });
  };
  const toggleCell = (key: string) => setState({ cell: state['cell'] === key ? undefined : key });
  const selectDomain = (id: string) => {
    if (onSelectDomain) return onSelectDomain(id);
    const route = parseHash(window.location.hash);
    navigate(routeHash(route, { domain: id }));
  };

  // The test controller opens the row of a component and scrolls it into view.
  const latest = useRef({ matrix, open, setState });
  latest.current = { matrix, open, setState };
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (key) => {
        const { matrix: current, open: rows, setState: update } = latest.current;
        const domain = current.domainOf.get(key);
        if (domain === undefined) return;
        if (!rows.has(domain)) update({ open: [...rows, domain].join(',') });
        setWanted(key);
      },
    });
  }, []);
  useEffect(() => {
    if (wanted === undefined) return;
    const row = container.current?.querySelector(`[data-component-id="${CSS.escape(wanted)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center', inline: 'nearest' });
    setWanted(undefined);
  });

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

  const selectedDomain = selection?.kind === 'domain' ? selection.id : undefined;
  const nameOf = (id: string) =>
    matrix.domains.find((domain) => domain.id === id)?.name ??
    graph.nodes.find((node) => node.id === id)?.name ??
    id;
  const rowName = (row: string) =>
    row.startsWith('component:') ? nameOf(row.slice('component:'.length)) : nameOf(row);
  const columnTotal = (to: string) =>
    matrix.domains.reduce(
      (sum, from) => sum + (matrix.cells.get(cellKey(from.id, to))?.count ?? 0),
      0,
    );
  const rowTotal = (row: string, cells: ReadonlyMap<string, MatrixCell>) =>
    matrix.domains.reduce((sum, to) => sum + (cells.get(cellKey(row, to.id))?.count ?? 0), 0);
  const total = matrix.domains.reduce((sum, to) => sum + columnTotal(to.id), 0);
  const chosen =
    cell &&
    (cell.from.startsWith('component:') ? matrix.componentCells : matrix.cells).get(
      cellKey(cell.from, cell.to),
    );

  return (
    <div ref={container} className={`${DIAGRAM_CLASS} gmx-graph`}>
      <p className="dm-note">
        Each row calls, sends to or uses the domains in the columns; a cell counts the interactions
        that way. Open a row for its components and a cell for the connections behind it.
      </p>
      <div className="gmx-scroll">
        <table className="gmx-table">
          <caption className="gmx-caption">
            Interactions between domains, from the domain of the row to the domain of the column
          </caption>
          <thead>
            <tr>
              <th scope="col" className="gmx-corner">
                <span className="muted">From ↓ to →</span>
              </th>
              {matrix.domains.map((domain) => (
                <th
                  key={domain.id}
                  scope="col"
                  className={`gmx-column${domain.id === selectedDomain ? ' gmx-is-selected' : ''}`}
                  title={domain.name}
                >
                  <span>{domain.name}</span>
                </th>
              ))}
              <th scope="col" className="gmx-column gmx-total">
                <span>All</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {matrix.domains.map((domain) => {
              const components = matrix.members.get(domain.id) ?? [];
              const expanded = open.has(domain.id);
              return (
                <Fragment key={domain.id}>
                  <tr
                    className={`gmx-domain${domain.id === selectedDomain ? ' gmx-is-selected' : ''}`}
                  >
                    <th scope="row">
                      <button
                        type="button"
                        className="toggle"
                        aria-expanded={expanded}
                        aria-label={`${expanded ? 'Hide' : 'Show'} the ${components.length} components of ${domain.name}`}
                        onClick={() => toggleRow(domain.id)}
                      >
                        {expanded ? '▾' : '▸'}
                      </button>{' '}
                      <button
                        type="button"
                        className="link-button gmx-domain-name"
                        onClick={() => selectDomain(domain.id)}
                      >
                        {domain.name}
                      </button>{' '}
                      <span className="muted">{components.length}</span>
                    </th>
                    <Cells
                      row={domain.id}
                      cells={matrix.cells}
                      matrix={matrix}
                      chosen={state['cell']}
                      describe={(to) => `from ${domain.name} to ${nameOf(to)}`}
                      onToggle={toggleCell}
                    />
                    <td className="gmx-total">{rowTotal(domain.id, matrix.cells) || ''}</td>
                  </tr>
                  {expanded &&
                    components.map((node) => (
                      <tr key={node.id} className="gmx-component" data-component-id={node.id}>
                        <th scope="row">
                          <button
                            type="button"
                            className="link-button"
                            data-node-target
                            data-node-label
                            onClick={() => props.onSelectComponent(node.id)}
                          >
                            {node.name}
                          </button>{' '}
                          <KindBadge kind={node.kind} />
                        </th>
                        <Cells
                          row={componentRow(node.id)}
                          cells={matrix.componentCells}
                          matrix={matrix}
                          chosen={state['cell']}
                          describe={(to) => `from ${node.name} to ${nameOf(to)}`}
                          onToggle={toggleCell}
                        />
                        <td className="gmx-total">
                          {rowTotal(componentRow(node.id), matrix.componentCells) || ''}
                        </td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All</th>
              {matrix.domains.map((domain) => (
                <td key={domain.id} className="gmx-total">
                  {columnTotal(domain.id) || ''}
                </td>
              ))}
              <td className="gmx-total">{total || ''}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {cell && chosen && (
        <CellDetails
          title={`From ${rowName(cell.from)} to ${nameOf(cell.to)}`}
          cell={chosen}
          props={props}
          onClose={() => setState({ cell: undefined })}
        />
      )}
    </div>
  );
}

function Cells({
  row,
  cells,
  matrix,
  chosen,
  describe,
  onToggle,
}: {
  row: string;
  cells: ReadonlyMap<string, MatrixCell>;
  matrix: DomainMatrix;
  chosen: string | undefined;
  describe(to: string): string;
  onToggle(key: string): void;
}) {
  return matrix.domains.map((to) => {
    const key = cellKey(row, to.id);
    const count = cells.get(key)?.count ?? 0;
    const own = row === to.id || matrix.domainOf.get(row.slice('component:'.length)) === to.id;
    if (count === 0) return <td key={to.id} className={own ? 'gmx-own' : undefined} />;
    return (
      <td key={to.id} className={own ? 'gmx-own' : undefined}>
        <button
          type="button"
          className={`gmx-cell gmx-heat-${own ? 0 : heat(count, matrix.max)}`}
          aria-pressed={chosen === key}
          aria-label={`${count} interaction${count === 1 ? '' : 's'} ${describe(to.id)}`}
          onClick={() => onToggle(key)}
        >
          {count}
        </button>
      </td>
    );
  });
}

/** The connections behind a cell, the busiest first, each opening into its interactions. */
function CellDetails({
  title,
  cell,
  props,
  onClose,
}: {
  title: string;
  cell: MatrixCell;
  props: GraphRendererProps;
  onClose(): void;
}) {
  const { model } = useModel();
  const edges = [...cell.edges].sort(
    (a, b) => b.interactionIds.length - a.interactionIds.length || a.key.localeCompare(b.key),
  );
  const protocols = new Map<string, number>();
  for (const edge of edges)
    for (const item of edge.protocols)
      protocols.set(item.value, (protocols.get(item.value) ?? 0) + item.count);
  const counts: Count[] = [...protocols].map(([value, count]) => ({ value, count }));
  const name = (id: string) => model.components.get(id)?.name ?? id;
  return (
    <section className="gmx-details" aria-label={title}>
      <header>
        <h3>{title}</h3>
        <button type="button" className="link-button small" onClick={onClose}>
          Close
        </button>
      </header>
      <p className="muted">
        {cell.count} interaction{cell.count === 1 ? '' : 's'} in {edges.length} connection
        {edges.length === 1 ? '' : 's'}: {summarizeCounts(counts)}
      </p>
      <ul className="edge-list">
        {edges.map((edge) => (
          <Connection key={edge.key} edge={edge} name={name} props={props} />
        ))}
      </ul>
    </section>
  );
}

function Connection({
  edge,
  name,
  props,
}: {
  edge: GraphEdge;
  name(id: string): string;
  props: GraphRendererProps;
}) {
  const { model } = useModel();
  const expanded = props.expandedEdges.has(edge.key);
  const count = edge.interactionIds.length;
  return (
    <li
      className="edge"
      data-edge-key={edge.key}
      data-source-id={edge.sourceId}
      data-target-id={edge.targetId}
      data-interaction-count={count}
    >
      <button
        type="button"
        className="toggle"
        data-edge-toggle
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${count} interactions from ${name(edge.sourceId)} to ${name(edge.targetId)}`}
        onClick={() => props.onToggleEdge(edge.key)}
      >
        {expanded ? '▾' : '▸'}
      </button>
      <button
        type="button"
        className="link-button"
        onClick={() => props.onSelectComponent(edge.sourceId)}
      >
        {name(edge.sourceId)}
      </button>
      <span className="arrow" aria-hidden="true">
        {'→'}
      </span>
      <button
        type="button"
        className="link-button"
        onClick={() => props.onSelectComponent(edge.targetId)}
      >
        {name(edge.targetId)}
      </button>
      <span className="edge-summary">
        {count} interaction{count === 1 ? '' : 's'}: {summarizeCounts(edge.protocols)}
      </span>
      <button
        type="button"
        className="link-button small"
        onClick={() => props.onOpenPair(edge.sourceId, edge.targetId)}
      >
        details
      </button>
      {expanded && (
        <ul className="interaction-list">
          {edge.interactionIds.map((id) => {
            const interaction = model.interactions.get(id);
            if (!interaction) return null;
            return (
              <li key={id} data-interaction-id={id}>
                <span className="interaction-name">{interaction.name ?? id}</span>
                <span className="protocol">{interaction.protocol}</span>
                <span className="pattern">{interaction.pattern}</span>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
