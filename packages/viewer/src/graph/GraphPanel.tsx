import { useMemo, useRef } from 'react';
import { routeHash, useRoute } from '../app/router.ts';
import { useRendererState } from '../renderers/state.ts';
import { ViewMenu } from '../renderers/ViewMenu.tsx';
import { graphRendererFor } from './active.ts';
import { domainMenu } from './domainMenu.ts';
import type { GraphRenderer, GraphRendererProps, GraphTarget } from './renderer.ts';
import { domTestApi, useGraphTestApi } from './testApi.ts';

export interface GraphRendererChoice {
  /** The renderer that draws the page. */
  renderer: GraphRenderer;
  /** The renderer the address asks for; it differs when that one cannot draw the page. */
  chosen: GraphRenderer;
  /** The renderers that can draw the page, the default first. */
  available: readonly GraphRenderer[];
}

/**
 * Picks the renderer named by the "graph" parameter, or the default one. When the named
 * renderer cannot draw the page, the first one that can draws it, and the address keeps the
 * reader's choice for the pages it can draw.
 */
export function useGraphRenderer(target: GraphTarget): GraphRendererChoice {
  const { params } = useRoute();
  return graphRendererFor(params.get('graph'), target);
}

type GraphPanelProps = Omit<GraphRendererProps, 'state' | 'onStateChange'> & {
  target: GraphTarget;
};

/** Shows graph data with the selected renderer, and the other renderers on a right click. */
export function GraphPanel({ target, ...props }: GraphPanelProps) {
  const { renderer, chosen, available } = useGraphRenderer(target);
  const { state, setState } = useRendererState(renderer);
  const route = useRoute();
  // The renderer's own choice, offered in the view menu below the views.
  const offered = renderer.choice;
  const choice = offered && {
    label: offered.label,
    current: state[offered.param] ?? offered.options[0]?.id ?? '',
    options: offered.options.map((option, index) => ({
      ...option,
      href: routeHash(route, {
        [`${renderer.id}.${offered.param}`]: index === 0 ? undefined : option.id,
      }),
    })),
  };
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ?? domTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useGraphTestApi(api);
  const Renderer = renderer.Component;

  return (
    <div className="graph-panel">
      {chosen !== renderer && (
        <p className="notice" role="status">
          {chosen.label}: {chosen.unavailable ?? 'not available here'}. Showing {renderer.label}{' '}
          instead.
        </p>
      )}
      <ViewMenu
        renderers={available}
        current={renderer.id}
        param="graph"
        label="Show as"
        {...(choice ? { choice } : {})}
        {...(target.perspective === 'logical'
          ? { actionsAt: (element: Element) => domainMenu(props.context.model, route, element) }
          : {})}
      >
        <div ref={root} data-graph-renderer={renderer.id}>
          <Renderer {...props} state={state} onStateChange={setState} />
        </div>
      </ViewMenu>
    </div>
  );
}
