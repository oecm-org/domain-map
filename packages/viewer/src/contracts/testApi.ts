import { useEffect } from 'react';
import { isDrawn } from '../graph/testApi.ts';

/** A drawn operation, document, interaction without a contract or component. */
export interface ContractTestItem {
  type: 'operation' | 'document' | 'gap' | 'component';
  id: string;
  /** The visible label text. */
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the contract journeys need from a contract renderer. */
export interface ContractTestApi {
  renderer: string;
  items(): ContractTestItem[];
  /** Brings an item ("operation:<key>", "document:<id>", ...) into view. */
  reveal(item: string): void;
}

declare global {
  interface Window {
    __domainMapContractTest?: ContractTestApi;
  }
}

/**
 * The default contract test API for renderers that mark each drawn item with data-item
 * ("operation:<key>", "document:<id>", "gap:<interaction>" or "component:<id>"), its click
 * target with data-item-target, its label with data-item-label, and the selected item with
 * aria-current="true". Only drawn items count.
 */
export function domContractTestApi(
  root: () => HTMLElement | null,
  renderer: string,
): ContractTestApi {
  const target = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-item-target]') ?? element;
  return {
    renderer,
    items: () =>
      [...(root()?.querySelectorAll<HTMLElement>('[data-item]') ?? [])]
        .filter((element) => isDrawn(target(element)))
        .map((element) => {
          const value = element.dataset['item'] ?? '';
          const split = value.indexOf(':');
          const box = target(element).getBoundingClientRect();
          const label = element.querySelector('[data-item-label]') ?? element;
          return {
            type: value.slice(0, split) as ContractTestItem['type'],
            id: value.slice(split + 1),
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

/** Publishes the contract test API while a contract page is shown. */
export function useContractTestApi(api: ContractTestApi | undefined): void {
  useEffect(() => {
    if (!api) return undefined;
    window.__domainMapContractTest = api;
    return () => {
      if (window.__domainMapContractTest === api) delete window.__domainMapContractTest;
    };
  }, [api]);
}
