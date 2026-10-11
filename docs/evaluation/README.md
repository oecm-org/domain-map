# Candidate evaluation

Where several libraries could satisfy a requirement, DomainMap does not pick one upfront.
Each credible candidate is built as a thin adapter on its own branch, all candidates are
measured against the same requirements, and the weakest are eliminated after each
iteration until one remains. The final choice and the reasons for every elimination are
recorded in an [architecture decision record](../adr/).

The evaluation tooling referenced below (`npm run eval`, `npm run eval:serve`) arrives
together with the viewer shell.

## Branch model

- **`main`** holds everything the candidates share: the dataset schema, the core
  (parsing, validation, normalized model), the CLI, the view model (aggregation,
  traversal, derived edges), the viewer shell, the renderer interfaces
  (`GraphRenderer`, `ContractRenderer`), fallback renderers (a list instead of a graph,
  the raw document focused on the target instead of a rendered contract), the demo data,
  the dataset generator, the acceptance suite and the evaluation tooling. Only `main` is
  released.
- **`candidate/<area>-<name>`** branches contain one thin adapter package (for example
  `packages/graph-likec4`) with its own dependencies and the wiring that selects it.
  `main` is merged into every candidate at the start of each iteration.
- The renderer interfaces are versioned and frozen during an iteration. Changes land at
  iteration boundaries and are merged into all candidates at the same time.
- The winner is squash-merged into `main` together with its ADR. Eliminated candidates
  are tagged `archive/<branch>` and their branches are deleted.
- Candidates can be checked out side by side with `git worktree` (keep paths short on
  Windows and enable `core.longpaths`), each serving on its own port (4101-4105).

## Areas and candidates

| Area     | Branch                                | Candidate                                                           | Main risks to examine                                                                                                                                                                                                                                                         |
| -------- | ------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Graph    | `candidate/graph-xyflow-elk`          | @xyflow/react with elkjs (layout in a web worker)                   | Scale with a DOM-based renderer, layout time                                                                                                                                                                                                                                  |
| Graph    | `candidate/graph-likec4`              | @likec4/diagram                                                     | Ships its own React copy; must accept a model built at runtime; remote font by default; Graphviz WebAssembly needs `wasm-unsafe-eval`; identifiers derived from nesting                                                                                                       |
| Graph    | `candidate/graph-cytoscape`           | Cytoscape.js with cytoscape-elk or fcose                            | Canvas rendering: rich cards need overlays; accessibility; testability                                                                                                                                                                                                        |
| Contract | `candidate/contract-custom`           | Own focused operation, message and schema panel with `$ref` closure | Effort to cover OpenAPI 3.0-3.2 and AsyncAPI 2.6/3.0                                                                                                                                                                                                                          |
| Contract | `candidate/contract-swagger-asyncapi` | swagger-ui-react with @asyncapi/react-component                     | Deep linking broken in the React flavor; writes to `location.hash`; install-time analytics dependency; outdated AsyncAPI renderer dependencies; large bundle. "Try it out" and the online validator must be disabled, specs reduced to the target, remote references blocked. |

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

A candidate that fails any gate is eliminated immediately:

- zero outbound network requests while viewing;
- no `unsafe-eval` in the Content Security Policy (`wasm-unsafe-eval` only with an ADR);
- every dependency license on the project allowlist;
- a single React instance (checked with `npm ls react` and bundle analysis);
- the acceptance journeys of the current iteration pass.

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

- `npm run eval:serve` starts every candidate on its own loopback port. A launcher page
  at `http://127.0.0.1:4100` links to them, optionally anonymized as A, B, C until the
  scores are in.
- Every candidate runs the complete viewer shell, so navigation can be tested end to end:
  search, focus, pair view, flow steps, contracts, back and forward, deep links and
  keyboard use.
- Each iteration has a fixed task list in `docs/evaluation/tasks-<n>.md`, for example:
  - find out which components call the ledger;
  - open the operation behind step 3 of the transfer flow, then go back;
  - collapse and expand the interactions between the wallet service and the ledger;
  - find the index that reconciliation relies on;
  - list the interactions that cross the boundary between the cloud and the on-premise
    part of the demo, with their protocols.
- For every task we record success, time, wrong turns, a 1-5 rating and comments. Each
  iteration ends with a System Usability Scale questionnaire.
- The order of candidates rotates from task to task to reduce learning effects.
- Evaluation builds contain an opt-in session recorder that keeps route changes, clicks
  and task timings in memory and exports them as JSON. It never sends anything anywhere
  and is excluded from release builds.
- Testers unfamiliar with the domain are welcome, since the views should make sense
  without prior knowledge.
- An objective checklist complements the sessions, for example: labels show name, kind
  and technology without overlap at the default zoom; eight parallel interactions stay
  distinguishable; a collapsed edge shows its protocol and count summary; going back
  restores the previous view and focus.
- Screenshots appear in reports only as documentation, and only of synthetic data.

### Acceptance suite

The Playwright journeys in `e2e/` are tagged `@shared` (lists, panels, search, filters,
flows, contracts, data, saved views, offline behavior), `@graph` and `@contract`. Fallback
renderers must pass the `@shared` journeys; candidates must also pass the journeys of their
area. Every graph view publishes a test API (`window.__domainMapTest`) that reports the
screen position, label and state of drawn components and edges and can bring one into
view. The tests read positions from it but still click and type with real input events,
so canvas-based candidates receive the same interactions as DOM-based ones. DOM renderers
get the API from `data-*` attributes; canvas renderers implement `createTestApi`.

A candidate registers its renderer in `packages/viewer/src/graph/active.ts` or
`packages/viewer/src/contracts/active.ts` and becomes the default there; the list and
plain-text renderers stay selectable with `graph=list` and `contracts=raw`. Run the graph
journeys against a specific renderer with `DOMAINMAP_GRAPH=<id> npx playwright test graph`.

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

1. Run the automated gates and measurements.
2. Prepare the launcher and the task list.
3. Run the hands-on usability sessions (about 30-60 minutes per iteration).
4. Summarize the results in `docs/evaluation/iteration-<n>.md`.
5. Decide which candidates continue.

## Schedule

- **Iteration 0, gate checks** (at most one day per risky candidate): LikeC4 must render
  a model supplied at runtime with a single React instance, offline, under the CSP; the
  Swagger UI and AsyncAPI combination must render reduced specs offline under the CSP.
- **Iteration 1** (after the viewer shell): labels, logical grouping, focus with upstream
  and downstream, parallel interactions and aggregation; opening the exact operation or
  message from an interaction or component, with its schemas and a way back.
- **Iteration 2** (after flows and contracts are in the demo): deployment nesting across
  the cloud and on-premise parts, highlighting flow steps, the large dataset; entering a
  contract from a flow step, AsyncAPI coverage, a focused single-operation view.
- The winners are merged into `main` before the first complete delivery.
