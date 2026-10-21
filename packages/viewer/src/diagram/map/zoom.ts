/**
 * Asks the map on the page to zoom to a region from outside it, such as from the inspector
 * beside it. The map listens while it is drawn; with no map, nothing happens.
 */
type Listener = (regionId: string) => void;

const listeners = new Set<Listener>();

export function zoomMapTo(regionId: string): void {
  for (const listener of listeners) listener(regionId);
}

/** Listens for requests to zoom to a region, until the function it returns is called. */
export function onMapZoom(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
