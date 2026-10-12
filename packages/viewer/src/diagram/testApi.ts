import { domTestApi, type GraphTestApi } from '../graph/testApi.ts';
import { controllerIn } from './registry.ts';

/**
 * Reads the drawn components and edges from their HTML like other DOM renderers, but brings
 * them into view by panning or zooming the diagram instead of scrolling the page.
 */
export function pannedTestApi(renderer: string) {
  return (root: () => HTMLElement | null): GraphTestApi => {
    const dom = domTestApi(root, renderer);
    return {
      renderer,
      nodes: dom.nodes,
      edges: dom.edges,
      reveal: (idOrKey) => controllerIn(root())?.reveal(idOrKey),
    };
  };
}
