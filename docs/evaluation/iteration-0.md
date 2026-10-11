# Iteration 0: gate checks

Before any hands-on testing, every candidate was checked against the
[hard gates](README.md#hard-gates). The candidates without known risks were built in full;
the risky ones were tried with a spike that exercises exactly the risk. All runs
used the demo dataset, Chromium 156 and Node.js 22 on Windows; the spikes are committed on
their branches, so every finding can be reproduced.

| Candidate                   | Branch                                | Result                                                          |
| --------------------------- | ------------------------------------- | --------------------------------------------------------------- |
| xyflow with ELK             | `candidate/graph-xyflow-elk`          | Passes every gate; ready for iteration 1                        |
| LikeC4                      | `candidate/graph-likec4`              | Fails the Content Security Policy; proposed for elimination     |
| Cytoscape.js                | `candidate/graph-cytoscape`           | Passes every gate, with two workarounds; ready for iteration 1  |
| Structured text (own)       | `candidate/contract-custom`           | Passes every gate; ready for iteration 1                        |
| Swagger UI with AsyncAPI UI | `candidate/contract-swagger-asyncapi` | The AsyncAPI part needs `unsafe-eval`; proposed for elimination |

## LikeC4

The spike converts the demo graph at run time into a laid-out LikeC4 view and draws it
with `@likec4/diagram` 1.59.4.

- **One React:** the package depends on exactly `react` 19.2.8, so npm installs a second
  React next to the viewer's. An npm override removes it.
- **Offline:** the optional `styles-font.css` loads its font from a CDN; without it, no
  request leaves the viewer.
- **Content Security Policy:** LikeC4 writes its theme colors into `style` elements at run
  time. The policy blocks them, and the diagram does not draw. It draws once `style-src`
  allows a nonce; in a static build that nonce is fixed, which amounts to allowing inline
  styles.
- **Layout:** LikeC4 lays views out with Graphviz, as a program on a server or as
  WebAssembly, which needs `wasm-unsafe-eval`. A dataset opened in the browser therefore
  needs a layout of its own (for example ELK), converted into LikeC4's internal view
  format, including edges as Bezier curves.
- **Cost and recognizability:** 539 kB of JavaScript and 67 kB of styles (gzip), loaded
  on demand. The LikeC4 logo panel and the React Flow attribution identify the library
  in blind sessions.

**Proposal:** eliminate. Continuing needs an architecture decision to allow inline styles,
plus a layout and a conversion that the xyflow candidate already provides directly.

## Cytoscape.js

Built in full with `cytoscape` 3.34.3. It uses the same ELK layout and routes as the
xyflow candidate, so that the two differ only in drawing (canvas against HTML and SVG) and
interaction.

- **Content Security Policy:** on first use, Cytoscape adds a `style` element with one
  rule for its container, which the policy blocks. Cytoscape skips it when an element
  with its stylesheet ID already exists, so the adapter adds an empty one; the viewer's
  own styles position the container.
- **Clicks after the page moves:** Cytoscape keeps the position of its canvas until the
  page scrolls or resizes. When content above the diagram grows, clicks land beside their
  target. The adapter refreshes the position when the pointer enters or presses.
- **Accessibility:** the canvas cannot be read by screen readers; the diagram can be
  panned and zoomed with the keyboard, and the list view remains the accessible
  alternative.

## Swagger UI with the AsyncAPI React component

The spike shows OpenAPI documents in `swagger-ui-react` 5.33.0, reduced to the target
operation, and AsyncAPI documents in `@asyncapi/react-component` 3.2.1.

- **Swagger UI passes on its own:** it draws the operation with its parameters, request
  body and responses under the Content Security Policy, sends no requests (with "Try it
  out" off), leaves the address alone (with deep linking off) and costs 344 kB of
  JavaScript and 27 kB of styles (gzip).
- **The AsyncAPI component fails "no `unsafe-eval`":** its parser compiles the AsyncAPI
  JSON Schemas into generated code when it loads, which the policy blocks; nothing is
  drawn. It would also add 564 kB (gzip).
- **License list:** Vite's dependency report stops on the `@swagger-api/apidom` packages,
  which ship a `LICENSES` directory, so the automated license gate cannot run without a
  patch.

**Proposal:** eliminate the candidate as defined. If a library-based OpenAPI view is
still wanted for comparison, a reduced candidate could show OpenAPI in Swagger UI and
everything else with the structured views of the own candidate.

## Decisions needed

1. LikeC4: eliminate, or allow inline styles with an architecture decision and continue?
2. Swagger UI with AsyncAPI: eliminate, or continue as Swagger UI for OpenAPI only?
