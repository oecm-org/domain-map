import { useMemo, useRef } from 'react';
import { useRoute } from '../app/router.ts';
import { RendererSwitch } from '../renderers/RendererSwitch.tsx';
import { useRendererState } from '../renderers/state.ts';
import { graphRendererFor } from './active.ts';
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

/** Shows graph data with the selected renderer and a switch between renderers. */
export function GraphPanel({ target, ...props }: GraphPanelProps) {
  const { renderer, chosen, available } = useGraphRenderer(target);
  const { state, setState } = useRendererState(renderer);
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
      <RendererSwitch renderers={available} current={renderer.id} param="graph" label="Show as" />
      {chosen !== renderer && (
        <p className="notice" role="status">
          {chosen.label}: {chosen.unavailable ?? 'not available here'}. Showing {renderer.label}{' '}
          instead.
        </p>
      )}
      <div ref={root} data-graph-renderer={renderer.id}>
        <Renderer {...props} state={state} onStateChange={setState} />
      </div>
    </div>
  );
}
