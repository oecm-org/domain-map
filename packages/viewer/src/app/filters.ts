import type { EvidenceFlag, FilterContext, ModelFilter } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from './dataset.tsx';
import { useRoute } from './router.ts';

/** Reads the filter from the URL, so that filtered views can be shared as links. */
export function useFilterContext(): FilterContext {
  const { model } = useModel();
  const { params } = useRoute();
  const key = params.toString();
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
    const kinds = list('kind');
    if (kinds) filter.kinds = kinds;
    const technologies = list('tech');
    if (technologies) filter.technologies = technologies;
    const protocols = list('protocol');
    if (protocols) filter.protocols = protocols;
    const evidence = value('evidence') as EvidenceFlag | undefined;
    if (evidence) filter.evidence = [evidence];
    return { model, filter, now: new Date() };
  }, [model, key]);
}

export function hasActiveFilter(filter: ModelFilter): boolean {
  return Object.values(filter).some((value) => value !== undefined);
}
