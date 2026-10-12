// The views a page can be shown in. The prototypes of earlier rounds are embedded as they
// were built, each in its own frame; LikeC4 and rounds still in progress are linked.
import { model } from '../data.ts';
import type { Page } from './site.ts';

export type ViewName = 'c4' | 'map' | 'radial' | 'swimlane' | 'route' | 'sequence';

/** What the frame does in an embedded view to show a page there. */
export type Drive =
  | { type: 'overview' }
  | { type: 'component'; name: string }
  | { type: 'domain'; name: string }
  | { type: 'flow'; id: string };

export interface ViewChoice {
  view: ViewName;
  label: string;
  /** The round the view comes from. */
  round: string;
  drive: Drive;
}

export interface LinkedView {
  name: string;
  label: string;
  note: string;
  url?: string;
}

export const VIEW_LABELS: Record<ViewName, string> = {
  c4: 'C4 diagram',
  map: 'Zoom map',
  radial: 'Radial focus',
  swimlane: 'Swimlane',
  route: 'Route on the map',
  sequence: 'Sequence diagram',
};

// The built pages of the earlier rounds; build them before the navigation prototypes.
const sources = import.meta.glob<string>(
  '../../dist/{c4,map,radial,swimlane,route,sequence}.html',
  { query: '?raw', import: 'default' },
);
// Private addresses of published pages, kept out of the repository; see the README.
const linkFiles = import.meta.glob<Record<string, string>>('../../dist/links.json', {
  import: 'default',
  eager: true,
});
const links: Record<string, string> = Object.values(linkFiles)[0] ?? {};

export function isBuilt(view: ViewName): boolean {
  return `../../dist/${view}.html` in sources;
}

export async function loadView(view: ViewName): Promise<string | undefined> {
  return sources[`../../dist/${view}.html`]?.();
}

const choice = (view: ViewName, round: string, drive: Drive): ViewChoice => ({
  view,
  label: VIEW_LABELS[view],
  round,
  drive,
});

/** The embedded views that can show a page, first the one to open by default. */
export function viewsFor(page: Page): ViewChoice[] {
  const views = (() => {
    switch (page.kind) {
      case 'home':
      case 'section':
        return page.kind === 'section' && page.id !== 'architecture'
          ? []
          : [
              choice('c4', 'A', { type: 'overview' }),
              choice('map', 'A', { type: 'overview' }),
              choice('radial', 'A', { type: 'overview' }),
            ];
      case 'domain':
        return page.id === 'shared'
          ? [choice('map', 'A', { type: 'overview' })]
          : [
              choice('c4', 'A', { type: 'domain', name: page.title }),
              choice('map', 'A', { type: 'overview' }),
            ];
      case 'component':
        return [
          choice('c4', 'A', { type: 'component', name: page.title }),
          choice('map', 'A', { type: 'component', name: page.title }),
          choice('radial', 'A', { type: 'component', name: page.title }),
        ];
      case 'flow':
        return [
          choice('swimlane', 'B', { type: 'flow', id: page.id }),
          choice('route', 'B', { type: 'flow', id: page.id }),
          choice('sequence', 'B', { type: 'flow', id: page.id }),
        ];
      default:
        return [];
    }
  })();
  return views.filter((item) => isBuilt(item.view));
}

/** Views that open as their own page: LikeC4's sites and the candidates of later rounds. */
export function linkedViews(page: Page): LinkedView[] {
  const linked = (name: string, label: string, note: string): LinkedView => {
    const view: LinkedView = { name, label, note };
    if (links[name]) view.url = links[name];
    return view;
  };
  switch (page.family ?? (page.kind === 'home' ? 'architecture' : undefined)) {
    case 'architecture':
      return [linked('likec4', 'LikeC4', 'LikeC4’s own site, round A')];
    case 'flows':
      return [linked('likec4-flows', 'LikeC4 dynamic views', 'LikeC4’s own site, round B')];
    case 'data':
      return [
        linked('er', 'Entity-relationship diagram', 'candidate of round C'),
        linked('focus', 'Table focus', 'candidate of round C'),
        linked('matrix', 'Access matrix', 'candidate of round C'),
        linked('datamap', 'Data map', 'candidate of round C'),
      ];
    default:
      return [];
  }
}

/** Which round decides the view of a page that has none yet. */
export function pendingRound(page: Page): { what: string; round: string } | undefined {
  switch (page.family) {
    case 'data':
      return { what: 'data structure view', round: 'round C, in progress' };
    case 'contracts':
      return { what: 'contract page', round: 'a later round' };
    case 'deployment':
      return { what: 'deployment view', round: 'a later round' };
    case 'flows':
      return page.kind === 'section'
        ? { what: 'overview of all flows', round: 'not planned yet' }
        : undefined;
    default:
      return undefined;
  }
}

/** Names in embedded views lead back to pages. */
export function keyForName(name: string): string | undefined {
  for (const component of model.components.values())
    if (component.name === name) return `component/${component.id}`;
  for (const domain of model.domains.values())
    if (domain.name === name) return `domain/${domain.id}`;
  for (const flow of model.flows.values()) if (flow.name === name) return `flow/${flow.id}`;
  return undefined;
}

/** The view to show a page in: the one the reader picked, else the first that fits. */
export function pickView(page: Page, wanted: string | undefined): ViewChoice | undefined {
  const views = viewsFor(page);
  return views.find((item) => item.view === wanted) ?? views[0];
}
