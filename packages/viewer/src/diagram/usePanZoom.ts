import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { Box } from './paths.ts';

export interface PanZoom {
  svg: RefObject<SVGSVGElement | null>;
  layer: RefObject<SVGGElement | null>;
  /** Shows the box, or everything, with a margin; animated unless asked otherwise. */
  fit(box?: Box, animate?: boolean): void;
  zoomBy(factor: number): void;
  /** The part of the drawing in view, in drawing coordinates. */
  view(): Box | undefined;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Pan and zoom for an SVG drawing with d3-zoom; the drawing goes into `layer`. Animations follow
 * the reader's wish for reduced motion.
 */
export function usePanZoom(
  bounds: Box | undefined,
  options: { maxScale?: number; margin?: number; onZoom?(scale: number): void } = {},
): PanZoom {
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown>>(undefined);
  const latest = useRef({ bounds, options });
  latest.current = { bounds, options };
  // The running animated fit, which a new fit, a zoom button or a drag or wheel stops.
  const frame = useRef(0);

  const apply = useCallback((target: ZoomTransform, animate: boolean) => {
    cancelAnimationFrame(frame.current);
    const element = svg.current;
    const zoomer = behavior.current;
    if (!element || !zoomer) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) {
      zoomer.transform(select(element), target);
      return;
    }
    const begin = zoomTransform(element);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const e = ease(t);
      const k = begin.k + (target.k - begin.k) * e;
      const x = begin.x + (target.x - begin.x) * e;
      const y = begin.y + (target.y - begin.y) * e;
      zoomer.transform(select(element), zoomIdentity.translate(x, y).scale(k));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);

  const fit = useCallback(
    (box?: Box, animate = true) => {
      const element = svg.current;
      const target = box ?? latest.current.bounds;
      if (!element || !target) return;
      const { width, height } = element.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const margin = latest.current.options.margin ?? 32;
      const scale = Math.min(
        latest.current.options.maxScale ?? 1.4,
        (width - 2 * margin) / Math.max(target.width, 1),
        (height - 2 * margin) / Math.max(target.height, 1),
      );
      const x = width / 2 - (target.x + target.width / 2) * scale;
      const y = height / 2 - (target.y + target.height / 2) * scale;
      apply(zoomIdentity.translate(x, y).scale(scale), animate);
    },
    [apply],
  );

  const zoomBy = useCallback((factor: number) => {
    cancelAnimationFrame(frame.current);
    if (svg.current && behavior.current) behavior.current.scaleBy(select(svg.current), factor);
  }, []);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 3])
      .on('start', (event: { sourceEvent: unknown }) => {
        // Only a gesture has a source event; the fit's own steps have none.
        if (event.sourceEvent) cancelAnimationFrame(frame.current);
      })
      .on('zoom', (event: { transform: ZoomTransform }) => {
        layer.current?.setAttribute('transform', event.transform.toString());
        latest.current.options.onZoom?.(event.transform.k);
      });
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    return () => {
      cancelAnimationFrame(frame.current);
      select(element).on('.zoom', null);
    };
  }, []);

  // The first time there is something to show, show all of it.
  const shown = useRef(false);
  useEffect(() => {
    if (!bounds || shown.current) return;
    shown.current = true;
    fit(bounds, false);
  }, [bounds, fit]);

  const view = useCallback((): Box | undefined => {
    const element = svg.current;
    if (!element) return undefined;
    const { width, height } = element.getBoundingClientRect();
    const transform = zoomTransform(element);
    const [x, y] = transform.invert([0, 0]);
    return { x, y, width: width / transform.k, height: height / transform.k };
  }, []);

  return { svg, layer, fit, zoomBy, view };
}
