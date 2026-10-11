import type { ComponentType } from 'react';
import type { GraphData } from './graph.ts';

/**
 * The contract between the viewer and every graph renderer (the list fallback and each
 * candidate). The version changes only between evaluation iterations.
 */
export const GRAPH_RENDERER_API_VERSION = 1;

export interface GraphRendererProps {
  graph: GraphData;
  /** Edges (by key) whose individual interactions should be shown. */
  expandedEdges: ReadonlySet<string>;
  onToggleEdge(key: string): void;
  onSelectComponent(id: string): void;
  /** Opens the list of everything known between two components. */
  onOpenPair(sourceId: string, targetId: string): void;
}

export interface GraphRenderer {
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<GraphRendererProps>;
}
