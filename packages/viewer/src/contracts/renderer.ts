import type { DocTarget, Document, InspectedDocument, LocatedTarget } from '@domain-map/core';
import type { ComponentType } from 'react';

/**
 * The contract between the viewer and every contract renderer (the plain fallback and each
 * candidate). The version changes only between evaluation iterations.
 */
export const CONTRACT_RENDERER_API_VERSION = 1;

export interface ContractRendererProps {
  document: Document;
  inspected: InspectedDocument;
  target: DocTarget;
  /** The fragment the target names; undefined when the target does not exist. */
  located?: LocatedTarget;
  /** Definitions the fragment needs, directly or indirectly. */
  references: readonly { pointer: string; value: unknown }[];
}

export interface ContractRenderer {
  id: string;
  label: string;
  apiVersion: number;
  Component: ComponentType<ContractRendererProps>;
}
