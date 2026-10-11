# Prototypes

Quick, self-contained prototypes of visual approaches, built on the demo dataset so they can be
compared side by side. They are not part of the viewer or of any release. A prototype that wins
moves into the viewer through normal feature work, with the full quality gates.

Each prototype is one HTML file that runs without loading anything from elsewhere. Every one
shows the same facts in the same details panel (`shared/Details.tsx`); only the drawing and the
navigation differ.

## Layout

Each round has its own folder with a README that lists its prototypes and links the decision,
for example `components/` (iteration A) and `flows/` (iteration B). Every folder with an
`index.html` is a prototype page named after its folder, and every template in `gallery/`
becomes a gallery page, so a new round only adds files:

- its pages, in a new folder such as `data/<name>/index.html`;
- its gallery template, `gallery/<round>.html`, built as `gallery-<round>`;
- shared helpers as new files in `shared/`, rather than changes to the existing ones.

Rounds that run at the same time then touch different files. Avoid new dependencies where
the existing ones will do; two rounds that both add some meet again in `package-lock.json`.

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
npm run gallery -- --only gallery-data                    # only the page of one iteration
```

`dist/fragments/` holds each page without its document skeleton, for hosts that add their own.
The galleries read their links from `dist/links.json` (`{ "c4": "https://…", … }`), which is
not committed.
