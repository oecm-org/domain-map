import { describeDomain, type DatasetModel } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { FILTER_PARAMS, routeHash, useRoute } from '../app/router.ts';

/** The sections that count what they hold, as the tree and the top bar show beside them. */
export type CountedSection = 'flows' | 'data' | 'contracts' | 'deployment';

/**
 * Beside the breadcrumbs, while the filter names one domain: that every page shows that domain,
 * with × for the whole system. The filter stays from page to page, so it must not go unseen.
 */
export function ScopeChip() {
  const { model } = useModel();
  const route = useRoute();
  const domain = filteredDomain(model, route.params);
  if (!domain) return null;
  const name = model.domains.get(domain)?.name ?? domain;
  return (
    <span className="nav-scope-chip">
      In {name}{' '}
      <a
        href={routeHash(route, { domain: undefined })}
        aria-label={`The whole system instead of ${name}`}
      >
        ×
      </a>
    </span>
  );
}

/**
 * How many flows, data stores, contracts and deployment resources each section holds, in the
 * domain the filter names or in the whole system. With other filters set the counts are left
 * out, as the sections would count otherwise.
 */
export function useSectionCounts(): Record<CountedSection, number> | undefined {
  const { model } = useModel();
  const { params } = useRoute();
  const domain = filteredDomain(model, params);
  const counted = !FILTER_PARAMS.some((key) => key !== 'domain' && params.has(key));
  const counts = useMemo(() => countsFor(model, domain), [model, domain]);
  return counted ? counts : undefined;
}

/** The domain the filter names, when it names exactly one known domain. */
function filteredDomain(model: DatasetModel, params: URLSearchParams): string | undefined {
  const named = params.getAll('domain');
  return named.length === 1 && named[0] && model.domains.has(named[0]) ? named[0] : undefined;
}

function countsFor(
  model: DatasetModel,
  domainId: string | undefined,
): Record<CountedSection, number> {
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
