import type { GraphTestApi } from '../testApi.ts';
import { diagramIn } from './registry.ts';

/**
 * Cytoscape draws on a canvas, so the test API reads positions from the Cytoscape model
 * and converts them to viewport coordinates.
 */
export function createTestApi(root: () => HTMLElement | null): GraphTestApi {
  const diagram = () => diagramIn(root());
  const offset = () => diagram()?.container.getBoundingClientRect() ?? { left: 0, top: 0 };
  return {
    renderer: 'cytoscape',
    nodes: () => {
      const drawn = diagram();
      if (!drawn) return [];
      const { left, top } = offset();
      return drawn.cy.nodes('.component').map((node) => {
        const box = node.renderedBoundingBox({ includeLabels: false });
        return {
          id: node.id(),
          label: String(node.data('name')),
          x: left + box.x1,
          y: top + box.y1,
          width: box.w,
          height: box.h,
        };
      });
    },
    edges: () => {
      const drawn = diagram();
      if (!drawn) return [];
      const { left, top } = offset();
      return drawn.cy.edges('.aggregate').map((edge) => {
        const middle = edge.renderedMidpoint();
        return {
          key: edge.id(),
          sourceId: edge.source().id(),
          targetId: edge.target().id(),
          interactionCount: Number(edge.data('count')),
          expanded: edge.data('expanded') === true,
          toggle: { x: left + middle.x, y: top + middle.y },
        };
      });
    },
    reveal: (idOrKey) => diagram()?.reveal(idOrKey),
  };
}
