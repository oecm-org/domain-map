# Visual iteration F: navigation

The navigation round compared four frames around the same pages: the component charts, the
flows, the data, the contracts and the deployment. Every prototype offered the same pages and
the same links between them (`prototypes/shared/nav/site.ts`); only the frame differed. The
maintainer compared them through a gallery of private pages and a decision page with the home
page and one component page of each, on 2026-10-14.

## Approaches

| Prototype   | Approach                                                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `hub`       | One board is the home page: the architecture in the middle, flows, data, contracts and deployment around it; every page lists its exits. |
| `sidebar`   | A documentation site: a page tree on the left, a breadcrumb, an outline of the page on the right, pages that read from top to bottom.    |
| `search`    | A search page as the home page, a palette on every page (Ctrl+K) and the related pages beside the view.                                  |
| `workbench` | An IDE: a tree, tabs with the view switch, details on the right and references below.                                                    |

## Decision

- **The hub, the sidebar and the search together.** They share one page and link model, so
  they combine: the hub's board is the home page, the sidebar's tree and breadcrumb frame every
  other page, and the search palette with its related pages is on every page.
- **The workbench is dropped.** It has the most panels and leaves the least room for the
  diagrams, which suits a tool for reading less than the others.

## Notes for building it in

- The prototypes embed the earlier views in frames and weigh about 9 MB each. Built in, the
  frame uses the viewer's own routes and loads each view when it is opened.
- The board shows every component at once, which suits the demo. With thousands of components
  the board needs a limit, such as domains only, and the tree and the search carry the rest.

## Built in

The frame joined the viewer on 2026-10-15 ([ADR 0009](../adr/0009-navigation-frame.md)). The
home page lives at `#/home`, where a dataset opened without an address starts, so that the
architecture overview keeps its address `#/`. The page model moved into `@domain-map/core`,
indexed once per model; the views are the viewer's own, loaded when opened, instead of frames.
Above 120 components the board shows the domains with a count, and each family its first pages.
