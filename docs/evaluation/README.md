# Candidate evaluation

Where several libraries could satisfy a requirement, DomainMap does not pick one upfront.
Each credible candidate is built as a thin adapter on its own branch, all candidates are
measured against the same requirements, and the weakest are eliminated after each
iteration until one remains. The final choice and the reasons for every elimination are
recorded in an [architecture decision record](../adr/).

## Branch model

- **`main`** holds everything the candidates share: the dataset schema, the core
  (parsing, validation, normalized model), the CLI, the view model (aggregation,
  traversal, derived edges), the viewer shell, the renderer interfaces
  (`GraphRenderer`, `ContractRenderer`), fallback renderers (a list instead of a graph,
  the raw document focused on the target instead of a rendered contract), the demo data,
  the dataset generator, the acceptance suite and the evaluation tooling. Only `main` is
  released.
- **`candidate/<area>-<name>`** branches contain one thin adapter: a folder such as
  `packages/viewer/src/graph/likec4/` with the renderer, its dependencies in
  `packages/viewer/package.json`, and the line in `active.ts` that makes it the default.
  `main` is merged into every candidate at the start of each iteration.
- The renderer interfaces are versioned and frozen during an iteration. Changes land at
  iteration boundaries and are merged into all candidates at the same time.
- The winner is squash-merged into `main` together with its ADR. Eliminated candidates
  are tagged `archive/<branch>` and their branches are deleted.
- `npm run eval:prepare` checks every candidate out side by side with `git worktree` in
  `../domain-map-candidates/<id>`, each with its own `node_modules`, and
  `npm run eval:serve` serves each on its own port (4101-4105).

## Areas and candidates

| Area     | Branch                                | Candidate                                                           | Main risks to examine                                                                                                                                                                                                                                                         |
| -------- | ------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Graph    | `candidate/graph-xyflow-elk`          | @xyflow/react with elkjs (layout in a web worker)                   | Scale with a DOM-based renderer, layout time                                                                                                                                                                                                                                  |
| Graph    | `candidate/graph-likec4`              | @likec4/diagram                                                     | Ships its own React copy; must accept a model built at runtime; remote font by default; Graphviz WebAssembly needs `wasm-unsafe-eval`; identifiers derived from nesting                                                                                                       |
| Graph    | `candidate/graph-cytoscape`           | Cytoscape.js with cytoscape-elk or fcose                            | Canvas rendering: rich cards need overlays; accessibility; testability                                                                                                                                                                                                        |
| Contract | `candidate/contract-custom`           | Own focused operation, message and schema panel with `$ref` closure | Effort to cover OpenAPI 3.0-3.2 and AsyncAPI 2.6/3.0                                                                                                                                                                                                                          |
| Contract | `candidate/contract-swagger-asyncapi` | swagger-ui-react with @asyncapi/react-component                     | Deep linking broken in the React flavor; writes to `location.hash`; install-time analytics dependency; outdated AsyncAPI renderer dependencies; large bundle. "Try it out" and the online validator must be disabled, specs reduced to the target, remote references blocked. |

The kept views of the visual iterations are built into `main` with @xyflow/react and elkjs
([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md)), and the contract pages of
[iteration D](iteration-d.md) replace the structured contract view. Every candidate branch is
therefore archived as a tag, `archive/candidate/<name>`, and none is served or measured.

### Not considered for now

These can be revisited if all candidates in an area fail.

- **Sigma.js:** no nested (compound) nodes, so clusters containing workloads cannot be
  shown.
- **dagre as the only layout engine:** cannot route edges between nested groups. It may
  still serve as an alternative layout inside the xyflow candidate.
- **JointJS:** MPL-2.0 core; the advanced navigation and layout features are commercial.
- **Redoc (community edition):** its side menu loads a remote image, which breaks the
  no-network rule.
- **Scalar API Reference:** several network-capable features are enabled by default, and
  the bundle is very large.
- **Stoplight Elements, RapiDoc:** kept in reserve for the contract area.
- **EventCatalog:** would duplicate the dataset model; parts are commercially licensed.
- **Mermaid:** heavy and static for interactive flows; a possible export target later.

### Smaller choices without branches

- **Schema source:** decided in [ADR 0002](../adr/0002-schema-source-format.md): JSON Schema
  authored in YAML, with generated types.
- **Client-side search:** a small built-in index behind the `SearchIndex` interface is the
  baseline (about 11 ms per query on 2,000 components and 20,000 interactions). MiniSearch,
  FlexSearch and Fuse.js can be compared against it behind the same interface.
- **Routing:** a small built-in hash router with no dependencies. The route format is the
  public interface, so a library such as TanStack Router can replace it later.

## Hard gates

A candidate that fails any gate is eliminated immediately. `npm run eval` checks them all:

- **zero outbound network requests while viewing:** every end-to-end test aborts and
  reports requests outside the viewer and Content Security Policy violations;
- **no `unsafe-eval`** in the Content Security Policy of the build (`wasm-unsafe-eval`
  only with an ADR);
- **every bundled dependency on the license allowlist:** permissive licenses (MIT, ISC,
  BSD, Apache-2.0 and similar) are accepted; file-level copyleft licenses (EPL-2.0,
  MPL-2.0) only for unmodified dependencies, whose license texts then ship in the notices;
  anything else needs an ADR first. The list comes from the dependency report of the build;
- **a single React instance:** one installed copy of `react` and `react-dom`
  (`npm query`) and one bundled version of each;
- **the acceptance journeys of the current iteration pass.**

## Scoring

Each criterion is scored from 1 to 5 and weighted:

| Criterion                                                                 | Weight |
| ------------------------------------------------------------------------- | ------ |
| Requirement fit and usability                                             | 35%    |
| Scale: layout time, frame rate, memory, first render on the large dataset | 20%    |
| Integration cost: adapter size, workarounds, patches                      | 15%    |
| Bundle size, measured as the increase over the `main` baseline            | 10%    |
| Maintenance health                                                        | 10%    |
| Accessibility                                                             | 10%    |

### Usability testing

Usability is the main goal, so it is judged by using the candidates, not by looking at
pictures of them.

- `npm run eval:serve` starts the baseline (the evaluation build of `main`, which opens the
  C4 chart and the swimlane and offers the other views and the lists a click away) and every
  candidate on its own loopback port. A launcher page at
  `http://127.0.0.1:4100` links to them; with `--blind` the candidates appear as A, B, C
  until the scores are in. Candidates label their renderer neutrally (for example
  "Diagram") so that the viewer itself does not give the name away, although a library
  may still be recognizable by its look.
- Every candidate runs the complete viewer shell, so navigation can be tested end to end:
  search, focus, pair view, flow steps, contracts, back and forward, deep links and
  keyboard use.
- Each iteration has a fixed task list in `docs/evaluation/tasks-<n>.md`, with the
  answers in a separate file. Each task names its area (`Area: graph`, `contracts` or
  `flows`). Graph tasks are done in the baseline and every graph candidate, contract tasks
  in the baseline and every contract candidate, and flow tasks likewise. The launcher
  rotates the order of the viewers from task to task to reduce learning effects.
- Evaluation builds (`npm run eval:build`) contain an **Evaluation** panel. The tester
  picks a task and starts it, which opens the starting point of the task; the panel then
  counts address changes, back navigations, pointer and key presses (not which keys) until
  the task is done or given up, records the views the task was done in (such as
  `graph:map` or `flows:route`, from the addresses), and asks for a 1-5 rating and a
  comment. Each viewer ends
  with the System Usability Scale questionnaire. The session stays in the browser until it
  is exported as JSON; nothing is ever sent anywhere, and release builds do not contain
  the panel.
- Testers unfamiliar with the domain are welcome, since the views should make sense
  without prior knowledge.
- An objective checklist complements the sessions, for example: labels show name, kind
  and technology without overlap at the default zoom; eight parallel interactions stay
  distinguishable; a collapsed edge shows its protocol and count summary; going back
  restores the previous view and focus.
- Screenshots appear in reports only as documentation, and only of synthetic data.

### Acceptance suite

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

Renderers are registered in `packages/viewer/src/graph/active.ts`,
`packages/viewer/src/flows/active.ts` or `packages/viewer/src/contracts/active.ts`; the first
one is the default. The graph and flow journeys run once for every renderer listed in
`e2e/renderers.ts`, which a unit test keeps equal to the registries, and each journey checks
that the named renderer drew the page. The journeys gate fails when a renderer has no passing
journeys. Narrow a run with `DOMAINMAP_GRAPH=<id>[,<id>] npx playwright test graph` or
`DOMAINMAP_FLOWS=<id> npx playwright test flow`.

The `@contract` journeys open operations, messages and a protobuf contract directly and
check that the renderer shows what a reader needs without further clicks: the fields of a
request, referenced parameters, error responses, a message payload, the channel of an
AsyncAPI operation. They look for visible text inside the element marked
`data-contract-renderer`, so they suit any renderer that draws HTML. Select a renderer
with `DOMAINMAP_CONTRACTS=<id> npx playwright test contract`.

## Fairness

- the same seeded datasets, the same journeys and the same task lists for everyone;
- the same machine and browser versions for measurements, recorded in each report;
- the same fixed time budget per candidate and iteration.

## Elimination rules

- Failing a hard gate eliminates a candidate.
- A candidate scoring more than 15% below the leader is proposed for elimination.
- Candidates within 15% of each other continue, for at most three iterations.
- The maintainer makes the final call; the ADR records it.

## Iteration flow

1. Merge `main` into every candidate branch and write the task list
   `docs/evaluation/tasks-<n>.md` with its answers.
2. `npm run eval:prepare` creates or updates the worktrees, installs their dependencies
   and builds the evaluation viewers (`--only <id>` for one candidate).
3. `npm run eval:all` runs the hard gates and measurements in `main` and every worktree
   and writes `eval-results/<id>.json`. `npm run eval` does the same for one checkout.
   `--skip-scale` leaves out the large dataset; `--offline` skips the registry lookups.
4. `npm run eval:serve` (optionally `-- --blind`) starts the viewers and the launcher for
   the hands-on sessions, about 30-60 minutes per iteration. Candidates that failed a hard
   gate in their last evaluation are left out (`--include-failed` serves them anyway).
   Exported sessions go to `eval-results/sessions/`.
5. `npm run eval:report` drafts `docs/evaluation/iteration-<n>.md` from the measurements
   and sessions; the scores and the decision are added by hand.
6. The maintainer decides which candidates continue.

What `npm run eval` measures besides the gates:

- **bundle size:** gzip size of all code, styles, fonts and WebAssembly in the build, of
  what loads before the first view, compared to the baseline, and of the scripts and style
  sheets loaded until the default views have drawn the demo's overview and then a flow;
- **scale:** on the generated dataset with 2,000 components and 20,000 interactions, every
  view on its own and one after the other (`--workers=1`): for each graph view the time
  until the overview (where it draws one) and a component's neighborhood are drawn, the
  frame rate while scrolling or zooming over the overview, and the JavaScript heap; for each flow
  view the time until a flow is drawn. Each view must draw the overview within 15 seconds
  and a component or a flow within 5;
- **integration cost:** lines in the adapter folders (each renderer folder under `graph`,
  `contracts` and `flows`, and the diagram code they share; the list and raw renderers are
  files of `main` and not counted), lines changed elsewhere
  compared to `main` (lockfile, documentation and unit tests excluded; changes to the
  end-to-end suite count), comments marked `workaround:` in the adapters, dependency
  overrides and patches;
- **maintenance facts** about added dependencies from the npm registry: latest version and
  its date, license, number of maintainers, deprecation.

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

Each approach starts as a **prototype**: a standalone page on the demo dataset under
`prototypes/`, built on a branch of its own. Prototypes share the information they show
(a details panel with name, kind, technology, purpose and evidence, and links to the
matching viewer pages), and must render without errors and without any outside request.
They skip the full gates, the journeys and the scale measurements, which keeps a round
cheap.

All prototypes of a round are presented together in a gallery, locally and as private web
pages, and the maintainer picks the approach to continue with, or asks for another round.
The chosen approach is then built into the viewer or the generator properly, and only
then has to pass the [hard gates](#hard-gates), the journeys and the measurements. Timed
sessions with the evaluation panel and the questionnaire remain available when two
approaches are hard to tell apart.

The views kept in iterations A to E are built in, inside the frame of F; their gates and measurements are in
[built-in views](built-in-views.md).
