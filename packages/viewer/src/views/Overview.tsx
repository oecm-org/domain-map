import { componentMatches, isBackground } from '@domain-map/core';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import { useHref } from '../components/links.tsx';
import { zoomMapTo } from '../diagram/map/zoom.ts';
import { buildGraph, type Perspective } from '../graph/graph.ts';
import { GraphPanel, useGraphRenderer } from '../graph/GraphPanel.tsx';
import type { GraphSelection } from '../graph/renderer.ts';
import { LikeC4Link, type LikeC4Target } from '../likec4/LikeC4Link.tsx';
import { useMapScope } from '../app/scope.ts';
import { MapScopeBar } from './ScopePicker.tsx';
import { formatSelection, parseSelection, useClearOnEscape } from './selection.ts';

// The inspector loads beside the map, which loads on its own too.
const Inspector = lazy(() => import('./Inspector.tsx'));

/**
 * The map of the system, or of one domain, with the inspector beside it; the home page too. A
 * click on the map selects, the inspector previews, and its link opens.
 */
export function Overview() {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  const perspective: Perspective =
    route.params.get('view') === 'deployment' ? 'deployment' : 'logical';
  // The map of the system, or of a domain, leaves retired and peripheral components out unless
  // the reader asks for them; their own pages, the flows and the lists show them.
  const background = route.params.get('background') === 'shown';
  const backgroundCount = useMemo(
    () =>
      [...model.components.values()].filter(
        (item) => isBackground(item) && componentMatches(item, context),
      ).length,
    [model, context],
  );
  // A scope picked by hand narrows the map to what it holds, with what that talks with around it.
  const scope = useMapScope();
  const drawn = useMemo(
    () => ({
      ...context,
      filter: {
        ...context.filter,
        ...(background ? {} : { withoutBackground: true }),
        ...(scope ? { componentIds: scope.componentIds } : {}),
      },
    }),
    [context, background, scope],
  );
  const graph = useMemo(() => {
    const data = buildGraph(drawn, { perspective });
    return scope ? { ...data, picked: { surroundingIds: [...scope.around] } } : data;
  }, [drawn, perspective, scope]);
  // The map opens one label at a time in place; the other views list interactions under lines.
  const { renderer } = useGraphRenderer({ page: 'overview', perspective });
  const expandable = renderer.id !== 'map';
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
  // The selection lives in the address, so that Back from the page it opened finds it again.
  const selection = parseSelection(model, route.params.get('select'));
  const select = (next: GraphSelection) =>
    navigate(routeHash(route, { select: formatSelection(next) }), { replace: true });
  const clear = () => navigate(routeHash(route, { select: undefined }), { replace: true });
  useClearOnEscape(selection !== undefined, clear);

  return (
    <section aria-labelledby="overview-title">
      <header className="view-header">
        <h1 id="overview-title">{shownDomain?.name ?? info.name}</h1>
        {shownDomain
          ? shownDomain.description && <p className="lead">{shownDomain.description}</p>
          : info.description && <p className="lead">{info.description}</p>}
        <div className="map-head-row">
          <nav className="segmented" aria-label="Logical or deployment">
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
          </nav>
          {expandable && (
            <>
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
            </>
          )}
          {backgroundCount > 0 && (
            <label className="background-toggle">
              <input
                type="checkbox"
                checked={background}
                onChange={(event) =>
                  navigate(
                    routeHash(route, { background: event.target.checked ? 'shown' : undefined }),
                    { replace: true },
                  )
                }
              />
              Show retired and peripheral ({backgroundCount})
            </label>
          )}
          {perspective === 'deployment' && (
            <a href={href(['deployment'])}>Environments, places and hosting</a>
          )}
          <LikeC4Link target={likec4} />
        </div>
        <MapScopeBar scope={scope} shown={graph.nodes.length} />
        <p className="counts">
          {graph.nodes.length} components, {interactionCount} known interactions
          {hasActiveFilter(context.filter) ? ' match the filters' : ''}
          {!background && backgroundCount > 0
            ? `; ${backgroundCount} retired or peripheral ${backgroundCount === 1 ? 'is' : 'are'} not shown`
            : ''}
          . Interactions are the ones recorded in this dataset, not a guaranteed complete inventory.
        </p>
      </header>
      <div className="map-page">
        <div className="map-page-main">
          <GraphPanel
            target={{ page: 'overview', perspective }}
            graph={graph}
            context={drawn}
            expandedEdges={expanded}
            onToggleEdge={(key) => setExpanded(toggle(expanded, key))}
            onSelectComponent={(id) => select({ kind: 'component', id })}
            onOpenPair={(sourceId, targetId) => select({ kind: 'pair', sourceId, targetId })}
            onSelectDomain={(id) => select({ kind: 'domain', id })}
            onSelectSystem={(id) => select({ kind: 'system', id })}
            onOpenSystem={(id) => navigate(href(['system', id]))}
            onClearSelection={clear}
            onOpenComponent={(id) => navigate(href(['component', id]))}
            {...(selection ? { selection } : {})}
          />
        </div>
        <Suspense fallback={<aside className="inspector" aria-label="Selection" />}>
          <Inspector
            context={context}
            selection={selection}
            domainId={shownDomain?.id}
            onSelect={select}
            scope={scope}
            pickable
            {...(renderer.id === 'map' ? { onZoomTo: zoomMapTo } : {})}
          />
        </Suspense>
      </div>
    </section>
  );
}

export function toggle(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}
