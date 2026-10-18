---
status: accepted
date: 2026-10-15
---

# A frame around every page: a home page, a tree of pages and a palette

> The board as the home page was replaced by the map with an inspector
> ([ADR 0012](0012-map-first-navigation.md)); the tree of pages, the breadcrumbs and the palette
> stay.

## Context and problem statement

Visual iteration F compared four frames around the same pages: a hub board as the home page, a
documentation sidebar, search first, and an IDE-like workbench. The maintainer kept the first
three together: the hub's board as the home page, the sidebar's tree and breadcrumbs around
every other page, and the search palette with its related pages on every page
([iteration F](../evaluation/iteration-f.md)). The viewer had a row of links in the top bar, a
search box, and breadcrumbs of its own on some pages.

The prototypes shared one model of the pages and the links between them, which walked the whole
dataset for each question, and embedded the views in frames. How does the frame become part of
the viewer, and where does the page model live?

## Decision drivers

- Addresses are a public interface: links to the architecture overview (`#/`) keep working.
- The first view stays near the baseline of [ADR 0004](0004-switchable-views-in-the-viewer.md).
- The frame works for a dataset with 2,000 components as well as for the demo.
- Every page is reachable by keyboard, and the palette is a proper dialog.

## Considered options

Where the home page lives:

1. At `#/`, moving the architecture overview to a new address
2. At a new address, `#/home`, where the viewer starts and the brand leads

Where the page model lives:

3. In the viewer, as in the prototypes
4. In @domain-map/core, indexed once per model

## Decision outcome

Chosen options: 2 and 4.

- **The home page at `#/home`.** A dataset opened without an address, and the demo opened from
  the start screen, start there, and the brand in the top bar leads back; `#/` stays the
  architecture overview, so existing links and saved views keep their meaning. The board shows
  every component up to 120 components and only the domains with a count above, and each family
  of pages lists its first pages with a link to the rest.
- **The page model in the core.** `describeSite` gives the tree of pages (home, five sections,
  domains, components, flows, data stores and tables, contracts, deployment resources) and, for
  any page, the pages it leads to, grouped by why. Who offers and uses each document and who
  reads and writes each table are indexed in one pass.
- **The frame.** Every page has the tree on the left, the home page too since 2026-10-18, which
  the reader can fold away, and breadcrumbs from the home page down, which replace the
  breadcrumbs the pages had of their own. The palette opens with Ctrl+K or Cmd+K on every page, searches every page with
  the dataset's search index and the page titles, and with nothing typed lists the pages the
  current one leads to. The top bar keeps its search box, and its links to the sections only
  when the tree is folded away (changed on 2026-10-17 and 2026-10-18, as the tree lists the same
  sections).
- **Loading.** The home page, the tree, the breadcrumbs and the palette's dialog load with the
  page model when they are first shown; only the palette's button and the frame's layout are in
  the first load.
- **Pages without a view of their own.** A domain's page is the architecture with the domain in
  the filter, and a deployment resource's page is the deployment page with the resource
  selected.

### Consequences

- Good, because a reader starts from everything at a look, always sees where a page sits, and
  can jump anywhere from the keyboard.
- Good, because the page model is tested once in the core and serves the hub, the tree, the
  breadcrumbs and the palette alike.
- Bad, because the tree takes room from the diagrams; folding it away gives the room back.
- Neutral: the home page is not at the root address. A major version could move it there.

### Confirmation

- `npm run test:e2e` runs the navigation journeys: the start on the home page, the lines on the
  board, the breadcrumbs, the tree with the keyboard, folding the tree away, and the palette.
- The style sheets of the frame and the home page only style their own classes, by prefix.
- On the generated dataset with 2,000 components the home page draws within 15 s of opening the
  file and the tree of a component page within 5 s; the figures are in
  [built-in views](../evaluation/built-in-views.md).
