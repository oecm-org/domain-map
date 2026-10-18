---
status: proposed
date: 2026-10-12
---

# Switchable component and flow views, drawn with xyflow and ELK

## Context and problem statement

Iteration 1 showed that readers need diagrams and that @xyflow/react with ELK drew them best of
the library candidates, but the candidates were too alike to judge the visual approach. Visual
iterations A and B compared clearly different approaches as prototypes. The maintainer kept three
ways to draw components (C4-style boxes with drill-down, a map with semantic zoom, a radial focus
graph) and two ways to draw a flow (a swimlane, a route played on the map), because each answers a
different question, and wants to switch between them on the same data.

The viewer switches graph renderers through the `graph` parameter, but only the list is
registered, and flows are drawn as nested lists without a renderer interface. How do the kept
views become part of the viewer while every hard gate still holds?

## Decision drivers

- The hard gates hold for every view, not only the default: no outside requests, the same Content
  Security Policy (no `unsafe-eval`, no inline styles, no WebAssembly), the license allowlist, one
  React and the journeys.
- Addresses are a public interface; existing links keep their meaning.
- The lists stay available everywhere, as the accessible views that draw every page.
- What loads before the first view stays near the baseline, and the views work on 2,000
  components and 20,000 interactions.
- Every view shows the same facts; only the drawing and the navigation differ.

## Considered options

How the kept views reach readers:

1. One view per build, chosen by evaluation, as with the candidate branches of iteration 1
2. Every kept view in one build, switchable at run time through the address
3. Separate pages next to the viewer, as the prototypes were

What draws them:

4. @xyflow/react with elkjs in a web worker, d3-zoom for the radial graph, own SVG for the swimlane
5. @likec4/diagram inside the viewer: eliminated in iteration 1. It writes style elements at run
   time, its Graphviz layout needs `wasm-unsafe-eval`, it brings its own React, and 4 of 26
   journeys failed. LikeC4 is offered as a separate page instead (ADR 0005).
6. Cytoscape.js: eliminated in iteration 1; less convincing to look at, a canvas that screen
   readers cannot read, and 14 fps and 90 MB on the large dataset against 38 fps and 63 MB.

Where the flow logic lives:

7. In each flow view
8. In @domain-map/core, shared by every flow view and by exports

## Decision outcome

Chosen options: 2, 4 and 8, because the maintainer wants to compare the views on the same data in
the product, xyflow with ELK passed every gate in iterations 0 and 1, and shared flow logic keeps
every flow view telling the same story.

- Component views are `graph=map` (the default since 2026-10-18; the C4 chart draws the
  deployment perspective), `graph=c4`, `graph=radial` and `graph=list`.
  Flow views are `flows=route` (the default since 2026-10-18), `flows=swimlane`, `flows=sequence`
  and `flows=list`.
  `flows` joins the parameters kept across views. Defaults are never written into addresses;
  unknown values fall back to the default.
- Readers switch views from a menu that opens with a right click on the drawing, or with the
  context menu key; the page shows no switch, and a view other than the default says so in one
  line. The views are kept for trying them on real data, not as a lasting choice on every page
  (changed on 2026-10-16 from a row of view names above each drawing).
- A view that cannot draw a page, such as the radial graph without a focus component or the map
  in the deployment perspective, leaves the page to the default view and says so; the address
  keeps the reader's choice.
- Version 2 of the graph renderer interface and version 1 of a flow renderer interface give
  renderers the filter context and their own address parameters, named `<view>.<name>`.
- Diagram code loads only when a diagram is shown. ELK runs in a web worker started from a file of
  the viewer. Styles come from bundled style sheets and React style properties only.
- elkjs is used unmodified under EPL-2.0, one of its two licenses, and its license text and source
  location ship with the build in `THIRD-PARTY-NOTICES.txt`.
- What a step means, a walk along one way through a flow with its subflows inline, and every
  distinct way through it live in @domain-map/core.
- A dark theme is later work; this decision does not block it. The sequence diagram of
  iteration B joined the flow views as `flows=sequence` on 2026-10-16, and LikeC4's dynamic flow
  views came the same day with the LikeC4 page
  ([ADR 0005](0005-likec4-as-an-exported-page.md)).

### Consequences

- Good, because readers switch between views of the same data and keep their place, since the
  chosen view is part of the address.
- Good, because the list keeps every page usable with a keyboard and a screen reader.
- Good, because the flow logic is tested once and is ready for further flow views and exports.
- Bad, because the build grows by about half a megabyte (gzip), mostly the ELK layout
  worker, which the default C4 chart loads to draw the overview.
- Bad, because the journeys run once per view, and five drawn views are maintained side by side.
- Bad, because elkjs's license obliges the project to ship its license text and source location.
- Neutral: old links and saved views without `graph=` or `flows=` open in the new defaults.

### Confirmation

- `npm run test:e2e` runs the graph journeys for every graph view and the flow journeys for every
  flow view; each looped journey checks that the named view drew the page, and a unit test keeps
  the journeys' list of views equal to the registry.
- The policy in the built `index.html` is unchanged and frozen by a unit test. After every build
  in the CI, `npm run check:bundle` checks that the policy allows no code from strings, that
  React is bundled once and that every bundled license is allowed, weak copyleft only with its
  text in the notices.
- What loads before the first view is at most the baseline plus 5 kB (gzip), which
  `npm run check:bundle` enforces. On the large dataset every view draws the overview within
  15 s and a component or flow within 5 s (the opt-in scale journeys). The results are in
  [built-in views](../evaluation/built-in-views.md).
