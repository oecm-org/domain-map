# LikeC4

[LikeC4](https://likec4.dev) draws architecture models with its own views. DomainMap does not
run LikeC4 inside the viewer; instead it exports a dataset as a LikeC4 model and builds an
offline LikeC4 page from it, linked with the viewer in both directions
([ADR 0005](adr/0005-likec4-as-an-exported-page.md)).

## Exporting a dataset

```sh
npx domain-map export likec4 examples/demo/wallet.dataset.yaml --output out/likec4 \
  --viewer-url "../#/?dataset=demo"
```

The command validates the dataset first and refuses an invalid one. It writes two files:

- `<dataset id>.c4`, the model: domains nested as in the dataset, components inside their domain
  with their kind, technology and purpose, one relationship per pair of components and way of
  talking (call, message or data) that names the interactions behind it and counts them by
  protocol, and per environment the resources that components are deployed to.
- `views.json`, an index of the views in the model, which the viewer reads to link to them.

The model has these views:

| View                    | Shows                                                    |
| ----------------------- | -------------------------------------------------------- |
| `index`                 | The landscape: the top-level domains and how they relate |
| `all_components`        | Every component, inside its domain                       |
| `domain_<domain>`       | One domain's contents and what it talks to               |
| `component_<component>` | One component and its direct neighbors                   |
| `deployment_<env>`      | Where each component runs in one environment             |

View and element names come from IDs: hyphens become underscores (`wallet-service` becomes
`wallet_service`), an ID that is a word of the LikeC4 language gets `_` behind (`model` becomes
`model_`), and no two IDs share a name. The export is deterministic, so the same dataset
always gives the same files. Dataset text is written as plain, single-line, escaped text; it
never becomes LikeC4 markup or a link.

With `--viewer-url`, components, domains and environments link back to the viewer: components to
`#/component/<id>`, domains to `#/?domain=<id>` and environments to
`#/?view=deployment&env=<id>`. The URL is an `http:` or `https:` URL, or a relative path that
starts with `/`, `./` or `../`, the only relative links LikeC4 reads; parameters after `#/?` are
kept in every link. Without it, the model has no links. The command refuses an output directory
that already holds another LikeC4 model (`.c4`, `.likec4` or `.like-c4`, also in a subfolder),
because LikeC4 would read both as one workspace.
Flows are not exported yet; LikeC4's dynamic views are later work. Deployments without an
environment are left out, and the command says so.

## Building and serving the page

LikeC4 is installed in `tools/likec4`, with its own lockfile and outside the npm workspaces, so
that it never reaches the viewer's bundle or its single React. It needs Node.js 22.22.3 or
newer; with an older Node.js the build runs it on Node.js 24.21.0 fetched by `npx`, a version
pinned in `tools/likec4/build.ts`.

```sh
npm run likec4:install   # once, and after LikeC4 is upgraded; needs the network
npm run viewer:build     # the viewer, if it is not built yet
npm run likec4:build     # the demo's page into generated/likec4
npm run likec4:serve     # the viewer at http://127.0.0.1:4173/ and the page at /likec4/
```

`npm run likec4:build -- <dataset> --output <directory> [--viewer-url <url>]` builds the page of
another dataset. The default viewer URL is `../`, the viewer on the same server; for the demo it
is `../#/?dataset=demo`, which also opens the demo. `node packages/viewer/serve.ts --likec4
<directory>` serves any built page.

The build writes into the output directory:

- `index.html`, LikeC4's site as one self-contained file;
- `views.json`, the view index;
- `source/<dataset id>.c4`, the exported model;
- `LICENSE.txt`, LikeC4's license.

The viewer looks for `likec4/views.json` next to itself. When the index belongs to the open
dataset, component pages and the overview show **Open in LikeC4**, which opens the matching view
in a new tab. In the page, a component's details offer **Open in DomainMap**.
For a dataset other than the demo, that link opens the viewer's start screen until the dataset
is opened in the new tab; the address stays, so the linked view then appears.

## Policy of the page

The page is LikeC4's own build, which needs more than the viewer allows: inline scripts and
styles. It gets its own Content Security Policy:

- In the page, scripts run only by their hash, so no other inline script can run.
- Inline styles are allowed, images and fonts only from `data:` and `blob:`.
- There are no connections at all (`connect-src 'none'`), so no outside request is possible,
  including from LikeC4's optional features that would use the network.
- No forms, no base URL, no plugins, no referrer, and never `unsafe-eval`.

The server sends a header policy for `/likec4/` that allows inline scripts in general, and the
page's own policy narrows that to the hashes; a browser enforces both. Every other path keeps
the viewer's policy byte for byte, which `packages/viewer/test/serve.test.ts` checks.

LikeC4's validation library tries once whether `eval` works and carries on without it. Both
policies refuse that probe, so each load of the page reports it twice. It is the one violation
that the page's browser checks allow, at most twice per load of `/likec4/`, and never in the
viewer.

`npm run likec4:check` first compares the keywords of the installed LikeC4 grammar with the names
the export writes and fails when an ID could become a keyword. Then it builds the viewer and the
demo's page and runs `e2e/likec4.spec.ts` behind the same guard as every journey: no outside
request, no other policy violation, no uncaught error, links in both directions. The CI runs it
when the schema, the core, the command line, the viewer, the page tooling, the demo or the
installed packages change.

## Licenses

LikeC4 1.59.4 is MIT-licensed. Its package bundles its site, and its lockfile installs 112
packages. All of them are under permissive licenses, apart from `lightningcss` (MPL-2.0), a CSS
tool that runs while the page is built and is not part of the page. The page is not part of a
DomainMap release; it is built by whoever has a dataset, and its license travels with it as
`LICENSE.txt`.

## Security advisories

`npm audit` in `tools/likec4` reports one advisory for 1.59.4: `braces`, through `micromatch` and
`vite-plugin-singlefile`, can exhaust the stack on deeply nested glob patterns
([GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)). No fixed version
exists; npm's only remedy is going back to LikeC4 1.47. It is accepted: the package runs only
while the page is built, its patterns come from LikeC4's own build settings and never from a
dataset, and it is not part of the page.

## Upgrading LikeC4

1. Change the version in `tools/likec4/package.json` and update its lockfile with
   `npm install --prefix tools/likec4 --ignore-scripts`.
2. Run `npm run likec4:check`. If LikeC4's language changed, adjust the export in
   `packages/core/src/export/likec4.ts` and its keyword list, and check `likec4 validate`.
3. Review the licenses of the new lockfile against the allowlist in
   `tools/evaluation/licenses.ts`, and its advisories with `npm audit`, and record the results
   in this document.
4. A page that needs a wider policy, such as WebAssembly, needs a new ADR.
