---
status: proposed
date: 2026-10-12
---

# Offer LikeC4 as an exported page linked with the viewer

## Context and problem statement

Visual iteration A kept LikeC4's drawing of the dataset next to the viewer's own views, and
iteration B kept its dynamic views as a later flow option. LikeC4 cannot run inside the viewer
under its gates: it writes style elements at run time, may need `wasm-unsafe-eval`, and depends on
its own React. Its command line needs Node.js 22.22.3 or newer (the project supports 22.18) and the
network to install. How can readers get LikeC4's views of their dataset, linked with the viewer,
without changing the viewer's policy, bundle or React?

## Decision drivers

- The viewer's Content Security Policy, bundle and single React stay as they are.
- Nothing makes an outside request while viewing, on the LikeC4 page either.
- Dataset text is untrusted; it must not become markup, script or links in the page.
- The dataset format and the address format stay unchanged; no configuration in the common case.
- The build is reproducible: pinned versions and a deterministic export.

## Considered options

1. LikeC4 inside the viewer as a renderer (eliminated in iterations 0 and 1)
2. A `domain-map export likec4` command and a separate LikeC4 page built from its output
3. Only the export command
4. No LikeC4

## Decision outcome

Chosen option: 2, because it keeps the viewer untouched while LikeC4 keeps all its features.

- `domain-map export likec4 <dataset> --output <dir> [--viewer-url <url>]` validates the dataset
  and writes `<dataset id>.c4` and `views.json`. The conversion is a pure, deterministic function in
  @domain-map/core. Dataset text is written as plain, single-line, escaped text, and names derived
  from IDs never collide. It writes the landscape, all components, a view per domain and per
  component, a deployment view per environment, and a dynamic view per way through each flow,
  at most 16 per flow (added on 2026-10-16).
- Components link to `#/component/<id>`, domains to `#/?domain=<id>`, environments to
  `#/?view=deployment&env=<id>` and flows to `#/flow/<id>`. `--viewer-url` accepts only http(s)
  URLs and paths starting with `/`, `./` or `../`.
- `npm run likec4:build` builds one self-contained page with LikeC4 1.59.4 from `tools/likec4`,
  which has its own lockfile and is not an npm workspace. With an older Node.js it runs LikeC4 on
  Node.js 24 through `npx`. The page carries its own policy: inline scripts allowed by hash, inline
  styles, images and fonts only from `data:` and `blob:`, no connections, no forms, no base URL,
  no WebAssembly and never `unsafe-eval`.
- The viewer's server serves the page at `/likec4/` with that policy (`--likec4 <dir>`); every
  other path keeps the viewer's header unchanged. The viewer reads `likec4/views.json` from its own
  origin and shows "Open in LikeC4" only when the index names the open dataset.

### Consequences

- Good, because the viewer keeps its policy, React and bundle and gains only a link.
- Good, because the export is useful on its own for teams that keep a LikeC4 model.
- Bad, because the page has a weaker policy and shares the viewer's origin (saved views in
  localStorage); hash-pinned scripts and a policy without outside sources limit what a flaw could do.
- Bad, because building the page needs the network, a newer Node.js and a rebuild per dataset.
- Neutral: the page is not part of a release; whoever has a dataset builds its page.

### Confirmation

- Unit tests of the export cover determinism, escaping, distinct names, link targets and refused
  viewer URLs such as `javascript:`; `serve.test.ts` shows that only `/likec4/` gets the page policy.
- `npm run likec4:check` builds the demo page and runs its browser checks behind the same guard as
  every journey: no outside request, links in both directions, and no policy violation except
  the one probe for `eval` that LikeC4's validation library makes and survives.
- `npm run eval` still passes every gate with the baseline policy and one React. License reviews of
  LikeC4 upgrades are recorded in `docs/likec4.md`; a wider page policy needs a new ADR.
