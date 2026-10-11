# Iteration 1 report

Draft generated on 2026-10-11 by `npm run eval:report`. The scores and the decision are filled in by hand; see the [evaluation process](README.md).

## Setup

|         |                                                                                                                                                       |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Machine | Windows_NT 10.0.26200; 11th Gen Intel(R) Core(TM) i7-11370H @ 3.30GHz, 8 threads; 16 GB                                                               |
| Node.js | v22.19.0                                                                                                                                              |
| Browser | Chromium 156.0.8078.4 (Playwright 1.64.0)                                                                                                             |
| Commits | baseline 4a8aa67, graph-xyflow-elk 62cc210, graph-likec4 da1b372, graph-cytoscape ed6283e, contract-custom a635e9c, contract-swagger-asyncapi ab5c7cf |

## Hard gates

| Viewer                    | No outside requests | No unsafe-eval | Licenses | One React | Journeys |
| ------------------------- | ------------------- | -------------- | -------- | --------- | -------- |
| baseline                  | pass                | pass           | pass     | pass      | pass     |
| graph-xyflow-elk          | pass                | pass           | pass     | pass      | pass     |
| graph-likec4              | pass                | pass           | pass     | pass      | fail     |
| graph-cytoscape           | pass                | pass           | pass     | pass      | pass     |
| contract-custom           | pass                | pass           | pass     | pass      | pass     |
| contract-swagger-asyncapi | pass                | fail           | fail     | pass      | fail     |

- graph-likec4, journeys: 4 of 26 failed
- contract-swagger-asyncapi, noUnsafeEval: code tried to evaluate strings at run time in: @contract journeys › shows the payload of an AsyncAPI message; @contract journeys › shows the channel and messages of an AsyncAPI operation
- contract-swagger-asyncapi, licenses: no .vite/license.md; keep build.license enabled
- contract-swagger-asyncapi, journeys: 2 of 26 failed

- graph-likec4 changes the Content Security Policy: style-src 'self' 'nonce-likec4-theme'

## Measurements

Bundle sizes are gzip-compressed. Scale figures come from the generated dataset with 2,000 components and 20,000 interactions.

| Viewer                    | Bundle    | Over baseline | Before first view | Overview drawn | Component drawn | Frame rate | Heap  |
| ------------------------- | --------- | ------------- | ----------------- | -------------- | --------------- | ---------- | ----- |
| baseline                  | 197 kB    | -             | 142.3 kB          | 1676 ms        | 765 ms          | 49 fps     | 37 MB |
| graph-xyflow-elk          | 717.8 kB  | +520.8 kB     | 143.7 kB          | 2336 ms        | 1922 ms         | 38 fps     | 63 MB |
| graph-likec4              | 784.3 kB  | +587.3 kB     | 143.5 kB          | -              | -               | -          | -     |
| graph-cytoscape           | 793.3 kB  | +596.3 kB     | 143.9 kB          | 5265 ms        | 822 ms          | 14 fps     | 90 MB |
| contract-custom           | 206 kB    | +9.0 kB       | 151.4 kB          | 1668 ms        | 768 ms          | 48 fps     | 37 MB |
| contract-swagger-asyncapi | 1131.2 kB | +934.2 kB     | 143.8 kB          | -              | -               | -          | -     |

| Viewer                    | Adapter lines | Lines changed elsewhere | Workarounds | Added dependencies                          |
| ------------------------- | ------------- | ----------------------- | ----------- | ------------------------------------------- |
| baseline                  | 0             | 0                       | 0           | -                                           |
| graph-xyflow-elk          | 1305          | 5                       | 1           | @xyflow/react, elkjs                        |
| graph-likec4              | 128           | 13                      | 1           | @likec4/diagram                             |
| graph-cytoscape           | 1159          | 5                       | 3           | cytoscape, elkjs                            |
| contract-custom           | 2141          | 6                       | 0           | -                                           |
| contract-swagger-asyncapi | 124           | 45                      | 1           | @asyncapi/react-component, swagger-ui-react |

| Candidate                 | Dependency                | Latest  | Released   | License                     | Maintainers | Notes |
| ------------------------- | ------------------------- | ------- | ---------- | --------------------------- | ----------- | ----- |
| graph-xyflow-elk          | @xyflow/react             | 12.12.0 | 2026-09-24 | MIT                         | 2           |       |
| graph-xyflow-elk          | elkjs                     | 0.12.0  | 2026-07-17 | EPL-2.0 OR GPL-3.0-or-later | 5           |       |
| graph-likec4              | @likec4/diagram           | 1.59.4  | 2026-09-21 | MIT                         | 1           |       |
| graph-cytoscape           | cytoscape                 | 3.34.3  | 2026-09-07 | MIT                         | 6           |       |
| graph-cytoscape           | elkjs                     | 0.12.0  | 2026-07-17 | EPL-2.0 OR GPL-3.0-or-later | 5           |       |
| contract-swagger-asyncapi | @asyncapi/react-component | 3.2.1   | 2026-09-17 | Apache-2.0                  | 1           |       |
| contract-swagger-asyncapi | swagger-ui-react          | 5.33.1  | 2026-10-01 | Apache-2.0                  | 4           |       |

## Usability sessions

No sessions yet. Export them from the evaluation panel into `eval-results/sessions/`.

## Scores

From 1 to 5 per criterion, filled in after the sessions.

Not scored, because they failed a hard gate: graph-likec4, contract-swagger-asyncapi.

| Criterion                     | Weight | graph-xyflow-elk | graph-cytoscape | contract-custom |
| ----------------------------- | ------ | ---------------- | --------------- | --------------- |
| Requirement fit and usability | 35%    |                  |                 |                 |
| Scale                         | 20%    |                  |                 |                 |
| Integration cost              | 15%    |                  |                 |                 |
| Bundle size                   | 10%    |                  |                 |                 |
| Maintenance health            | 10%    |                  |                 |                 |
| Accessibility                 | 10%    |                  |                 |                 |
| Weighted total                |        |                  |                 |                 |

## Decision

To be completed by the maintainer: which candidates continue, which are eliminated, and why.
