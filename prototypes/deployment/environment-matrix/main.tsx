import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { domains, model, slotOf } from '../../shared/data.ts';
import {
  DeployDetails,
  EnvironmentSwitch,
  ResourceIcon,
  SiteBadge,
  type DeploySelection,
} from '../../shared/DeployDetails.tsx';
import {
  environments,
  isOutside,
  matrix,
  placementLabel,
  siteOf,
  type MatrixRow,
} from '../../shared/deployment.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './matrix.css';

const rows = matrix();
const oneEnvironmentCalls = [...model.interactions.values()].filter((item) => {
  const only = item.environmentIds ?? [];
  return only.length > 0 && only.length < environments.length;
});

function differs(row: MatrixRow): boolean {
  return row.notes.some((note) => !note.startsWith('Outside'));
}

function App() {
  const [environmentId, setEnvironmentId] = useState(environments[0]?.id ?? '');
  const [selection, setSelection] = useState<DeploySelection>();
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const shown = onlyDifferences ? rows.filter(differs) : rows;
  const groups = useMemo(() => {
    const byDomain = new Map<string, MatrixRow[]>();
    for (const row of shown) {
      const key = model.components.get(row.componentId)?.domainId ?? '';
      byDomain.set(key, [...(byDomain.get(key) ?? []), row]);
    }
    return [...byDomain];
  }, [shown]);
  const counts = environments.map((environment) => ({
    environment,
    placed: rows.filter((row) => row.cells[environment.id]).length,
  }));
  const unplaced = rows.filter(
    (row) => !isOutside(row.componentId) && environments.every((item) => !row.cells[item.id]),
  ).length;
  const outside = rows.filter((row) => isOutside(row.componentId)).length;

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <EnvironmentSwitch value={environmentId} onChange={setEnvironmentId} />
        <label className="toggle">
          <input
            id="only-differences"
            type="checkbox"
            checked={onlyDifferences}
            onChange={(event) => setOnlyDifferences(event.target.checked)}
          />
          Only what differs
        </label>
        <span className="hint">The highlighted column follows the environment you pick.</span>
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="matrix-page">
            <section className="summary" aria-label="Summary">
              {counts.map(({ environment, placed }) => (
                <p key={environment.id} className="summary-item">
                  <strong>{placed}</strong> of {rows.length} components run in{' '}
                  {environment.name.toLowerCase()}
                </p>
              ))}
              <p className="summary-item is-warn">
                <strong>{unplaced}</strong> with no recorded place
              </p>
              <p className="summary-item">
                <strong>{outside}</strong> outside systems
              </p>
            </section>
            <div className="table-scroll">
              <table className="env-matrix">
                <thead>
                  <tr>
                    <th scope="col">Component</th>
                    {environments.map((environment) => (
                      <th
                        key={environment.id}
                        scope="col"
                        className={environment.id === environmentId ? 'is-current' : undefined}
                      >
                        {environment.name}
                      </th>
                    ))}
                    <th scope="col">What differs</th>
                  </tr>
                </thead>
                {groups.map(([domainId, items]) => {
                  const domain = domains.find((item) => item.id === domainId);
                  return (
                    <tbody key={domainId || 'none'}>
                      <tr className={`group-row s${domain?.slot ?? 0}`}>
                        <th colSpan={environments.length + 2} scope="colgroup">
                          {domain?.name ?? 'Not in a domain'}
                        </th>
                      </tr>
                      {items.map((row) => (
                        <Row
                          key={row.componentId}
                          row={row}
                          environmentId={environmentId}
                          selection={selection}
                          onSelect={setSelection}
                        />
                      ))}
                    </tbody>
                  );
                })}
              </table>
            </div>
            <section className="calls">
              <h2>Calls that exist in one environment only</h2>
              <table className="env-calls">
                <thead>
                  <tr>
                    <th scope="col">Call</th>
                    <th scope="col">From</th>
                    <th scope="col">To</th>
                    <th scope="col">Only in</th>
                  </tr>
                </thead>
                <tbody>
                  {oneEnvironmentCalls.map((item) => (
                    <tr
                      key={item.id}
                      className={
                        selection?.type === 'crossing' && selection.id === item.id
                          ? 'is-selected'
                          : undefined
                      }
                    >
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => setSelection({ type: 'crossing', id: item.id })}
                        >
                          {item.name ?? item.id}
                        </button>{' '}
                        <span className="chip">{item.protocol}</span>
                      </td>
                      <td>{model.components.get(item.sourceId)?.name}</td>
                      <td>{model.components.get(item.targetId)?.name}</td>
                      <td>
                        {(item.environmentIds ?? [])
                          .map((id) => model.environments.get(id)?.name ?? id)
                          .join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
        <DeployDetails
          selection={selection}
          environmentId={environmentId}
          onSelect={setSelection}
        />
      </div>
    </div>
  );
}

function Row({
  row,
  environmentId,
  selection,
  onSelect,
}: {
  row: MatrixRow;
  environmentId: string;
  selection: DeploySelection | undefined;
  onSelect(selection: DeploySelection): void;
}) {
  const component = model.components.get(row.componentId);
  const outside = isOutside(row.componentId);
  const placedSomewhere = environments.some((item) => row.cells[item.id]);
  const selected = selection?.type === 'component' && selection.id === row.componentId;
  return (
    <tr className={selected ? 'is-selected' : undefined}>
      <th scope="row" className={`name-cell s${slotOf(row.componentId)}`}>
        <button
          type="button"
          className="link-button component-link"
          onClick={() => onSelect({ type: 'component', id: row.componentId })}
        >
          <KindIcon kind={component?.kind ?? 'unknown'} size={15} /> {component?.name}
        </button>
      </th>
      {environments.map((environment) => {
        const found = row.cells[environment.id];
        const current = environment.id === environmentId ? ' is-current' : '';
        if (found)
          return (
            <td key={environment.id} className={`cell${current}`}>
              <button
                type="button"
                className="link-button resource-cell"
                onClick={() => onSelect({ type: 'resource', id: found.resource.id })}
              >
                <ResourceIcon kind={found.resource.kind} size={15} />
                <span>{placementLabel(found)}</span>
              </button>
              <SiteBadge site={siteOf(row.componentId, environment.id)} />
            </td>
          );
        return (
          <td
            key={environment.id}
            className={`cell${current} ${outside ? 'is-outside' : placedSomewhere ? 'is-gap' : 'is-unplaced'}`}
          >
            {outside ? 'outside' : placedSomewhere ? 'not running here' : 'no recorded place'}
          </td>
        );
      })}
      <td className="notes">
        {row.notes.length > 0 ? (
          <ul>
            {row.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : (
          <span className="same">The same everywhere</span>
        )}
      </td>
    </tr>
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
