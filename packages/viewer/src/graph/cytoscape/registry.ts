import type { Core } from 'cytoscape';

/** A drawn diagram, for the test API: the Cytoscape instance and the element it draws in. */
export interface DrawnDiagram {
  cy: Core;
  container: HTMLElement;
  /** Brings an element into view, scrolling the page to the diagram first if needed. */
  reveal(idOrKey: string): void;
}

const diagrams = new WeakMap<Element, DrawnDiagram>();

export const DIAGRAM_CLASS = 'cy-graph';

export function registerDiagram(element: Element, diagram: DrawnDiagram): () => void {
  diagrams.set(element, diagram);
  return () => diagrams.delete(element);
}

export function diagramIn(root: Element | null): DrawnDiagram | undefined {
  const element = root?.querySelector(`.${DIAGRAM_CLASS}`);
  return element ? diagrams.get(element) : undefined;
}
