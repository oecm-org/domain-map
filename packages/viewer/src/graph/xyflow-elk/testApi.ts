import { domTestApi, type GraphTestApi } from '../testApi.ts';
import { controllerIn } from './registry.ts';

/**
 * Reads the drawn components and edges from their HTML like other DOM renderers, but brings
 * them into view by panning the diagram instead of scrolling the page.
 */
export function createTestApi(root: () => HTMLElement | null): GraphTestApi {
  const dom = domTestApi(root, 'xyflow-elk');
  return {
    renderer: dom.renderer,
    nodes: dom.nodes,
    edges: dom.edges,
    reveal: (idOrKey) => controllerIn(root())?.reveal(idOrKey),
  };
}
