import { summarizeCounts, type Count } from '@domain-map/core';
import { model, slotOf } from '../../shared/data.ts';

export interface Spot {
  id: string;
  x: number;
  y: number;
  /** 0 the focus, 1 a direct neighbor, 2 a neighbor of a neighbor. */
  ring: 0 | 1 | 2;
  /** Direction from the center, in radians, for placing the label outside. */
  angle: number;
  slot: number;
}

export interface Link {
  id: string;
  source: string;
  target: string;
  names: string[];
  summary: string;
  /** Into the focus, out of it, or further out. */
  direction: 'in' | 'out' | 'outer';
}

export interface Rings {
  focusId: string;
  spots: Map<string, Spot>;
  links: Link[];
  /** Radii of the two rings, for the guide circles. */
  radii: [number, number];
}

interface Pair {
  source: string;
  target: string;
  names: string[];
  protocols: Map<string, number>;
}

const pairs = new Map<string, Pair>();
for (const interaction of model.interactions.values()) {
  if (interaction.sourceId === interaction.targetId) continue;
  const key = `${interaction.sourceId}->${interaction.targetId}`;
  const pair = pairs.get(key) ?? {
    source: interaction.sourceId,
    target: interaction.targetId,
    names: [] as string[],
    protocols: new Map<string, number>(),
  };
  pairs.set(key, pair);
  pair.names.push(interaction.name ?? interaction.id);
  pair.protocols.set(interaction.protocol, (pair.protocols.get(interaction.protocol) ?? 0) + 1);
}

function summary(protocols: Map<string, number>): string {
  const counts: Count[] = [...protocols].map(([value, count]) => ({ value, count }));
  return summarizeCounts(counts);
}

function neighbors(id: string) {
  const callers = new Set<string>();
  const callees = new Set<string>();
  for (const pair of pairs.values()) {
    if (pair.target === id) callers.add(pair.source);
    if (pair.source === id) callees.add(pair.target);
  }
  return { callers, callees };
}

const byDomainThenName = (a: string, b: string) =>
  slotOf(a) - slotOf(b) ||
  (model.components.get(a)?.name ?? a).localeCompare(model.components.get(b)?.name ?? b);

/**
 * The focus in the middle; what calls it on the left half of the first ring and what it calls
 * on the right half, both read from top to bottom. The second ring holds the next step out,
 * each next to the neighbor it hangs from.
 */
export function layoutRings(focusId: string): Rings {
  const { callers, callees } = neighbors(focusId);
  const right = [...callees].sort(byDomainThenName);
  const left = [...callers].filter((id) => !callees.has(id)).sort(byDomainThenName);
  const half = Math.max(right.length, left.length, 1);
  const inner = Math.max(210, (half * 125) / Math.PI);
  const outer = inner + 180;

  const spots = new Map<string, Spot>();
  spots.set(focusId, {
    id: focusId,
    x: 0,
    y: 0,
    ring: 0,
    angle: Math.PI / 2,
    slot: slotOf(focusId),
  });
  // Angles run clockwise from the top; each half keeps a gap at the top and the bottom, and
  // each spot sits in the middle of an equal share of its half.
  const place = (ids: string[], from: number, to: number) => {
    ids.forEach((id, index) => {
      const angle = from + ((to - from) * (index + 0.5)) / ids.length;
      spots.set(id, {
        id,
        x: Math.cos(angle) * inner,
        y: Math.sin(angle) * inner,
        ring: 1,
        angle,
        slot: slotOf(id),
      });
    });
  };
  const gap = Math.PI / 7;
  place(right, -Math.PI / 2 + gap, Math.PI / 2 - gap);
  place(left, (3 * Math.PI) / 2 - gap, Math.PI / 2 + gap);

  const links: Link[] = [];
  for (const [key, pair] of pairs) {
    if (pair.source === focusId || pair.target === focusId) {
      links.push({
        id: key,
        source: pair.source,
        target: pair.target,
        names: pair.names,
        summary: summary(pair.protocols),
        direction: pair.target === focusId ? 'in' : 'out',
      });
    }
  }

  // The second ring: each newcomer hangs from the first neighbor that reaches it.
  const first = [...right, ...left];
  const step = first.length > 1 ? (2 * Math.PI - 4 * gap) / first.length : Math.PI / 3;
  for (const parentId of first) {
    const parent = spots.get(parentId) as Spot;
    const { callers: up, callees: down } = neighbors(parentId);
    const fresh = [...new Set([...down, ...up])]
      .filter((id) => !spots.has(id))
      .sort(byDomainThenName);
    const spread = Math.min(step * 0.9, (Math.PI / 10) * fresh.length);
    fresh.forEach((id, index) => {
      const angle =
        fresh.length === 1
          ? parent.angle
          : parent.angle - spread / 2 + (spread * index) / (fresh.length - 1);
      spots.set(id, {
        id,
        x: Math.cos(angle) * outer,
        y: Math.sin(angle) * outer,
        ring: 2,
        angle,
        slot: slotOf(id),
      });
    });
    for (const [key, pair] of pairs) {
      const other =
        pair.source === parentId ? pair.target : pair.target === parentId ? pair.source : undefined;
      if (other === undefined || spots.get(other)?.ring !== 2 || !fresh.includes(other)) continue;
      links.push({
        id: key,
        source: pair.source,
        target: pair.target,
        names: pair.names,
        summary: summary(pair.protocols),
        direction: 'outer',
      });
    }
  }
  return { focusId, spots, links, radii: [inner, spots.size > first.length + 1 ? outer : inner] };
}
