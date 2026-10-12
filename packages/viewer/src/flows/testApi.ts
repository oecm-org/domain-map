import type { StepKey } from '@domain-map/core';
import { useEffect } from 'react';
import { isDrawn } from '../graph/testApi.ts';

/** A drawn step, in viewport coordinates. */
export interface FlowTestStep {
  key: StepKey;
  /** The visible label text. */
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * What the flow journeys need from a flow renderer. It is separate from the graph test API,
 * because a flow page can show both.
 */
export interface FlowTestApi {
  renderer: string;
  steps(): FlowTestStep[];
  selected(): FlowTestStep | undefined;
  /** Brings a step into view, for example by scrolling or panning. */
  reveal(key: StepKey): void;
}

declare global {
  interface Window {
    __domainMapFlowTest?: FlowTestApi;
  }
}

/**
 * The default flow test API for renderers that mark each drawn step with data-step-key, its
 * click target with data-step-target, its label with data-step-label, and the selected step
 * with aria-current="step". Only drawn steps count.
 */
export function domFlowTestApi(root: () => HTMLElement | null, renderer: string): FlowTestApi {
  const target = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-step-target]') ?? element;
  const steps = () =>
    [...(root()?.querySelectorAll<HTMLElement>('[data-step-key]') ?? [])]
      .filter((element) => isDrawn(target(element)))
      .map((element) => {
        const box = target(element).getBoundingClientRect();
        const label = element.querySelector('[data-step-label]') ?? element;
        return {
          key: element.dataset['stepKey'] ?? '',
          label: (label.textContent ?? '').trim(),
          selected: element.getAttribute('aria-current') === 'step',
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        };
      });
  return {
    renderer,
    steps,
    selected: () => steps().find((step) => step.selected),
    reveal: (key) => {
      root()
        ?.querySelector<HTMLElement>(`[data-step-key="${CSS.escape(key)}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center' });
    },
  };
}

/** Publishes the flow test API while a flow is shown. */
export function useFlowTestApi(api: FlowTestApi | undefined): void {
  useEffect(() => {
    if (!api) return undefined;
    window.__domainMapFlowTest = api;
    return () => {
      if (window.__domainMapFlowTest === api) delete window.__domainMapFlowTest;
    };
  }, [api]);
}
