import type { DeploymentSite } from '@domain-map/core';

export const CARD = { width: 176, height: 46 };
const COLUMN = 196;
const ROW = 60;
const HEAD = 52;
const PAD = 12;
const GAP = 44;
const LINK = { width: 200, height: 52 };
/** Room above the zones for the calls that go over the top. */
export const TOP = 70;

/** Above this many cards the drawing groups the components of a place by domain. */
export const GROUP_ABOVE = 150;

export interface TopologyInput {
  /** The components to draw, in drawing order, with the place each one runs in. */
  components: readonly { id: string; site: DeploymentSite; domainId?: string }[];
  /** The calls between them, and which of them cross between places. */
  calls: readonly { id: string; sourceId: string; targetId: string; across: boolean }[];
  /** Networks that link places, such as a VPN. */
  links: readonly { id: string }[];
  domainOrder: ReadonlyMap<string, number>;
}

export interface TopologyCard {
  key: string;
  site: DeploymentSite;
  /** A component, or the components of one domain in one place. */
  componentIds: string[];
  domainId?: string;
  x: number;
  y: number;
}

export interface TopologyZone {
  site: DeploymentSite;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TopologyLine {
  key: string;
  from: string;
  to: string;
  interactionIds: string[];
  across: boolean;
  /** The two places, sorted and joined: "cloud-outside". */
  boundary: string;
}

/** The calls that cross between two places, as one band when the drawing is grouped. */
export interface TopologyBand {
  key: string;
  from: DeploymentSite;
  to: DeploymentSite;
  interactionIds: string[];
}

export interface TopologyLayout {
  width: number;
  height: number;
  grouped: boolean;
  /** Only in a grouped drawing, which draws no lines between its boxes. */
  bands: TopologyBand[];
  zones: TopologyZone[];
  cards: Map<string, TopologyCard>;
  /** The card of each component. */
  cardOf: Map<string, string>;
  lines: TopologyLine[];
  links: { id: string; x: number; y: number; width: number; height: number }[];
}

const ORDER: readonly DeploymentSite[] = ['outside', 'cloud', 'unplaced', 'datacenter'];

/**
 * The places side by side: the outside systems, the cloud, the links and the components with
 * no recorded place between, and the data center; each place a grid of cards. Large drawings
 * group the components of a place by domain and draw only the calls that cross.
 */
export function layoutTopology(input: TopologyInput): TopologyLayout {
  const grouped = input.components.length > GROUP_ABOVE;
  const cards = new Map<string, TopologyCard>();
  const cardOf = new Map<string, string>();
  const bySite = new Map<DeploymentSite, TopologyCard[]>();
  for (const component of input.components) {
    const key = grouped
      ? `group:${component.site}:${component.domainId ?? ''}`
      : `component:${component.id}`;
    let card = cards.get(key);
    if (!card) {
      card = {
        key,
        site: component.site,
        componentIds: [],
        ...(component.domainId !== undefined ? { domainId: component.domainId } : {}),
        x: 0,
        y: 0,
      };
      cards.set(key, card);
      const list = bySite.get(component.site);
      if (list) list.push(card);
      else bySite.set(component.site, [card]);
    }
    card.componentIds.push(component.id);
    cardOf.set(component.id, key);
  }
  if (grouped) {
    const rank = (card: TopologyCard) => input.domainOrder.get(card.domainId ?? '') ?? Infinity;
    for (const list of bySite.values()) list.sort((a, b) => rank(a) - rank(b));
  }

  const columnsFor = (count: number) => Math.min(4, Math.max(1, Math.ceil(count / 6)));
  const rowsFor = (count: number) => Math.ceil(count / columnsFor(count));
  const middle = (bySite.get('unplaced')?.length ?? 0) > 0 || input.links.length > 0;
  const linkRows = input.links.length;
  let height = 300;
  for (const site of ORDER) {
    const count = bySite.get(site)?.length ?? 0;
    if (count === 0) continue;
    const extra = site === 'unplaced' ? linkRows * (LINK.height + 18) : 0;
    height = Math.max(height, HEAD + rowsFor(count) * ROW + PAD + extra);
  }
  if (middle && (bySite.get('unplaced')?.length ?? 0) === 0)
    height = Math.max(height, linkRows * (LINK.height + 18) + 40);

  const zones: TopologyZone[] = [];
  const links: TopologyLayout['links'] = [];
  let x = 20;
  for (const site of ORDER) {
    const list = bySite.get(site) ?? [];
    if (site === 'unplaced') {
      if (!middle) continue;
      // The middle column: the links on top, the components with no place below.
      const width = Math.max(LINK.width, list.length > 0 ? columnsFor(list.length) * COLUMN : 0);
      input.links.forEach((link, index) => {
        links.push({
          id: link.id,
          x: x + (width - LINK.width) / 2,
          y: TOP + 40 + index * (LINK.height + 18),
          ...LINK,
        });
      });
      if (list.length > 0) {
        const top = TOP + linkRows * (LINK.height + 18) + (linkRows > 0 ? 30 : 0);
        const zoneHeight = height - (top - TOP);
        zones.push({ site, x, y: top, width: width + PAD * 2, height: zoneHeight });
        place(list, x + PAD, top, width);
      }
      x += width + PAD * 2 + GAP;
      continue;
    }
    if (list.length === 0) continue;
    const width = columnsFor(list.length) * COLUMN;
    zones.push({ site, x, y: TOP, width: width + PAD * 2, height });
    place(list, x + PAD, TOP, width);
    x += width + PAD * 2 + GAP;
  }

  // One line per call; a grouped drawing has one band per pair of places instead.
  const lines: TopologyLine[] = [];
  const bands = new Map<string, TopologyBand>();
  for (const call of input.calls) {
    const from = cardOf.get(call.sourceId);
    const to = cardOf.get(call.targetId);
    if (!from || !to || from === to) continue;
    const a = cards.get(from)?.site ?? 'unplaced';
    const b = cards.get(to)?.site ?? 'unplaced';
    const [first, second] = [a, b].sort() as [DeploymentSite, DeploymentSite];
    if (grouped) {
      if (!call.across) continue;
      const key = `${first}-${second}`;
      const band = bands.get(key);
      if (band) band.interactionIds.push(call.id);
      else bands.set(key, { key, from: first, to: second, interactionIds: [call.id] });
      continue;
    }
    lines.push({
      key: `call:${call.id}`,
      from,
      to,
      interactionIds: [call.id],
      across: call.across,
      boundary: `${first}-${second}`,
    });
  }

  return {
    width: Math.max(x - GAP + 20, 400),
    height: TOP + height + 20,
    grouped,
    bands: [...bands.values()],
    zones,
    cards,
    cardOf,
    lines,
    links,
  };

  function place(list: readonly TopologyCard[], left: number, top: number, width: number) {
    const columns = columnsFor(list.length);
    const columnWidth = width / columns;
    list.forEach((card, index) => {
      card.x = left + (index % columns) * columnWidth + (columnWidth - CARD.width) / 2;
      card.y = top + HEAD + Math.floor(index / columns) * ROW;
    });
  }
}

/** The path of a band above the zones of its two places, and where its label goes. */
export function bandPath(
  layout: TopologyLayout,
  band: TopologyBand,
): { d: string; label: { x: number; y: number } } | undefined {
  const from = layout.zones.find((zone) => zone.site === band.from);
  const to = layout.zones.find((zone) => zone.site === band.to);
  if (!from || !to) return undefined;
  const a = { x: from.x + from.width / 2, y: from.y };
  const b = { x: to.x + to.width / 2, y: to.y };
  // Bands between places further apart rise higher, so that they do not cover each other.
  const top = Math.max(12, TOP - 24 - Math.abs(b.x - a.x) / 40);
  return {
    d: `M${a.x},${a.y} C${a.x},${top} ${b.x},${top} ${b.x},${b.y}`,
    label: { x: (a.x + b.x) / 2, y: top + (a.y - top) * 0.25 },
  };
}

/** The path of a line between two cards; between the outside and the data center over the top. */
export function linePath(layout: TopologyLayout, line: TopologyLine): string {
  const from = layout.cards.get(line.from);
  const to = layout.cards.get(line.to);
  if (!from || !to) return '';
  const a = { x: from.x + CARD.width / 2, y: from.y + CARD.height / 2 };
  const b = { x: to.x + CARD.width / 2, y: to.y + CARD.height / 2 };
  if (line.boundary === 'datacenter-outside') {
    const top = 18;
    return `M${a.x},${a.y} C${a.x},${top} ${b.x},${top} ${b.x},${b.y}`;
  }
  const bend = line.across ? 0.12 : 0.22;
  const control = {
    x: (a.x + b.x) / 2 - (b.y - a.y) * bend,
    y: (a.y + b.y) / 2 + (b.x - a.x) * bend,
  };
  return `M${a.x},${a.y} Q${control.x},${control.y} ${b.x},${b.y}`;
}
