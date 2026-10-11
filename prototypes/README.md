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

## Commands

Run from the repository root.

```sh
npm run proto:build    # c4, map and radial into prototypes/dist/<name>.html
npm run proto:likec4   # exports the model and builds LikeC4 (npx fetches LikeC4 and Node 24)
npm run proto:smoke    # every built page, light and dark: renders, no errors, nothing loaded
```

From `prototypes/`:

```sh
node scripts/tour.ts c4 dblnode:Payments shot:c4-domain   # screenshots to dist/screens
npm run gallery                                           # the page that links the variants
```

`dist/fragments/` holds each page without its document skeleton, for hosts that add their own.
The gallery reads its links from `dist/links.json` (`{ "c4": "https://…", … }`), which is not
committed.
