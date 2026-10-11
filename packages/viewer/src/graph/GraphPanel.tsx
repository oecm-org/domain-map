import { useMemo, useRef } from 'react';
import { useRoute } from '../app/router.ts';
import { useHref } from '../components/links.tsx';
import { GRAPH_RENDERERS } from './active.ts';
import type { GraphData } from './graph.ts';
import type { GraphRenderer, GraphRendererProps } from './renderer.ts';
import { domTestApi, useGraphTestApi } from './testApi.ts';

/** Picks the renderer named by the "graph" parameter, or the default one. */
export function useGraphRenderer(): GraphRenderer {
  const { params } = useRoute();
  const wanted = params.get('graph');
  const fallback = GRAPH_RENDERERS[0];
  if (!fallback) throw new Error('No graph renderer is configured');
  return GRAPH_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
}

/** Shows graph data with the selected renderer and a switch between renderers. */
export function GraphPanel(props: Omit<GraphRendererProps, 'graph'> & { graph: GraphData }) {
  const renderer = useGraphRenderer();
  const href = useHref();
  const route = useRoute();
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ?? domTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useGraphTestApi(api);
  const segments = segmentsOf(route);
  const Renderer = renderer.Component;

  return (
    <div className="graph-panel">
      {GRAPH_RENDERERS.length > 1 && (
        <nav className="segmented" aria-label="Show as">
          {GRAPH_RENDERERS.map((item, index) => (
            <a
              key={item.id}
              href={href(segments, {
                ...Object.fromEntries(route.params),
                graph: index === 0 ? undefined : item.id,
              })}
              aria-current={item === renderer ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      )}
      <div ref={root} data-graph-renderer={renderer.id}>
        <Renderer {...props} />
      </div>
    </div>
  );
}

function segmentsOf(route: ReturnType<typeof useRoute>): string[] {
  switch (route.name) {
    case 'component':
      return ['component', route.id];
    default:
      return [];
  }
}
