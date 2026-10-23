import {
  describeSite,
  NO_DOMAIN_PAGE,
  type DatasetModel,
  type SiteFacts,
  type SitePage,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { buildHash, type Route } from '../app/router.ts';
import { domainSlot } from '../diagram/colors.ts';
import { kindInfo } from '../diagram/kinds.tsx';

/** The page model of the open dataset. */
export function useSite(): SiteFacts {
  const { model } = useModel();
  return describeSite(model);
}

/** The address of a page, keeping the global parameters of the current one. */
export function pageHref(page: SitePage, model: DatasetModel, params: URLSearchParams): string {
  switch (page.kind) {
    case 'home':
      return buildHash(['home'], params);
    case 'section':
      return page.id === 'architecture'
        ? buildHash([], params, { domain: undefined })
        : buildHash([page.id], params);
    case 'domain':
      return buildHash([], params, { domain: page.key === NO_DOMAIN_PAGE ? undefined : page.id });
    case 'component':
      return buildHash(['component', page.id], params);
    case 'system':
      return buildHash(['system', page.id], params);
    case 'flow':
      return buildHash(['flow', page.id], params);
    case 'store':
      return buildHash(['data', page.id], params);
    case 'entity': {
      const store = model.dataEntities.get(page.id)?.store.id;
      return buildHash(store ? ['data', store, page.id] : ['data'], params);
    }
    case 'contract':
      return buildHash(['contract', page.id], params);
    case 'resource':
      return buildHash(['deployment'], params, { resource: page.id });
  }
}

/** The page a route shows, and for pages outside the tree a title of their own. */
export function pageOfRoute(route: Route, site: SiteFacts): { key: string; extra?: string } {
  const known = (key: string, fallback: string) => (site.page(key) ? key : fallback);
  switch (route.name) {
    case 'home':
      return { key: 'home' };
    case 'overview': {
      const domains = route.params.getAll('domain');
      return {
        key:
          domains.length === 1 && domains[0]
            ? known(`domain/${domains[0]}`, 'section/architecture')
            : 'section/architecture',
      };
    }
    case 'component':
      return { key: known(`component/${route.id}`, 'section/architecture') };
    case 'system':
      return { key: known(`system/${route.id}`, 'section/architecture') };
    case 'pair':
      return {
        key: known(`component/${route.first}`, 'section/architecture'),
        extra: `With ${site.page(`component/${route.second}`)?.title ?? route.second}`,
      };
    case 'flows':
      return { key: 'section/flows' };
    case 'flow':
      return { key: known(`flow/${route.id}`, 'section/flows') };
    case 'contracts':
      return { key: 'section/contracts' };
    case 'contract':
      return { key: known(`contract/${route.documentId}`, 'section/contracts') };
    case 'data':
      return {
        key: route.entityId
          ? known(`entity/${route.entityId}`, 'section/data')
          : route.storeId
            ? known(`store/${route.storeId}`, 'section/data')
            : 'section/data',
      };
    case 'deployment': {
      const resource = route.params.get('resource');
      return {
        key: resource ? known(`resource/${resource}`, 'section/deployment') : 'section/deployment',
      };
    }
    case 'glossary':
      return { key: 'home', extra: 'Glossary' };
    case 'coverage':
      return { key: 'home', extra: 'Coverage' };
    case 'inventory':
      return { key: 'home', extra: 'Inventory' };
    case 'diagnostics':
      return { key: 'home', extra: 'Validation report' };
    case 'not-found':
      return { key: 'home', extra: 'Not found' };
  }
}

/** The domain color slot of a page, 0 without a domain. */
export function pageSlot(page: SitePage, model: DatasetModel): number {
  return domainSlot(model, page.domainId);
}

/** What a page is, in words: the kind of a component, or the page's own label. */
export function pageLabel(page: SitePage): string {
  return page.kind === 'component' ? kindInfo(page.componentKind ?? 'unknown').label : page.label;
}
