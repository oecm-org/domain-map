import { componentMatches, placementLabel, type DeploymentRow } from '@domain-map/core';
import { useMemo } from 'react';
import { domainSlot } from '../../diagram/colors.ts';
import { KindIcon } from '../../diagram/kinds.tsx';
import { ResourceIcon, SiteBadge } from '../icons.tsx';
import { DeploymentFrame } from '../parts.tsx';
import type { DeploymentRendererProps, DeploymentSelection } from '../renderer.ts';
import { useDeployment } from '../scope.ts';
import './matrix.css';

/** Whether a row says more than that the component is outside. */
function differs(row: DeploymentRow): boolean {
  return row.notes.some((note) => !note.startsWith('Outside'));
}

/**
 * Every component against every environment: where it runs, in which place, and what differs
 * between the environments; then the calls that exist in some environments only.
 */
export default function EnvironmentMatrix(props: DeploymentRendererProps) {
  const { context, environmentId, selection, selectionHref, state, onStateChange } = props;
  const scope = useDeployment();
  const { model } = scope;
  const onlyDifferences = state['differences'] === 'only';
  const current = scope.environment(environmentId).environment?.id;
  // A dataset without environments has one column, keyed "".
  const columns =
    scope.environments.length > 0
      ? scope.environments.map((item) => ({ id: item.id, name: item.name }))
      : [{ id: '', name: 'Every environment' }];
  const all = useMemo(
    () =>
      scope.rows().filter((row) => {
        const component = model.components.get(row.componentId);
        return component !== undefined && componentMatches(component, context);
      }),
    [scope, model, context],
  );
  const rows = onlyDifferences ? all.filter(differs) : all;
  const groups = useMemo(() => {
    const byDomain = new Map<string, DeploymentRow[]>();
    for (const row of rows) {
      const key = model.components.get(row.componentId)?.domainId ?? '';
      const list = byDomain.get(key);
      if (list) list.push(row);
      else byDomain.set(key, [row]);
    }
    return [...byDomain];
  }, [rows, model]);
  const outside = all.filter(
    (row) => model.components.get(row.componentId)?.kind === 'external-system',
  ).length;
  const unplaced = all.filter(
    (row) =>
      model.components.get(row.componentId)?.kind !== 'external-system' &&
      columns.every((column) => !row.cells[column.id]),
  ).length;
  const shown = new Set(all.map((row) => row.componentId));
  const partialCalls = [...model.interactions.values()].filter((item) => {
    const only = item.environmentIds ?? [];
    return (
      only.length > 0 &&
      only.length < scope.environments.length &&
      (shown.has(item.sourceId) || shown.has(item.targetId))
    );
  });

  return (
    <DeploymentFrame
      className="em-view"
      props={props}
      controls={
        <label>
          <input
            type="checkbox"
            checked={onlyDifferences}
            onChange={(event) =>
              onStateChange(event.target.checked ? { differences: 'only' } : {}, {
                replace: true,
              })
            }
          />
          Only what differs
        </label>
      }
    >
      <div className="em-page">
        <section className="em-summary" aria-label="Summary">
          {columns.map((column) => (
            <p key={column.id} className="em-summary-item">
              <strong>{all.filter((row) => row.cells[column.id]).length}</strong> of {all.length}{' '}
              components run in {column.name.toLowerCase()}
            </p>
          ))}
          <p className="em-summary-item is-warn">
            <strong>{unplaced}</strong> with no recorded place
          </p>
          <p className="em-summary-item">
            <strong>{outside}</strong> outside systems
          </p>
        </section>
        <div className="em-scroll">
          <table className="em-table">
            <thead>
              <tr>
                <th scope="col">Component</th>
                {columns.map((column) => (
                  <th
                    key={column.id}
                    scope="col"
                    className={column.id === current ? 'is-current' : undefined}
                  >
                    {column.name}
                  </th>
                ))}
                <th scope="col">What differs</th>
              </tr>
            </thead>
            {groups.map(([domainId, items]) => (
              <tbody key={domainId || 'none'}>
                <tr className={`em-group dp-s${domainSlot(model, domainId || undefined)}`}>
                  <th colSpan={columns.length + 2} scope="colgroup">
                    {model.domains.get(domainId)?.name ?? 'Not in a domain'}
                  </th>
                </tr>
                {items.map((row) => (
                  <Row
                    key={row.componentId}
                    row={row}
                    columns={columns}
                    current={current}
                    selection={selection}
                    selectionHref={selectionHref}
                  />
                ))}
              </tbody>
            ))}
          </table>
          {rows.length === 0 && (
            <p className="muted">
              {onlyDifferences
                ? 'Every component runs the same way in each environment.'
                : 'No component matches the filters.'}
            </p>
          )}
        </div>
        {partialCalls.length > 0 && (
          <section className="em-calls">
            <h2>Calls that exist in some environments only</h2>
            <table className="em-table">
              <thead>
                <tr>
                  <th scope="col">Call</th>
                  <th scope="col">From</th>
                  <th scope="col">To</th>
                  <th scope="col">Only in</th>
                </tr>
              </thead>
              <tbody>
                {partialCalls.map((item) => {
                  const selected = selection?.type === 'call' && selection.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={selected ? 'is-selected' : undefined}
                      data-item={`call:${item.id}`}
                      aria-current={selected ? 'true' : undefined}
                    >
                      <td>
                        <a
                          href={selectionHref({ type: 'call', id: item.id })}
                          data-item-target
                          data-item-label
                        >
                          {item.name ?? item.id}
                        </a>{' '}
                        <span className="dp-chip">{item.protocol}</span>
                      </td>
                      <td>{scope.componentName(item.sourceId)}</td>
                      <td>{scope.componentName(item.targetId)}</td>
                      <td>
                        {(item.environmentIds ?? [])
                          .map((id) => scope.environmentName(id))
                          .join(', ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </DeploymentFrame>
  );
}

function Row({
  row,
  columns,
  current,
  selection,
  selectionHref,
}: {
  row: DeploymentRow;
  columns: readonly { id: string; name: string }[];
  current: string | undefined;
  selection: DeploymentSelection | undefined;
  selectionHref: DeploymentRendererProps['selectionHref'];
}) {
  const scope = useDeployment();
  const component = scope.model.components.get(row.componentId);
  const outside = component?.kind === 'external-system';
  const placedSomewhere = columns.some((column) => row.cells[column.id]);
  const selected = selection?.type === 'component' && selection.id === row.componentId;
  return (
    <tr
      className={selected ? 'is-selected' : undefined}
      data-item={`component:${row.componentId}`}
      aria-current={selected ? 'true' : undefined}
    >
      <th scope="row" className={`em-name dp-s${scope.slotOf(row.componentId)}`}>
        <a
          href={selectionHref({ type: 'component', id: row.componentId })}
          className="em-component"
          data-item-target
        >
          <KindIcon kind={component?.kind ?? 'unknown'} size={15} />{' '}
          <span data-item-label>{component?.name ?? row.componentId}</span>
        </a>
      </th>
      {columns.map((column) => {
        const found = row.cells[column.id];
        const here = column.id === current ? ' is-current' : '';
        if (found)
          return (
            <td key={column.id} className={`em-cell${here}`}>
              <a
                href={selectionHref({ type: 'resource', id: found.resource.id })}
                className="em-resource"
              >
                <ResourceIcon kind={found.resource.kind} size={15} />
                <span>{placementLabel(found)}</span>
              </a>
              <SiteBadge site={scope.siteOfResource(found.resource.id)} />
            </td>
          );
        return (
          <td
            key={column.id}
            className={`em-cell${here} ${outside ? 'is-outside' : placedSomewhere ? 'is-gap' : 'is-unplaced'}`}
          >
            {outside ? 'outside' : placedSomewhere ? 'not running here' : 'no recorded place'}
          </td>
        );
      })}
      <td className="em-notes">
        {row.notes.length > 0 ? (
          <ul>
            {row.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : (
          <span className="muted">The same everywhere</span>
        )}
      </td>
    </tr>
  );
}
