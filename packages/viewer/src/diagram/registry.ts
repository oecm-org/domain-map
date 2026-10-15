/** What a drawn diagram offers to the test API, without loading the diagram code. */
export interface DiagramController {
  /** Brings a component (by ID), an edge (by key) or a step (by key) into view. */
  reveal(key: string): void;
}

const controllers = new WeakMap<Element, DiagramController>();

/** The class of the element a diagram registers its controller on. */
export const DIAGRAM_CLASS = 'dm-diagram';

export function registerController(element: Element, controller: DiagramController): () => void {
  controllers.set(element, controller);
  return () => controllers.delete(element);
}

export function controllerIn(
  root: Element | null,
  selector = `.${DIAGRAM_CLASS}`,
): DiagramController | undefined {
  const element = root?.querySelector(selector);
  return element ? controllers.get(element) : undefined;
}
