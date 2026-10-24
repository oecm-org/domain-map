import {
  componentInventory,
  componentVersions,
  componentMatches,
  COVERAGE_LEVELS,
  sourceAgeInDays,
  type DatasetModel,
  type FilterContext,
  type InventoryRow,
} from '@domain-map/core';
import { useEffect, useMemo, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { buildHash, navigate, routeHash, useRoute } from '../app/router.ts';
import { COVERAGE_TEXT, CoverageBadge } from '../components/CoverageBadge.tsx';
import { LifecycleBadge } from '../components/LifecycleBadge.tsx';
import { useHref } from '../components/links.tsx';
import { presenceText } from '../components/Presence.tsx';
import { ageText, SourceCommit, sourceLabel, SourceVersion } from '../components/Sources.tsx';
import { kindInfo } from '../diagram/kinds.tsx';

type Column =
  | 'name'
  | 'domain'
  | 'kind'
  | 'technology'
  | 'coverage'
  | 'lifecycle'
  | 'environments'
  | 'protocols'
  | 'contracts';

const COLUMNS: readonly { id: Column; label: string }[] = [
  { id: 'name', label: 'Component' },
  { id: 'domain', label: 'Domain' },
  { id: 'kind', label: 'Kind' },
  { id: 'technology', label: 'Technology' },
  { id: 'coverage', label: 'Coverage' },
  { id: 'lifecycle', label: 'Lifecycle' },
  { id: 'environments', label: 'Environments' },
  { id: 'protocols', label: 'Protocols' },
  { id: 'contracts', label: 'Contracts' },
];

const LIFECYCLES = [
  ['active', 'Active'],
  ['deprecated', 'Deprecated'],
  ['retired', 'Retired'],
  ['peripheral', 'Peripheral'],
] as const;

const CONTRACTS = [
  ['documented', 'Described by a contract'],
  ['missing', 'Called without a contract'],
  ['none', 'Neither'],
] as const;

/**
 * Every component in one table with what the dataset knows about it: its domain, kind and
 * technology, how well it is known and why, whether it is in use, in which environments it exists
 * and where it runs, what it speaks and what describes it; how many are known how well, and the
 * sources the dataset rests on. The environment and the filters of the top bar narrow it as they
 * narrow every page, and take it to the map; a search and the lifecycle, contract and environment
 * filters work on this page only. A column's header sorts by it.
 */
export function InventoryView() {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  const { params } = route;
  const all = useMemo(() => componentInventory(model), [model]);
  const lifecycle = params.get('lifecycle') ?? '';
  const contract = params.get('contract') ?? '';
  const presence = params.get('presence') ?? '';
  const query = params.get('q') ?? '';
  const sort = params.get('sort') ?? 'domain';
  const set = (key: string, value: string) =>
    navigate(routeHash(route, { [key]: value || undefined }), { replace: true });

  // The search field answers as one types and keeps what it says in the address.
  const [typed, setTyped] = useState(query);
  useEffect(() => setTyped(query), [query]);

  const rows = useMemo(
    () =>
      all
        .filter((row) => fits(row, model, context, { lifecycle, contract, presence, query }))
        .sort(compareBy(sort, model)),
    [all, model, context, lifecycle, contract, presence, query, sort],
  );
  const local = Boolean(lifecycle || contract || presence || query);
  const info = model.dataset.dataset;
  const sources = model.dataset.sources ?? [];
  const now = new Date();
  // How many components are known how well, among those the filters of the top bar keep.
  const levels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of all) {
      const component = model.components.get(row.id);
      if (
        !component ||
        !componentMatches(component, { ...context, filter: { ...context.filter, coverage: [] } })
      )
        continue;
      const level = row.coverage ?? 'unstated';
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    return counts;
  }, [all, model, context]);

  return (
    <section aria-labelledby="inventory-title">
      <header className="view-header">
        <h1 id="inventory-title">Inventory</h1>
        <p className="lead">
          Every component with what the dataset knows about it. The environment and the filters
          above narrow it as they narrow every page; the search and this page's own filters work
          here only. A component is covered when its own code or configuration was analyzed,
          partially covered when it is described from indirect sources, uncovered when it is known
          to exist but nothing specific enough is known yet. The dataset describes what is known; it
          is not a guaranteed complete inventory.
        </p>
        {(info.revision || info.generatedAt || info.generator) && (
          <p className="muted">
            {[
              info.revision && `Revision ${info.revision}`,
              info.generatedAt && `generated ${info.generatedAt}`,
              info.generator && `by ${info.generator.name}`,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        )}
      </header>
      <div className="inventory-controls" role="group" aria-label="Narrow the inventory">
        <label className="filter">
          <span>Search</span>
          <input
            type="search"
            value={typed}
            placeholder="Name, ID, alias or technology"
            onChange={(event) => {
              setTyped(event.target.value);
              set('q', event.target.value.trim());
            }}
          />
        </label>
        <label className={lifecycle ? 'filter filter-active' : 'filter'}>
          <span>Lifecycle</span>
          <select value={lifecycle} onChange={(event) => set('lifecycle', event.target.value)}>
            <option value="">All</option>
            {LIFECYCLES.map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className={contract ? 'filter filter-active' : 'filter'}>
          <span>Contracts</span>
          <select value={contract} onChange={(event) => set('contract', event.target.value)}>
            <option value="">All</option>
            {CONTRACTS.map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        </label>
        {model.environments.size > 1 && (
          <label className={presence ? 'filter filter-active' : 'filter'}>
            <span>Environments</span>
            <select value={presence} onChange={(event) => set('presence', event.target.value)}>
              <option value="">All</option>
              <option value="partial">Not in every environment</option>
            </select>
          </label>
        )}
      </div>
      <p className="inventory-coverage">
        <span className="muted">Coverage:</span>{' '}
        {COVERAGE_LEVELS.map((level, index) => (
          <span key={level}>
            {index > 0 && ' · '}
            <a
              href={routeHash(route, { coverage: level })}
              aria-current={context.filter.coverage?.includes(level) ? 'true' : undefined}
              title={COVERAGE_TEXT[level].title}
            >
              {levels.get(level) ?? 0} {COVERAGE_TEXT[level].label}
            </a>
          </span>
        ))}
        {(levels.get('unstated') ?? 0) > 0 && (
          <span className="muted"> · {levels.get('unstated')} not stated</span>
        )}
      </p>
      <p className="inventory-summary" role="status">
        {rows.length === all.length
          ? `${all.length} components`
          : `${rows.length} of ${all.length} components`}
        {hasActiveFilter(context.filter) || local ? ' match the filters' : ''}.{' '}
        <a href={buildHash([], params)}>Show them on the map</a>
        {local && (
          <span className="muted">
            {' '}
            with the filters above; the search and this page's filters stay here.
          </span>
        )}
      </p>
      <div className="inventory-scroll">
        <table className="inventory-table">
          <thead>
            <tr>
              {COLUMNS.map((column) => {
                const state =
                  sort === column.id
                    ? 'ascending'
                    : sort === `-${column.id}`
                      ? 'descending'
                      : 'none';
                return (
                  <th key={column.id} scope="col" aria-sort={state}>
                    <button
                      type="button"
                      onClick={() =>
                        set('sort', state === 'ascending' ? `-${column.id}` : column.id)
                      }
                    >
                      {column.label}
                      <span aria-hidden="true">
                        {state === 'ascending' ? ' ▲' : state === 'descending' ? ' ▼' : ''}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} data-component-id={row.id}>
                <td>
                  <a href={href(['component', row.id])}>{row.name}</a>
                  {row.purpose && <span className="inventory-purpose">{row.purpose}</span>}
                </td>
                <td>{domainName(model, row.domainId)}</td>
                <td>{kindInfo(row.kind).label}</td>
                <td>{row.technology}</td>
                <td>
                  <CoverageBadge status={row.coverage ? { coverage: row.coverage } : {}} />
                  {behind(model, row.id) && (
                    <span className="inventory-note inventory-behind">{behind(model, row.id)}</span>
                  )}
                  {model.components.get(row.id)?.coverageNote && (
                    <span className="inventory-note">
                      {model.components.get(row.id)?.coverageNote}
                    </span>
                  )}
                </td>
                <td>
                  <LifecycleBadge
                    component={{
                      ...(row.lifecycle === 'active' ? {} : { lifecycle: row.lifecycle }),
                      peripheral: row.peripheral,
                    }}
                  />
                </td>
                <td>
                  {presenceOf(model, row)}
                  <span className="inventory-note">
                    {row.environments.length > 0
                      ? `runs in ${row.environments
                          .map((id) => model.environments.get(id)?.name ?? id)
                          .join(', ')}`
                      : 'no recorded place'}
                  </span>
                </td>
                <td>{row.protocols.join(', ')}</td>
                <td>
                  {row.documents.map((id, index) => (
                    <span key={id}>
                      {index > 0 && ', '}
                      <a href={href(['contract', id])}>{model.documents.get(id)?.name ?? id}</a>
                    </span>
                  ))}
                  {row.gaps > 0 && (
                    <span className="badges">
                      <span
                        className="badge badge-warning"
                        title="Interactions that reach it, which no contract describes"
                      >
                        {row.gaps} without a contract
                      </span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty">No component matches the filters.</p>}

      <section className="card inventory-sources" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        {sources.length === 0 ? (
          <p className="empty">No sources are listed.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Version</th>
                <th scope="col">Commit</th>
                <th scope="col">Read</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((source) => {
                const age = sourceAgeInDays(source, now);
                return (
                  <tr key={source.id}>
                    <td>
                      {sourceLabel(model, source)}
                      {source.description && source.repositoryId && (
                        <div className="muted">{source.description}</div>
                      )}
                    </td>
                    <td>{source.kind}</td>
                    <td>
                      <SourceVersion model={model} source={source} />
                    </td>
                    <td>
                      <SourceCommit model={model} source={source} />
                    </td>
                    <td>
                      {source.capturedAt ?? ''}
                      {age !== undefined && <div className="muted">{ageText(age)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}

/** Where a version runs that a component's description was not read at, in a few words. */
function behind(model: DatasetModel, id: string): string | undefined {
  const versions = componentVersions(model, id);
  if (versions.newer.length === 0) return undefined;
  const where = versions.newer
    .map(
      (item) =>
        `${item.version} in ${item.environmentId === undefined ? 'every environment' : (model.environments.get(item.environmentId)?.name ?? item.environmentId)}`,
    )
    .join(', ');
  return `May be out of date: ${where} runs; described from ${versions.described
    .map((item) => item.version)
    .join(', ')}.`;
}

/** Where a component exists: in every environment, or as it says. */
function presenceOf(model: DatasetModel, row: InventoryRow): string {
  if (model.environments.size === 0) return '';
  if (row.presentIn.length === model.environments.size) return 'All';
  const component = model.components.get(row.id);
  return (component && presenceText(model, component)) ?? '';
}

function domainName(model: DatasetModel, id: string | undefined): string {
  return id === undefined ? 'No domain' : (model.domains.get(id)?.name ?? id);
}

/**
 * Whether a row is in the inventory: its component fits the filters of the top bar, it runs in
 * the environment chosen and speaks a protocol chosen, and it fits the filters of this page.
 */
function fits(
  row: InventoryRow,
  model: DatasetModel,
  context: FilterContext,
  page: { lifecycle: string; contract: string; presence: string; query: string },
): boolean {
  const component = model.components.get(row.id);
  if (!component || !componentMatches(component, context)) return false;
  const { filter } = context;
  const protocols = filter.protocols ?? [];
  if (protocols.length > 0 && !row.protocols.some((item) => protocols.includes(item))) return false;
  if (page.lifecycle === 'peripheral' && !row.peripheral) return false;
  if (page.lifecycle && page.lifecycle !== 'peripheral' && row.lifecycle !== page.lifecycle)
    return false;
  if (page.contract === 'documented' && row.documents.length === 0) return false;
  if (page.contract === 'missing' && row.gaps === 0) return false;
  if (page.contract === 'none' && (row.documents.length > 0 || row.gaps > 0)) return false;
  if (page.presence === 'partial' && row.presentIn.length === model.environments.size) return false;
  const words = page.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [
    row.name,
    row.id,
    row.technology,
    ...(component.aliases ?? []),
    ...(component.codenames ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

const COVERAGE_ORDER = ['uncovered', 'partial', 'covered'];
const LIFECYCLE_ORDER = ['retired', 'deprecated', 'active'];

/** Orders rows by a column, "-column" the other way; ties go by domain, then by name. */
function compareBy(sort: string, model: DatasetModel) {
  const descending = sort.startsWith('-');
  const column = (descending ? sort.slice(1) : sort) as Column;
  const text = (row: InventoryRow): string | number => {
    switch (column) {
      case 'name':
        return row.name;
      case 'domain':
        return domainName(model, row.domainId);
      case 'kind':
        return kindInfo(row.kind).label;
      case 'technology':
        return row.technology;
      case 'coverage':
        return row.coverage ? COVERAGE_ORDER.indexOf(row.coverage) : COVERAGE_ORDER.length;
      case 'lifecycle':
        return LIFECYCLE_ORDER.indexOf(row.lifecycle) * 2 + (row.peripheral ? 0 : 1);
      case 'environments':
        return row.presentIn.length * 100 + row.environments.length;
      case 'protocols':
        return row.protocols.join(', ');
      case 'contracts':
        return -(row.gaps * 1000 + row.documents.length);
      default:
        return domainName(model, row.domainId);
    }
  };
  const order = (a: string | number, b: string | number) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
  return (a: InventoryRow, b: InventoryRow) => {
    const first = order(text(a), text(b)) * (descending ? -1 : 1);
    return (
      first ||
      domainName(model, a.domainId).localeCompare(domainName(model, b.domainId)) ||
      a.name.localeCompare(b.name)
    );
  };
}
