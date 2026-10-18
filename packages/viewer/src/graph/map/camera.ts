import type { Viewport } from '@xyflow/react';

/** A camera a map page was left with, and the size of the pane it was taken in. */
interface Kept {
  viewport: Viewport;
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}

const PREFIX = 'domainmap.camera:';
/** How far the pane may have changed size for a kept camera to still frame the same place. */
const SIZE_TOLERANCE = 0.15;

/** The address of a map page without its selection, which does not move the camera. */
export function cameraKey(hash: string): string {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query);
  params.delete('select');
  params.sort();
  return `${PREFIX}${path}?${params.toString()}`;
}

/**
 * The camera kept for a map page in this tab, so that Back finds the map where it was left; none
 * when the pane has another size by now, or when the browser keeps nothing.
 */
export function keptCamera(key: string, size: Size): Viewport | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Kept | null;
    if (!kept?.viewport) return undefined;
    const { x, y, zoom } = kept.viewport;
    if (![x, y, zoom, kept.width, kept.height].every(Number.isFinite) || zoom <= 0)
      return undefined;
    const close = (was: number, now: number) => Math.abs(was - now) <= now * SIZE_TOLERANCE;
    return close(kept.width, size.width) && close(kept.height, size.height)
      ? { x, y, zoom }
      : undefined;
  } catch {
    return undefined;
  }
}

export function keepCamera(key: string, viewport: Viewport, size: Size): void {
  try {
    const kept: Kept = { viewport, width: size.width, height: size.height };
    sessionStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // Without storage the map starts where it always does.
  }
}
