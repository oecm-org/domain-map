import type { FilterContext } from '@domain-map/core';
import type { ComponentType } from 'react';
import type { NavigateOptions, RendererState } from '../renderers/state.ts';
import type { OfferedChoice } from '../renderers/ViewMenu.tsx';
import type { GraphData, Perspective } from './graph.ts';
import type { GraphTestApi } from './testApi.ts';

/**
 * The contract between the viewer and every graph renderer. Version 2 added the filter context,
 * renderer state in the address and what a renderer can draw.
 */
export const GRAPH_RENDERER_API_VERSION = 2;

/** What a page has selected on its drawing, before opening it. */
export type GraphSelection =
  | { kind: 'component'; id: string }
  | { kind: 'domain'; id: string }
  | { kind: 'system'; id: string }
  | { kind: 'pair'; sourceId: string; targetId: string };

export interface GraphRendererProps {
  graph: GraphData;
  /** The model, the active filter and the reference time, for facts beyond the graph. */
  context: FilterContext;
  /** Edges (by key) whose individual interactions should be shown. */
  expandedEdges: ReadonlySet<string>;
  onToggleEdge(key: string): void;
  onSelectComponent(id: string): void;
  /** Opens the list of everything known between two components. */
  onOpenPair(sourceId: string, targetId: string): void;
  /** What the page has selected, for renderers that mark it. Optional. */
  selection?: GraphSelection;
  /** A domain chosen on the drawing; without it, renderers open the domain's page. */
  onSelectDomain?(id: string): void;
  /** A system chosen on the drawing; without it, renderers open the system's page. */
  onSelectSystem?(id: string): void;
  /** Opens a system's page, as a double click on its name does. Optional. */
  onOpenSystem?(id: string): void;
  /** Clears the selection, as a click on an empty part of the drawing does. Optional. */
  onClearSelection?(): void;
  /** Opens a component's page, as a double click on it does. Optional. */
  onOpenComponent?(id: string): void;
  /** The renderer's own address parameters (see `params`). */
  state: RendererState;
  onStateChange(next: RendererState, options?: NavigateOptions): void;
}

/** A page a graph renderer may be asked to draw. */
export interface GraphTarget {
  page: 'overview' | 'component';
  perspective: Perspective;
}

export interface GraphRenderer {
  /** Lowercase letters, digits and hyphens; it names the renderer in addresses. */
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<GraphRendererProps>;
  /**
   * Renderers that do not draw marked HTML or SVG elements (canvas, WebGL), or that need to
   * pan before a component can be clicked, describe what they draw for the shared journeys.
   * Others get a DOM-based implementation.
   */
  createTestApi?(root: () => HTMLElement | null): GraphTestApi;
  /** Names of the renderer's own address parameters, without the "<id>." prefix. */
  params?: readonly string[];
  /** Whether the renderer can draw a page; the default renderer draws the others. Default: all. */
  draws?(target: GraphTarget): boolean;
  /** Why the renderer cannot draw some pages, in a few words for readers. */
  unavailable?: string;
  /**
   * On a component page, the graph to draw: only the neighborhood (the default), or everything
   * the filter keeps with the neighborhood marked, for renderers that keep one stable picture.
   */
  focusScope?: 'neighborhood' | 'whole';
  /** Draws a picture of fixed height, which component pages put right under their header. */
  stage?: boolean;
  /** The neighborhood depth when the address does not name one. Default 1. */
  defaultDepth?: 1 | 2 | 3;
  /** A choice of the renderer's own, such as how the map arranges each domain. */
  choice?: OfferedChoice;
}
