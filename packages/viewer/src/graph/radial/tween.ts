import type { Point } from '../../diagram/paths.ts';
import type { Ring, Spot } from './layout.ts';

/** How long moving to another component takes. */
export const TWEEN_MS = 750;

/** Where a spot was drawn, which is what the next page starts from. */
export interface Placement extends Point {
  ring: Ring;
}

/** A spot as drawn in one frame. */
export interface Shown extends Placement {
  opacity: number;
  /** Newcomers grow from nothing. */
  scale: number;
  /** Spots of the previous picture that are fading out; they are not part of the graph. */
  leaving: boolean;
}

export type Frame = ReadonlyMap<string, Shown>;

/** A zoom transform: a scale, then a translation. */
export interface View {
  x: number;
  y: number;
  k: number;
}

/** Cubic ease in and out. */
export function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** The picture at rest. */
export function settled(spots: ReadonlyMap<string, Spot>): Map<string, Shown> {
  const frame = new Map<string, Shown>();
  for (const [id, spot] of spots)
    frame.set(id, { x: spot.x, y: spot.y, ring: spot.ring, opacity: 1, scale: 1, leaving: false });
  return frame;
}

/**
 * The picture at `progress` (0 to 1, eased) between where spots were and where they belong.
 * Spots that stay move; newcomers grow out of `origin`, where the new middle was before;
 * spots that are gone fade where they were.
 */
export function frameAt(
  from: ReadonlyMap<string, Placement & Partial<Shown>>,
  to: ReadonlyMap<string, Spot>,
  origin: Point,
  progress: number,
): Map<string, Shown> {
  const e = Math.min(1, Math.max(0, progress));
  const frame = new Map<string, Shown>();
  for (const [id, target] of to) {
    const source = from.get(id);
    const start = source ?? { x: origin.x, y: origin.y, opacity: 0, scale: 0 };
    const opacity = start.opacity ?? 1;
    const scale = start.scale ?? 1;
    frame.set(id, {
      x: start.x + (target.x - start.x) * e,
      y: start.y + (target.y - start.y) * e,
      ring: target.ring,
      opacity: opacity + (1 - opacity) * e,
      scale: scale + (1 - scale) * e,
      leaving: false,
    });
  }
  if (e < 1) {
    for (const [id, source] of from) {
      if (to.has(id)) continue;
      frame.set(id, {
        x: source.x,
        y: source.y,
        ring: source.ring,
        opacity: (source.opacity ?? 1) * (1 - e),
        scale: source.scale ?? 1,
        leaving: true,
      });
    }
  }
  return frame;
}

/** What to remember of a frame: where each spot of the graph stands. */
export function placements(frame: Frame): Map<string, Placement> {
  const result = new Map<string, Placement>();
  for (const [id, shown] of frame)
    if (!shown.leaving && shown.opacity > 0.05)
      result.set(id, { x: shown.x, y: shown.y, ring: shown.ring });
  return result;
}

export function viewAt(from: View, to: View, progress: number): View {
  const e = Math.min(1, Math.max(0, progress));
  return {
    x: from.x + (to.x - from.x) * e,
    y: from.y + (to.y - from.y) * e,
    k: from.k + (to.k - from.k) * e,
  };
}

export interface Animation {
  /** Jumps to the end at once. */
  finish(): void;
  cancel(): void;
  readonly running: boolean;
}

/**
 * Calls `step` with the eased progress on every animation frame for `duration` milliseconds,
 * ending with 1.
 */
export function animate(duration: number, step: (progress: number) => void): Animation {
  let handle = 0;
  let running = true;
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    step(ease(t));
    if (t < 1) handle = requestAnimationFrame(tick);
    else running = false;
  };
  handle = requestAnimationFrame(tick);
  return {
    finish() {
      if (!running) return;
      cancelAnimationFrame(handle);
      running = false;
      step(1);
    },
    cancel() {
      cancelAnimationFrame(handle);
      running = false;
    },
    get running() {
      return running;
    },
  };
}

/** Whether the reader asked for less motion. */
export function reducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
