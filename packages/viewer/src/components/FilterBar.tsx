import { useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { buildHash, FILTER_PARAMS, navigate, useRoute, type Route } from '../app/router.ts';

const EVIDENCE_OPTIONS = [
  ['observed', 'Observed'],
  ['declared', 'Declared in code'],
  ['documented', 'Documented'],
  ['inferred', 'Inferred'],
  ['asserted', 'Asserted'],
  ['no-evidence', 'No evidence'],
  ['outdated', 'Outdated'],
  ['contradicted', 'Contradicted'],
  ['unresolved', 'Unresolved'],
] as const;

/** Filters by environment, domain, kind, technology, protocol and evidence status. */
export function FilterBar() {
  const { model } = useModel();
  const route = useRoute();

  const options = useMemo(() => {
    const sorted = (values: Iterable<string>) =>
      [...new Set(values)].sort((a, b) => a.localeCompare(b));
    const components = [...model.components.values()];
    return {
      environments: [...model.environments.values()].map((item) => [item.id, item.name] as const),
      domains: [...model.domains.values()].map((item) => [item.id, item.name] as const),
      kinds: sorted(components.map((item) => item.kind)).map((value) => [value, value] as const),
      technologies: sorted(components.flatMap((item) => Object.values(item.technology ?? {}))).map(
        (value) => [value, value] as const,
      ),
      protocols: sorted([...model.interactions.values()].map((item) => item.protocol)).map(
        (value) => [value, value] as const,
      ),
    };
  }, [model]);

  const set = (key: string, value: string) => navigate(withParam(route, key, value));
  // Renderer choices are not filters: they neither count as active nor get cleared.
  const active = FILTER_PARAMS.some((key) => route.params.get(key));

  return (
    <div className="filters" role="group" aria-label="Filters">
      <Select
        label="Environment"
        name="env"
        route={route}
        options={options.environments}
        onChange={set}
      />
      <Select label="Domain" name="domain" route={route} options={options.domains} onChange={set} />
      <Select label="Kind" name="kind" route={route} options={options.kinds} onChange={set} />
      <Select
        label="Technology"
        name="tech"
        route={route}
        options={options.technologies}
        onChange={set}
      />
      <Select
        label="Protocol"
        name="protocol"
        route={route}
        options={options.protocols}
        onChange={set}
      />
      <Select
        label="Evidence"
        name="evidence"
        route={route}
        options={EVIDENCE_OPTIONS}
        onChange={set}
      />
      {active && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            let hash = window.location.hash;
            for (const key of FILTER_PARAMS) {
              hash = withParam(parseCurrent(hash, route), key, '');
            }
            navigate(hash);
          }}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

function Select({
  label,
  name,
  route,
  options,
  onChange,
}: {
  label: string;
  name: string;
  route: Route;
  options: readonly (readonly [string, string])[];
  onChange: (name: string, value: string) => void;
}) {
  const value = route.params.get(name) ?? '';
  return (
    <label className={value ? 'filter filter-active' : 'filter'}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(name, event.target.value)}>
        <option value="">All</option>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function segmentsOf(route: Route): string[] {
  switch (route.name) {
    case 'component':
      return ['component', route.id];
    case 'pair':
      return ['pair', route.first, route.second];
    case 'diagnostics':
      return ['diagnostics'];
    default:
      return [];
  }
}

function withParam(route: Route, key: string, value: string): string {
  const params = new URLSearchParams(route.params);
  return buildHash(segmentsOf(route), params, { ...Object.fromEntries(params), [key]: value });
}

function parseCurrent(hash: string, route: Route): Route {
  const query = hash.split('?', 2)[1] ?? '';
  return { ...route, params: new URLSearchParams(query) };
}
