# Prototypes

Quick, self-contained prototypes of visual approaches, built on the demo dataset so they can be
compared side by side. They are not part of the viewer or of any release. A prototype that wins
moves into the viewer through normal feature work, with the full quality gates.

Each prototype is one HTML file that runs without loading anything from elsewhere. Every one
shows the same facts in the same details panel (`shared/Details.tsx`); only the drawing and the
navigation differ.

## Iteration A: component chart

| Name     | Folder              | Idea                                                               |
| -------- | ------------------- | ------------------------------------------------------------------ |
| `c4`     | `components/c4`     | C4-style boxes and boundaries; landscape, domain and context views |
| `map`    | `components/map`    | One stable map with semantic zoom: domains, components, details    |
| `radial` | `components/radial` | A focus in the middle, callers left, callees right, animated walk  |
| `likec4` | `components/likec4` | The dataset exported to LikeC4, drawn by LikeC4's own viewer       |

## Iteration B: flow chart

The flow prototypes share the flow logic in `shared/flowlogic.ts`: what each step means, a walk
along one way through a flow, and every distinct way through it.

| Name           | Folder              | Idea                                                          |
| -------------- | ------------------- | ------------------------------------------------------------- |
| `sequence`     | `flows/sequence`    | A sequence diagram with alt, par, loop, break and ref boxes   |
| `swimlane`     | `flows/swimlane`    | A flowchart with a lane per component or per domain           |
| `route`        | `flows/route`       | The flow played on the zoom map, with a choice at each branch |
| `likec4-flows` | `components/likec4` | Every way through every flow as a LikeC4 dynamic view         |

## Commands

Run from the repository root.

```sh
npm run proto:build    # every own prototype into prototypes/dist/<name>.html
npm run proto:likec4   # likec4.html and likec4-flows.html (npx fetches LikeC4 and Node 24)
npm run proto:smoke    # every built page, light and dark: renders, no errors, nothing loaded
```

From `prototypes/`:

```sh
node scripts/tour.ts c4 dblnode:Payments shot:c4-domain   # screenshots to dist/screens
npm run gallery                                           # one page per iteration
```

`dist/fragments/` holds each page without its document skeleton, for hosts that add their own.
The galleries read their links from `dist/links.json` (`{ "c4": "https://…", … }`), which is
not committed.
