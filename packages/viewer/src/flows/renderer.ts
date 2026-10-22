import type { DatasetModel, FilterContext, Flow, StepKey } from '@domain-map/core';
import type { ComponentType } from 'react';
import type { NavigateOptions, RendererState } from '../renderers/state.ts';
import type { OfferedChoice } from '../renderers/ViewMenu.tsx';
import type { FlowTestApi } from './testApi.ts';

/** The contract between the flow page and every flow renderer. */
export const FLOW_RENDERER_API_VERSION = 1;

export interface FlowRendererProps {
  flow: Flow;
  /** The model, the active filter and the reference time. */
  context: FilterContext;
  /** The step named in the address; a step inside an inlined subflow has a dotted key. */
  selected?: StepKey;
  /** The order the walkthrough follows, and where the selected step is in it (-1 if not). */
  walkthrough: { keys: readonly StepKey[]; position: number };
  /** The address of a step of this flow, keeping this renderer's parameters. */
  stepHref(key: StepKey | undefined): string;
  onSelectStep(key: StepKey | undefined, options?: NavigateOptions): void;
  /** The renderer's own address parameters (see `params`). */
  state: RendererState;
  onStateChange(next: RendererState, options?: NavigateOptions): void;
}

export interface FlowRenderer {
  /** Lowercase letters, digits and hyphens; it names the renderer in addresses. */
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<FlowRendererProps>;
  /** Names of the renderer's own address parameters, without the "<id>." prefix. */
  params?: readonly string[];
  /**
   * The steps in the order the walkthrough follows. It runs before the renderer is loaded, so it
   * must be cheap. Default: the steps of the flow in reading order, branches included.
   */
  sequence?(
    model: DatasetModel,
    flow: Flow,
    state: RendererState,
    selected: StepKey | undefined,
    environmentId?: string,
  ): readonly StepKey[];
  /** For renderers whose steps are not marked elements; others get a DOM-based test API. */
  createTestApi?(root: () => HTMLElement | null): FlowTestApi;
  /** A choice of the renderer's own, offered in the view menu below the views. */
  choice?: OfferedChoice;
}
