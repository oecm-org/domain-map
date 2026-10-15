import { useEffect } from 'react';
import { isDrawn } from '../graph/testApi.ts';

/** A drawn data store, table or component, in viewport coordinates. */
export interface DataTestItem {
  type: 'store' | 'entity' | 'component';
  id: string;
  /** The visible label text. */
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * What the data journeys need from a data renderer. It is separate from the graph and flow
 * test APIs, because a page could show more than one.
 */
export interface DataTestApi {
  renderer: string;
  items(): DataTestItem[];
  /** Brings an item ("entity:<id>", "store:<id>" or "component:<id>") into view. */
  reveal(item: string): void;
}

declare global {
  interface Window {
    __domainMapDataTest?: DataTestApi;
  }
}

/**
 * The default data test API for renderers that mark each drawn item with data-item
 * ("entity:<id>", "store:<id>" or "component:<id>"), its click target with data-item-target,
 * its label with data-item-label, and the selected item with aria-current="true". Only drawn
 * items count.
 */
export function domDataTestApi(root: () => HTMLElement | null, renderer: string): DataTestApi {
  const target = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-item-target]') ?? element;
  return {
    renderer,
    items: () =>
      [...(root()?.querySelectorAll<HTMLElement>('[data-item]') ?? [])]
        .filter((element) => isDrawn(target(element)))
        .map((element) => {
          const [type = '', ...rest] = (element.dataset['item'] ?? '').split(':');
          const box = target(element).getBoundingClientRect();
          const label = element.querySelector('[data-item-label]') ?? element;
          return {
            type: type as DataTestItem['type'],
            id: rest.join(':'),
            label: (label.textContent ?? '').trim(),
            selected: element.getAttribute('aria-current') === 'true',
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
          };
        }),
    reveal: (item) => {
      root()
        ?.querySelector<HTMLElement>(`[data-item="${CSS.escape(item)}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center' });
    },
  };
}

/** Publishes the data test API while a data page is shown. */
export function useDataTestApi(api: DataTestApi | undefined): void {
  useEffect(() => {
    if (!api) return undefined;
    window.__domainMapDataTest = api;
    return () => {
      if (window.__domainMapDataTest === api) delete window.__domainMapDataTest;
    };
  }, [api]);
}
