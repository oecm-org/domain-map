import { describeDomain, type DatasetModel } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hiddenDomains } from '../app/hidden.ts';
import { buildHash, FILTER_PARAMS, routeHash, useRoute, type Route } from '../app/router.ts';

type Perspective = 'map' | 'flows' | 'data' | 'contracts' | 'deployment';

const PERSPECTIVES: { id: Perspective; label: string; path: string[] }[] = [
  { id: 'map', label: 'Map', path: [] },
  { id: 'flows', label: 'Flows', path: ['flows'] },
  { id: 'data', label: 'Data', path: ['data'] },
  { id: 'contracts', label: 'Contracts', path: ['contracts'] },
  { id: 'deployment', label: 'Deployment', path: ['deployment'] },
];

/**
 * The perspectives on the scope in view, beside the breadcrumbs: the map, and the flows, data,
 * contracts and deployment of the whole system or of one domain. A domain is in scope when the
 * filter names one, or on the pages of one of its components; the perspectives keep it, and
 * their counts are its own. Hidden domains are said too, with a way to show them all again.
 */
export function ScopeBar() {
  const { model } = useModel();
  const route = useRoute();
  const domainId = scopeDomain(model, route);
  const counts = useMemo(() => countsFor(model, domainId), [model, domainId]);
  // Other filters change what the pages show; the counts would then say something else.
  const counted = !FILTER_PARAMS.some((key) => key !== 'domain' && route.params.has(key));
  const current = perspectiveOf(route);
  const domain = domainId === undefined ? undefined : model.domains.get(domainId);
  const hidden = hiddenDomains(route.params);

  return (
    <div className="nav-scope">
      {domain && (
        <span className="nav-scope-chip">
          In {domain.name}{' '}
          <a
            href={buildHash(current === 'map' ? [] : pathOf(current), route.params, {
              domain: undefined,
            })}
            aria-label={`The whole system instead of ${domain.name}`}
          >
            ×
          </a>
        </span>
      )}
      {hidden.length > 0 && (
        <span className="nav-scope-chip">
          {hidden.length} {hidden.length === 1 ? 'domain' : 'domains'} hidden ·{' '}
          <a href={routeHash(route, { hide: undefined })}>Show all</a>
        </span>
      )}
      <nav className="nav-perspectives" aria-label="Perspective">
        {PERSPECTIVES.map((item) => (
          <a
            key={item.id}
            href={buildHash(item.path, route.params, domainId ? { domain: domainId } : {})}
            aria-current={item.id === current ? 'page' : undefined}
          >
            {item.label}
            {item.id !== 'map' && counted && <span className="nav-count">{counts[item.id]}</span>}
          </a>
        ))}
      </nav>
    </div>
  );
}

function pathOf(perspective: Perspective | undefined): string[] {
  return PERSPECTIVES.find((item) => item.id === perspective)?.path ?? [];
}

/** The domain in scope: the one the filter names, or the domain of the component in view. */
function scopeDomain(model: DatasetModel, route: Route): string | undefined {
  const named = route.params.getAll('domain');
  if (named.length === 1 && named[0] && model.domains.has(named[0])) return named[0];
  if (named.length > 1) return undefined;
  if (route.name === 'component') return model.components.get(route.id)?.domainId;
  return undefined;
}

function perspectiveOf(route: Route): Perspective | undefined {
  switch (route.name) {
    case 'home':
    case 'overview':
    case 'component':
    case 'pair':
      return 'map';
    case 'flows':
    case 'flow':
      return 'flows';
    case 'data':
      return 'data';
    case 'contracts':
    case 'contract':
      return 'contracts';
    case 'deployment':
      return 'deployment';
    default:
      return undefined;
  }
}

function countsFor(
  model: DatasetModel,
  domainId: string | undefined,
): Record<Exclude<Perspective, 'map'>, number> {
  const facts = domainId === undefined ? undefined : describeDomain(model, domainId);
  if (!facts)
    return {
      flows: model.flows.size,
      data: model.dataStores.size,
      contracts: model.documents.size,
      deployment: model.deploymentResources.size,
    };
  // The contracts of its components, and those its interactions use, as the contracts page counts.
  const ids = new Set(facts.components.map((component) => component.id));
  const documents = new Set(facts.documents.map((document) => document.id));
  for (const interaction of model.interactions.values())
    if (ids.has(interaction.sourceId) || ids.has(interaction.targetId))
      for (const target of interaction.targets ?? []) documents.add(target.documentId);
  const resources = new Set(
    facts.components.flatMap((component) =>
      (model.deploymentsByComponent.get(component.id) ?? []).map(
        (deployment) => deployment.resourceId,
      ),
    ),
  );
  return {
    flows: facts.flows.length,
    data: facts.dataStores.length,
    contracts: documents.size,
    deployment: resources.size,
  };
}
