import {
  COVERAGE_LEVELS,
  type Coverage,
  type FilterContext,
  type ModelFilter,
} from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from './dataset.tsx';
import { hiddenDomains, NO_DOMAIN_ID } from './hidden.ts';
import { FILTER_PARAMS, useRoute } from './router.ts';

/** Reads the filter from the URL, so that filtered views can be shared as links. */
export function useFilterContext(): FilterContext {
  const { model } = useModel();
  const { params } = useRoute();
  // Only the filter parameters matter, so that view and renderer parameters (a zoom level, a
  // chosen way through a flow) do not rebuild everything that depends on the filter.
  const key = FILTER_PARAMS.map((name) => params.get(name) ?? '').join('\n');
  return useMemo(() => {
    const filter: ModelFilter = {};
    const value = (name: string) => params.get(name) ?? undefined;
    const environment = value('env');
    if (environment) filter.environmentId = environment;
    const list = (name: string) => {
      const item = value(name);
      return item ? [item] : undefined;
    };
    const domains = list('domain');
    if (domains) filter.domainIds = domains;
    const hidden = hiddenDomains(params);
    if (hidden.length > 0)
      filter.hiddenDomainIds = hidden.map((id) => (id === NO_DOMAIN_ID ? '' : id));
    const kinds = list('kind');
    if (kinds) filter.kinds = kinds;
    const technologies = list('tech');
    if (technologies) filter.technologies = technologies;
    const protocols = list('protocol');
    if (protocols) filter.protocols = protocols;
    const coverage = value('coverage');
    if (coverage && COVERAGE_LEVELS.includes(coverage as Coverage))
      filter.coverage = [coverage as Coverage];
    return { model, filter, now: new Date() };
  }, [model, key]);
}

export function hasActiveFilter(filter: ModelFilter): boolean {
  return Object.values(filter).some((value) => value !== undefined);
}
