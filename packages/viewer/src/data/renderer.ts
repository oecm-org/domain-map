import type { FilterContext } from '@domain-map/core';
import type { ComponentType } from 'react';
import type { NavigateOptions, RendererState } from '../renderers/state.ts';
import type { DataTestApi } from './testApi.ts';

/** The contract between the data page and every data renderer. */
export const DATA_RENDERER_API_VERSION = 1;

/**
 * What the data page is about: a data store, a table or collection, or a component that reads
 * or writes them. The store and the table are in the path ("#/data/<store>/<entity>"), a
 * component in the "component" parameter.
 */
export type DataSelection =
  | { type: 'store'; id: string }
  | { type: 'entity'; id: string }
  | { type: 'component'; id: string };

/** What a data page is about: the store or table in its path, and what its panel shows. */
export interface DataTarget {
  storeId?: string;
  entityId?: string;
  selection?: DataSelection;
}

export interface DataRendererProps {
  /** The model, the active filter and the reference time. */
  context: FilterContext;
  /** The store and table named in the path; a selected component leaves them in place. */
  page: { storeId?: string; entityId?: string };
  selection: DataSelection | undefined;
  /**
   * The address of a selection, keeping this renderer and its parameters, or with them replaced
   * by `state` when given.
   */
  selectionHref(selection: DataSelection | undefined, state?: RendererState): string;
  onSelect(
    selection: DataSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ): void;
  /** The renderer's own address parameters (see `params`). */
  state: RendererState;
  onStateChange(next: RendererState, options?: NavigateOptions): void;
}

export interface DataRenderer {
  /** Lowercase letters, digits and hyphens; it names the renderer in addresses. */
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<DataRendererProps>;
  /** Names of the renderer's own address parameters, without the "<id>." prefix. */
  params?: readonly string[];
  /** Whether the renderer can draw a page; the default renderer draws the others. Default: all. */
  draws?(target: DataTarget): boolean;
  /** Why the renderer cannot draw some pages, in a few words for readers. */
  unavailable?: string;
  /** For renderers whose items are not marked elements; others get a DOM-based test API. */
  createTestApi?(root: () => HTMLElement | null): DataTestApi;
}
