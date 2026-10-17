import { describe, expect, it } from 'vitest';
import { connector, type Box } from '../src/nav/connector.ts';

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

/** The start and end points of a path written by connector. */
function ends(path: string | undefined): { start: number[]; end: number[] } {
  const numbers = (path ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  return { start: numbers.slice(0, 2), end: numbers.slice(-2) };
}

describe('the lines of the home page', () => {
  it('leave and enter boxes side by side at the sides that face each other', () => {
    const { start, end } = ends(connector(box(0, 0, 100, 30), box(300, 100, 100, 30)));
    expect(start).toEqual([100, 24]);
    expect(end).toEqual([300, 106]);
  });

  it('leave and enter boxes above each other at the top and the bottom', () => {
    const { start, end } = ends(connector(box(0, 200, 400, 30), box(50, 0, 100, 30)));
    expect(start).toEqual([100, 200]);
    expect(end).toEqual([144, 30]);
  });

  it('meet a stacked box at its side, not through the box above it', () => {
    const { start, end } = ends(connector(box(13, 42, 120, 29), box(268, 233, 522, 35)));
    expect(start).toEqual([133, 65]);
    expect(end).toEqual([268, 239]);
  });

  it('meet a wide box near the point closest to the other box', () => {
    const { end } = ends(connector(box(900, 0, 80, 20), box(200, 100, 560, 30)));
    expect(end).toEqual([760, 106]);
  });

  it('draw no line between a box and the box it sits in', () => {
    expect(connector(box(10, 10, 100, 30), box(0, 0, 600, 200))).toBeUndefined();
    expect(connector(box(0, 0, 600, 200), box(10, 10, 100, 30))).toBeUndefined();
  });
});
