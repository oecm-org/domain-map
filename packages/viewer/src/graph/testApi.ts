import { useEffect } from 'react';

/** A drawn component, in viewport coordinates. */
export interface GraphTestNode {
  id: string;
  /** The visible label text. */
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A drawn edge (all interactions in one direction between two components). */
export interface GraphTestEdge {
  key: string;
  sourceId: string;
  targetId: string;
  interactionCount: number;
  expanded: boolean;
  /** Where to click to collapse or expand the edge, in viewport coordinates. */
  toggle?: { x: number; y: number };
}

/**
 * What the shared journeys need from a graph renderer. Tests read positions from it but still
 * act with real mouse and keyboard events, so canvas and DOM renderers are treated alike.
 */
export interface GraphTestApi {
  renderer: string;
  nodes(): GraphTestNode[];
  edges(): GraphTestEdge[];
  /** Brings a component (by ID) or an edge (by key) into view, for example by scrolling or panning. */
  reveal(idOrKey: string): void;
}

declare global {
  interface Window {
    __domainMapTest?: GraphTestApi;
  }
}

/**
 * Whether an element is drawn: not hidden by CSS (display, visibility) and with a size. An
 * element outside the visible part of a diagram still counts, as it can be brought into view.
 */
export function isDrawn(element: Element): boolean {
  const box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return false;
  return typeof element.checkVisibility === 'function'
    ? element.checkVisibility({ visibilityProperty: true })
    : true;
}

/**
 * The default test API for renderers that draw HTML or SVG elements marked with
 * data-component-id and data-edge-key (with data-source-id, data-target-id,
 * data-interaction-count and a toggle element marked data-edge-toggle). Only elements that are
 * drawn count, so that a renderer cannot pass a journey with hidden components. Components drawn
 * only as surroundings, outside what the page is about, are marked data-outside and left out.
 */
export function domTestApi(root: () => HTMLElement | null, renderer: string): GraphTestApi {
  const all = (selector: string) => [...(root()?.querySelectorAll<HTMLElement>(selector) ?? [])];
  const target = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-node-target]') ?? element;
  return {
    renderer,
    nodes: () =>
      all('[data-component-id]')
        .filter((element) => !element.hasAttribute('data-outside') && isDrawn(target(element)))
        .map((element) => {
          const box = target(element).getBoundingClientRect();
          const title = element.querySelector('[data-node-label]') ?? element;
          return {
            id: element.dataset['componentId'] ?? '',
            label: (title.textContent ?? '').trim(),
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
          };
        }),
    edges: () =>
      all('[data-edge-key][data-source-id]').map((element) => {
        const toggle = element.querySelector<HTMLElement>('[data-edge-toggle]');
        const edge: GraphTestEdge = {
          key: element.dataset['edgeKey'] ?? '',
          sourceId: element.dataset['sourceId'] ?? '',
          targetId: element.dataset['targetId'] ?? '',
          interactionCount: Number(element.dataset['interactionCount'] ?? 0),
          expanded: toggle?.getAttribute('aria-expanded') === 'true',
        };
        if (toggle && isDrawn(toggle)) {
          const box = toggle.getBoundingClientRect();
          edge.toggle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }
        return edge;
      }),
    reveal: (idOrKey) => {
      const escaped = CSS.escape(idOrKey);
      const element =
        root()?.querySelector<HTMLElement>(`[data-component-id="${escaped}"]`) ??
        root()?.querySelector<HTMLElement>(`[data-edge-key="${escaped}"]`);
      element?.scrollIntoView({ block: 'center', inline: 'center' });
    },
  };
}

/** Publishes the test API while a graph is shown. */
export function useGraphTestApi(api: GraphTestApi | undefined): void {
  useEffect(() => {
    if (!api) return undefined;
    window.__domainMapTest = api;
    return () => {
      if (window.__domainMapTest === api) delete window.__domainMapTest;
    };
  }, [api]);
}
