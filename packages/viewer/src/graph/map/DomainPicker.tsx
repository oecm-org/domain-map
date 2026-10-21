import { useMemo } from 'react';
import { useModel } from '../../app/dataset.tsx';
import {
  domainIds,
  domainName,
  hiddenDomains,
  hidingHash,
  NO_DOMAIN_ID,
} from '../../app/hidden.ts';
import { navigate, useRoute } from '../../app/router.ts';

/**
 * Which domains the pages draw: a list to tick, folded into a button that says how many are
 * drawn. A domain hidden here, or from its right-click menu on the map, is left out of every
 * page until it is shown again.
 */
export function DomainPicker() {
  const { model } = useModel();
  const route = useRoute();
  const ids = useMemo(() => domainIds(model), [model]);
  const sizes = useMemo(() => {
    const result = new Map<string, number>();
    for (const component of model.components.values()) {
      const id = component.domainId ?? NO_DOMAIN_ID;
      result.set(id, (result.get(id) ?? 0) + 1);
    }
    return result;
  }, [model]);
  const hidden = new Set(hiddenDomains(route.params));
  const drawn = ids.filter((id) => !hidden.has(id)).length;
  // Ticking boxes one after another is one change of scope, not a step back each.
  const hide = (next: Iterable<string>) =>
    navigate(hidingHash(model, route, next), { replace: true });

  return (
    <details className="map-domains">
      <summary>
        Domains {drawn}/{ids.length}
      </summary>
      <div className="map-domains-panel" role="group" aria-label="Domains to draw">
        <button
          type="button"
          className="link-button"
          disabled={hidden.size === 0}
          onClick={() => hide([])}
        >
          Show all
        </button>
        <ul>
          {ids.map((id) => (
            <li key={id}>
              <label>
                <input
                  type="checkbox"
                  checked={!hidden.has(id)}
                  onChange={(event) => {
                    const next = new Set(hidden);
                    if (event.target.checked) next.delete(id);
                    else next.add(id);
                    hide(next);
                  }}
                />
                {domainName(model, id)} <span className="muted">{sizes.get(id) ?? 0}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
