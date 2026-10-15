import type { FilterContext } from '@domain-map/core';
import type { ComponentType } from 'react';
import type { NavigateOptions, RendererState } from '../renderers/state.ts';
import type { DeploymentTestApi } from './testApi.ts';

/** The contract between the deployment page and every deployment renderer. */
export const DEPLOYMENT_RENDERER_API_VERSION = 1;

/**
 * What the deployment page is about: a component, a deployment resource or a call, in the
 * "component", "resource" or "call" parameter.
 */
export type DeploymentSelection =
  | { type: 'component'; id: string }
  | { type: 'resource'; id: string }
  | { type: 'call'; id: string };

export interface DeploymentRendererProps {
  /** The model, the active filter and the reference time. */
  context: FilterContext;
  /**
   * The environment shown: the one in the "env" parameter, or the first one; undefined for a
   * dataset without environments.
   */
  environmentId: string | undefined;
  selection: DeploymentSelection | undefined;
  /**
   * The address of a selection, keeping this renderer and its parameters, or with them replaced
   * by `state` when given.
   */
  selectionHref(selection: DeploymentSelection | undefined, state?: RendererState): string;
  onSelect(
    selection: DeploymentSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ): void;
  /** The renderer's own address parameters (see `params`). */
  state: RendererState;
  onStateChange(next: RendererState, options?: NavigateOptions): void;
}

export interface DeploymentRenderer {
  /** Lowercase letters, digits and hyphens; it names the renderer in addresses. */
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<DeploymentRendererProps>;
  /** Names of the renderer's own address parameters, without the "<id>." prefix. */
  params?: readonly string[];
  /** For renderers whose items are not marked elements; others get a DOM-based test API. */
  createTestApi?(root: () => HTMLElement | null): DeploymentTestApi;
}
