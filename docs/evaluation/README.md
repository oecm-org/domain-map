# Evaluation

DomainMap's views were chosen in two stages. First, library candidates were compared on
branches of their own against the same gates and measurements (iterations 0 and 1). Then,
from the second round on, clearly different visual approaches were compared as prototypes
(visual iterations A to F). This page keeps the gates every build must pass, the acceptance
suite, the schedule of the rounds and how a round works.

## How the libraries were chosen

Each credible library was built as a thin adapter on a `candidate/<area>-<name>` branch, all
candidates were measured against the same hard gates, scored on usability, scale, integration
cost, bundle size, maintenance and accessibility, and tried hands-on in timed sessions. The
[iteration 0](iteration-0.md) and [iteration 1](iteration-1.md) reports record the results.
The candidates proved too alike, so the visual iterations took over. The kept views are built
into `main` with @xyflow/react and elkjs
([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md)), LikeC4 is offered as a page of its
own ([ADR 0005](../adr/0005-likec4-as-an-exported-page.md)), and every candidate branch is
archived as a tag, `archive/candidate/<name>`. The tooling that prepared, measured and served
the candidates was removed on 2026-10-16; it is in the history before that date.

### Not considered for now

These can be revisited if a need arises that the current views do not meet.

- **Sigma.js:** no nested (compound) nodes, so clusters containing workloads cannot be
  shown.
- **dagre as the only layout engine:** cannot route edges between nested groups.
- **JointJS:** MPL-2.0 core; the advanced navigation and layout features are commercial.
- **Redoc (community edition):** its side menu loads a remote image, which breaks the
  no-network rule.
- **Scalar API Reference:** several network-capable features are enabled by default, and
  the bundle is very large.
- **Stoplight Elements, RapiDoc:** kept in reserve for the contract area.
- **EventCatalog:** would duplicate the dataset model; parts are commercially licensed.
- **Mermaid:** heavy and static for interactive flows; a possible export target later.

### Smaller choices

- **Schema source:** decided in [ADR 0002](../adr/0002-schema-source-format.md): JSON Schema
  authored in YAML, with generated types.
- **Client-side search:** a small built-in index behind the `SearchIndex` interface (about
  11 ms per query on 2,000 components and 20,000 interactions). MiniSearch, FlexSearch and
  Fuse.js can be compared against it behind the same interface.
- **Routing:** a small built-in hash router with no dependencies. The route format is the
  public interface, so a library such as TanStack Router can replace it later.

## Hard gates

Every build must pass these, and the CI checks them on every pull request:

- **zero outbound network requests while viewing:** every end-to-end journey aborts and
  reports requests outside the viewer and Content Security Policy violations
  (`npm run test:e2e`);
- **no `unsafe-eval`** in the Content Security Policy of the build (`wasm-unsafe-eval` only with
  an ADR): a unit test freezes the policy and `npm run check:bundle` reads it from the build;
- **every bundled dependency on the license allowlist** of `tools/bundle/licenses.ts`:
  permissive licenses (MIT, ISC, BSD, Apache-2.0 and similar) are accepted; file-level
  copyleft licenses (EPL-2.0, MPL-2.0) only for unmodified dependencies, whose license texts
  then ship in the notices; anything else needs an ADR first. `npm run check:bundle` reads the
  list from the dependency report of the build;
- **a single React instance:** a unit test checks that the lockfile installs `react` and
  `react-dom` once, and `npm run check:bundle` that each is bundled once;
- **what loads before the first view** stays within 160 kB (gzip): the 142.3 kB baseline of
  iteration 1 with 5 kB more at first, raised in 0.14.0 when the map pages had taken those 5 kB
  (`npm run check:bundle`);
- **the acceptance journeys pass.**

`npm run check:bundle` reads `packages/viewer/dist`, so it runs after `npm run viewer:build`
or `npm run test:e2e`.

## Acceptance suite

The Playwright journeys in `e2e/` are tagged `@shared` (lists, panels, search, filters,
flows, contracts, data, saved views, offline behavior), `@graph`, `@flow` and `@contract`. The
`@shared` journeys always run with the list and raw renderers
(`graph=list&contracts=raw&flows=list`), which every build keeps; renderers must also pass the
journeys of their area. Every graph view publishes a test API (`window.__domainMapTest`) that
reports the screen position, label and state of drawn components and edges and can bring one
into view; flow views publish `window.__domainMapFlowTest` for their steps. The tests read
positions from them but still click and type with real input events, so canvas-based
renderers receive the same interactions as DOM-based ones. DOM renderers get the APIs from
`data-*` attributes; others implement `createTestApi`. Only drawn elements count.

Renderers are registered in the `active.ts` of their area (`graph`, `flows`, `data`,
`contracts`, `deployment`); the first one is the default. The journeys of an area run once for
every renderer listed in `e2e/renderers.ts`, which a unit test keeps equal to the registries,
and each journey checks that the named renderer drew the page. Narrow a run with
`DOMAINMAP_GRAPH=<id>[,<id>] npx playwright test graph` or
`DOMAINMAP_FLOWS=<id> npx playwright test flow`.

The `@contract` journeys open operations, messages and a protobuf contract directly and
check that the renderer shows what a reader needs without further clicks: the fields of a
request, referenced parameters, error responses, a message payload, the channel of an
AsyncAPI operation. They look for visible text inside the element marked
`data-contract-renderer`, so they suit any renderer that draws HTML. Select a renderer
with `DOMAINMAP_CONTRACTS=<id> npx playwright test contract`.

## Scale

On the generated dataset with 2,000 components and 20,000 interactions, every view must draw
the overview within 15 seconds and a component, a flow or a page of its own within 5. The
scale journeys are opt-in:

```sh
npm run generate:large
DOMAINMAP_SCALE=1 npx playwright test scale --workers=1
```

Each view is measured in a test of its own, one after the other, and the times and heap sizes
are attached to the tests as annotations named `<view> <measurement>`. The results of each
round are in [built-in views](built-in-views.md).

## Agent benchmark

Whether the dataset makes an AI agent faster, cheaper or more often right is measured by asking
a headless Claude Code the same questions about a synthetic system with and without the dataset;
the method, the sizes of the dataset's shapes and the results are on the
[agent benchmark](benchmark.md) page.

## Schedule

- **Iteration 0, gate checks:** done; see the [report](iteration-0.md).
- **Iteration 1, renderer candidates in the viewer:** done; see the [report](iteration-1.md).
  The candidates proved too alike, so the evaluation continues with visual iterations.
- **Visual iteration A, component chart:** done; see the [report](iteration-a.md). All four
  approaches are kept as switchable views, and are built in; see
  [built-in views](built-in-views.md).
- **Visual iteration B, flow chart:** done; see the [report](iteration-b.md). The swimlane, the
  route on the map and the sequence diagram are built in, and the LikeC4 page draws every way
  through a flow as a dynamic view.
- **Visual iteration C, data structures:** done; see the [report](iteration-c.md). All four
  approaches are kept as switchable views, and are built in
  ([ADR 0006](../adr/0006-switchable-data-views.md)); see [built-in views](built-in-views.md).
- **Visual iteration D, contract pages:** done; see the [report](iteration-d.md). The API
  reference, the contract graph and two designs of the schema explorer are kept as switchable
  views; the contract layer joins the route and the map. They are built in
  ([ADR 0007](../adr/0007-switchable-contract-views.md)); see [built-in views](built-in-views.md).
- **Visual iteration F, navigation:** done; see the [report](iteration-f.md). The hub as the
  home page, the sidebar's tree around every other page and the search palette everywhere.
- **Visual iteration G, a guided line:** done; see the [report](iteration-g.md). Two outside
  reviews tried on a separate line; it became the main line: the map as the home page, an
  inspector beside every map, one search, and phases in flows
  ([ADR 0012](../adr/0012-map-first-navigation.md)).
- **Visual iteration E, deployment:** done; see the [report](iteration-e.md). All four
  approaches are kept as switchable views of a deployment page, and are built in
  ([ADR 0008](../adr/0008-switchable-deployment-views.md)); see
  [built-in views](built-in-views.md#deployment-views).
- **Built in, F:** the home page, the tree of pages and the palette frame every view
  ([ADR 0009](../adr/0009-navigation-frame.md)); see
  [built-in views](built-in-views.md#navigation).
- **Built in, B:** the sequence diagram as a fourth flow view, and LikeC4's dynamic views on the
  LikeC4 page; see [built-in views](built-in-views.md#sequence-diagram).
- **Next:** the maintainer reviews the built-in views on real data and drops the views that do
  not prove themselves.

## Visual iterations

From the second round on, each round covers one view and compares clearly different
visual approaches to it, instead of different libraries behind the same approach:

- **A, component and architecture chart:** a site generated with LikeC4 from the dataset,
  an own diagram in C4 style, a map with semantic zoom, and a radial focus graph.
- **B, flow chart:** LikeC4 dynamic views, a sequence diagram, a swimlane flowchart, and an
  animated route on the architecture map.
- **C, data structures:** an entity-relationship diagram, a CRUD matrix, one table in focus
  with its surroundings, and a data layer on the architecture map.
- **D, contract pages:** an API reference, a contract graph, a schema explorer and a contract
  layer on the map and the flows, each built twice by sessions running at the same time.
- **E, deployment:** the resources as boxes inside boxes, every component against every
  environment, the cloud, the data center and the outside side by side with the calls that
  cross, and the zoom map colored by hosting.
- **F, navigation:** a hub board as the home page, a documentation sidebar, search first, and
  an IDE-like workbench.

Rounds A to F started each approach as a **prototype**: a standalone page on the demo dataset,
presented with the others of its round in a gallery of private web pages, from which the
maintainer picked what to build into the viewer. The prototypes are archived as the tag
`archive/prototypes`.

Since the views are switched from a right-click menu on the drawing, a new approach is built
directly as another renderer of its area, on a branch of its own. It shows the same facts as
the other views, passes the [hard gates](#hard-gates) and the journeys of its area, and is
tried through the menu on the demos and on real data. The maintainer keeps it or drops it,
and the decision goes into the report of its round.

The views kept in iterations A to E are built in, inside the frame of F; their gates and measurements are in
[built-in views](built-in-views.md).
