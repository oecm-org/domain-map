import { lazy, Suspense, useMemo, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { navigate, useRoute } from '../app/router.ts';
import { useHref } from '../components/links.tsx';
import { buildGraph, type Perspective } from '../graph/graph.ts';
import { GraphPanel } from '../graph/GraphPanel.tsx';
import { LikeC4Link, type LikeC4Target } from '../likec4/LikeC4Link.tsx';

// A domain's summary loads only when one domain is shown.
const DomainSummary = lazy(() => import('./DomainSummary.tsx'));

export function Overview() {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  const perspective: Perspective =
    route.params.get('view') === 'deployment' ? 'deployment' : 'logical';
  const graph = useMemo(() => buildGraph(context, { perspective }), [context, perspective]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const info = model.dataset.dataset;
  const domains = context.filter.domainIds ?? [];
  // One domain shown: the page is that domain's.
  const shownDomain =
    domains.length === 1 && domains[0] !== undefined ? model.domains.get(domains[0]) : undefined;
  const environment = context.filter.environmentId;
  const likec4: LikeC4Target =
    perspective === 'deployment' && environment !== undefined
      ? { kind: 'environment', id: environment }
      : domains.length === 1 && domains[0] !== undefined
        ? { kind: 'domain', id: domains[0] }
        : { kind: 'landscape' };
  const interactionCount = graph.edges.reduce((sum, edge) => sum + edge.interactionIds.length, 0);

  return (
    <section aria-labelledby="overview-title">
      <header className="view-header">
        <h1 id="overview-title">{shownDomain?.name ?? info.name}</h1>
        {shownDomain
          ? shownDomain.description && <p className="lead">{shownDomain.description}</p>
          : info.description && <p className="lead">{info.description}</p>}
        <p className="counts">
          {graph.nodes.length} components, {interactionCount} known interactions
          {hasActiveFilter(context.filter) ? ' match the filters' : ''}. Interactions are the ones
          recorded in this dataset, not a guaranteed complete inventory.
        </p>
        <nav className="segmented" aria-label="Perspective">
          <a
            href={href([], { view: undefined })}
            aria-current={perspective === 'logical' ? 'page' : undefined}
          >
            Logical (by domain)
          </a>
          <a
            href={href([], { view: 'deployment' })}
            aria-current={perspective === 'deployment' ? 'page' : undefined}
          >
            Deployment (where it runs)
          </a>
        </nav>{' '}
        {perspective === 'deployment' && (
          <>
            <a href={href(['deployment'])}>Environments, places and hosting</a>{' '}
          </>
        )}
        <LikeC4Link target={likec4} />
      </header>
      {shownDomain && (
        <Suspense fallback={null}>
          <DomainSummary domainId={shownDomain.id} />
        </Suspense>
      )}
      <div className="toolbar">
        <button
          type="button"
          className="link-button"
          onClick={() => setExpanded(new Set(graph.edges.map((edge) => edge.key)))}
        >
          Expand all interactions
        </button>
        <button type="button" className="link-button" onClick={() => setExpanded(new Set())}>
          Collapse all
        </button>
      </div>
      <GraphPanel
        target={{ page: 'overview', perspective }}
        graph={graph}
        context={context}
        expandedEdges={expanded}
        onToggleEdge={(key) => setExpanded(toggle(expanded, key))}
        onSelectComponent={(id) => navigate(href(['component', id]))}
        onOpenPair={(source, target) => navigate(href(['pair', source, target]))}
      />
    </section>
  );
}

export function toggle(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}
