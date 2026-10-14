import type { DatasetModel } from '@domain-map/core';
import { useEffect, useState } from 'react';
import { buildGraph } from '../../graph/graph.ts';
import { layoutInWorker, type ElkLayout } from '../elk.ts';
import { recall, remember } from '../memory.ts';
import { layoutMap, type MapLayout, type Size } from './layout.ts';

interface Entry {
  promise: Promise<MapLayout>;
  layout?: MapLayout;
}

/** A map whose cards get other sizes, such as data stores big enough to show their tables. */
export interface MapVariant {
  /** Names the variant among the layouts kept for a dataset. */
  key: string;
  size(componentId: string): Size | undefined;
}

const KEY = 'map.layout';

const keyOf = (variant: MapVariant | undefined) => (variant ? `${KEY}.${variant.key}` : KEY);

/**
 * The map of a dataset, laid out once from every component and interaction, without filters,
 * so that every page and every filter shows the same picture. It lasts while the dataset is
 * open; a failed layout is tried again the next time.
 */
export function mapLayoutFor(
  model: DatasetModel,
  elk: ElkLayout = layoutInWorker,
  variant?: MapVariant,
) {
  const key = keyOf(variant);
  const known = recall<Entry>(model, key);
  if (known) return known.promise;
  const graph = buildGraph({ model, filter: {}, now: new Date() }, { perspective: 'logical' });
  const entry: Entry = {
    promise: layoutMap(graph, elk, variant?.size).then(
      (layout) => {
        entry.layout = layout;
        return layout;
      },
      (error: unknown) => {
        remember<Entry | undefined>(model, key, undefined);
        throw error;
      },
    ),
  };
  remember(model, key, entry);
  return entry.promise;
}

/** The map of a dataset when it is laid out already. */
export function readyMapLayout(model: DatasetModel, variant?: MapVariant): MapLayout | undefined {
  return recall<Entry>(model, keyOf(variant))?.layout;
}

export type MapLayoutState =
  | { status: 'pending' }
  | { status: 'ready'; layout: MapLayout }
  | { status: 'failed'; message: string };

/** The map of the open dataset, laid out in a web worker on first use. */
export function useMapLayout(model: DatasetModel, variant?: MapVariant): MapLayoutState {
  const [state, setState] = useState<MapLayoutState>(() => {
    const layout = readyMapLayout(model, variant);
    return layout ? { status: 'ready', layout } : { status: 'pending' };
  });
  useEffect(() => {
    const layout = readyMapLayout(model, variant);
    if (layout) {
      setState((current) =>
        current.status === 'ready' && current.layout === layout
          ? current
          : { status: 'ready', layout },
      );
      return undefined;
    }
    let current = true;
    setState({ status: 'pending' });
    mapLayoutFor(model, layoutInWorker, variant).then(
      (ready) => {
        if (current) setState({ status: 'ready', layout: ready });
      },
      (error: unknown) => {
        if (current) setState({ status: 'failed', message: String(error) });
      },
    );
    return () => {
      current = false;
    };
    // A variant is the same while its key is.
  }, [model, variant?.key]);
  return state;
}
