import { pickedComponents } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import { scopeIds, type MapScope } from '../app/scope.ts';
import { compress, describePicked, scopeTree } from './ScopePicker.tsx';
import { count } from '../components/count.ts';

/** Writes the IDs of the map's own scope to the address; none shows everything again. */
function useWriteScope() {
  const route = useRoute();
  return (ids: readonly string[]) =>
    navigate(
      routeHash(route, {
        show: ids.length > 0 ? ids.join(',') : undefined,
        ...(ids.length > 0 ? {} : { around: undefined }),
      }),
      { replace: true },
    );
}

/**
 * Under a domain, system or component selected on the map: show only it, or add it to the map's
 * own scope or take it out.
 */
export function ScopeActions({ id, name }: { id: string; name: string }) {
  const { model } = useModel();
  const route = useRoute();
  const write = useWriteScope();
  const tree = useMemo(() => scopeTree(model), [model]);
  const ids = scopeIds(route.params.get('show'));
  const picked = pickedComponents(model, ids).componentIds;
  const own = [...pickedComponents(model, [id]).componentIds];
  if (own.length === 0) return null;
  const change = (next: Set<string>) => write(compress(tree, next));
  if (ids.length === 0)
    return (
      <button
        type="button"
        className="secondary"
        onClick={() => write([id])}
        aria-label={`Show only ${name}`}
      >
        Show only
      </button>
    );
  return own.every((item) => picked.has(item)) ? (
    <button
      type="button"
      className="secondary"
      onClick={() => {
        const next = new Set(picked);
        for (const item of own) next.delete(item);
        change(next);
      }}
      aria-label={`Remove from view: ${name}`}
    >
      Remove from view
    </button>
  ) : (
    <button
      type="button"
      className="secondary"
      onClick={() => change(new Set([...picked, ...own]))}
      aria-label={`Add to view: ${name}`}
    >
      Add to view
    </button>
  );
}

/** Beside a map narrowed by hand, with nothing selected: what it holds, each to take out. */
export function ScopeSummary({ scope }: { scope: MapScope }) {
  const { model } = useModel();
  const write = useWriteScope();
  const name = (id: string) =>
    model.domains.get(id)?.name ?? model.systems.get(id)?.name ?? model.components.get(id)?.name;
  const kind = (id: string) =>
    model.domains.has(id) ? 'domain' : model.systems.has(id) ? 'system' : 'component';
  const known = scope.ids.filter((id) => name(id) !== undefined);
  return (
    <section className="inspector-scope" aria-label="Your view">
      <p className="inspector-eyebrow">Your view</p>
      <p>
        {describePicked(model, scope.ids)}: {scope.componentIds.size - scope.around.size} of{' '}
        {count(model.components.size, 'component')}
        {scope.around.size > 0 && ` + ${count(scope.around.size, 'neighbor')}`}
      </p>
      <ul className="inspector-list">
        {known.map((id) => (
          <li key={id}>
            {name(id)} <span className="muted">{kind(id)}</span>{' '}
            <button
              type="button"
              className="link-button small"
              aria-label={`Remove ${name(id) ?? id} from your view`}
              onClick={() => write(scope.ids.filter((item) => item !== id))}
            >
              remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
