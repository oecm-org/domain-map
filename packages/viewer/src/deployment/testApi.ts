import { useEffect } from 'react';
import { isDrawn } from '../graph/testApi.ts';

/** A drawn component, deployment resource or call, in viewport coordinates. */
export interface DeploymentTestItem {
  type: 'component' | 'resource' | 'call';
  id: string;
  /** The visible label text. */
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the deployment journeys need from a deployment renderer. */
export interface DeploymentTestApi {
  renderer: string;
  items(): DeploymentTestItem[];
  /** Brings an item ("component:<id>", "resource:<id>" or "call:<id>") into view. */
  reveal(item: string): void;
}

declare global {
  interface Window {
    __domainMapDeploymentTest?: DeploymentTestApi;
  }
}

/**
 * The default deployment test API for renderers that mark each drawn item with data-item
 * ("component:<id>", "resource:<id>" or "call:<id>"), its click target with data-item-target,
 * its label with data-item-label, and the selected item with aria-current="true". Only drawn
 * items count.
 */
export function domDeploymentTestApi(
  root: () => HTMLElement | null,
  renderer: string,
): DeploymentTestApi {
  const target = (element: Element) =>
    element.querySelector<Element>('[data-item-target]') ?? element;
  return {
    renderer,
    items: () =>
      [...(root()?.querySelectorAll<HTMLElement | SVGElement>('[data-item]') ?? [])]
        .filter((element) => isDrawn(target(element)))
        .map((element) => {
          const value = element.dataset['item'] ?? '';
          const split = value.indexOf(':');
          const box = target(element).getBoundingClientRect();
          const label = element.querySelector('[data-item-label]') ?? element;
          return {
            type: value.slice(0, split) as DeploymentTestItem['type'],
            id: value.slice(split + 1),
            label: (label.textContent ?? '').trim(),
            selected: element.getAttribute('aria-current') === 'true',
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
          };
        }),
    // The click target comes into view, not the whole item: a table row can be wider than
    // its frame.
    reveal: (item) => {
      const element = root()?.querySelector(`[data-item="${CSS.escape(item)}"]`);
      if (element) target(element).scrollIntoView({ block: 'center', inline: 'center' });
    },
  };
}

/** Publishes the deployment test API while the deployment page is shown. */
export function useDeploymentTestApi(api: DeploymentTestApi | undefined): void {
  useEffect(() => {
    if (!api) return undefined;
    window.__domainMapDeploymentTest = api;
    return () => {
      if (window.__domainMapDeploymentTest === api) delete window.__domainMapDeploymentTest;
    };
  }, [api]);
}
