/** What a drawn diagram offers to the test API, without loading the diagram code. */
export interface DiagramController {
  /** Centers a component (by ID) or an edge (by key) in the viewport. */
  reveal(idOrKey: string): void;
}

const controllers = new WeakMap<Element, DiagramController>();

export const DIAGRAM_CLASS = 'xf-graph';

export function registerController(element: Element, controller: DiagramController): () => void {
  controllers.set(element, controller);
  return () => controllers.delete(element);
}

export function controllerIn(root: Element | null): DiagramController | undefined {
  const element = root?.querySelector(`.${DIAGRAM_CLASS}`);
  return element ? controllers.get(element) : undefined;
}
