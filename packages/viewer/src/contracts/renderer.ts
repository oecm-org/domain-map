import type { DocTarget, FilterContext } from '@domain-map/core';
import type { ComponentType } from 'react';
import type { NavigateOptions, RendererState } from '../renderers/state.ts';
import type { ContractTestApi } from './testApi.ts';

/**
 * The contract between the contract pages and every contract renderer. Version 2 draws the page
 * of every contract as well as the page of one document, with a selection in the address and
 * the renderer's own parameters.
 */
export const CONTRACT_RENDERER_API_VERSION = 2;

/**
 * What a contract page shows in its details: an operation (named by the target in the
 * address), a document, an interaction without a contract ("gap" parameter) or a component
 * ("component" parameter).
 */
export type ContractSelection =
  | { type: 'operation'; key: string }
  | { type: 'document'; id: string }
  | { type: 'gap'; id: string }
  | { type: 'component'; id: string };

export interface ContractRendererProps {
  /** The model, the active filter and the reference time. */
  context: FilterContext;
  /** The document of the page; none on the page of every contract. */
  documentId?: string;
  /** What the address points at in the document, when it names a part of it. */
  target?: DocTarget;
  selection: ContractSelection | undefined;
  /**
   * The address of a selection, keeping this renderer and its parameters, or with them replaced
   * by `state` when given.
   */
  selectionHref(selection: ContractSelection | undefined, state?: RendererState): string;
  onSelect(
    selection: ContractSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ): void;
  /** The renderer's own address parameters (see `params`). */
  state: RendererState;
  onStateChange(next: RendererState, options?: NavigateOptions): void;
}

export interface ContractRenderer {
  /** Lowercase letters, digits and hyphens; it names the renderer in addresses. */
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<ContractRendererProps>;
  /** Names of the renderer's own address parameters, without the "<id>." prefix. */
  params?: readonly string[];
  /** Whether the renderer can draw a page; the default renderer draws the others. Default: all. */
  draws?(page: { documentId?: string }): boolean;
  /** Why the renderer cannot draw some pages, in a few words for readers. */
  unavailable?: string;
  /** For renderers whose items are not marked elements; others get a DOM-based test API. */
  createTestApi?(root: () => HTMLElement | null): ContractTestApi;
}
