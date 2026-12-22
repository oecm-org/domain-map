# Working on DomainMap

DomainMap turns one validated OECM model into an offline, read-only explorer for architecture,
flows, contracts and data structures. Start with the [README](README.md),
[development](docs/development.md) and [contributing](CONTRIBUTING.md).

## Rules that always apply

- **OECM is read, not owned.** DomainMap depends on no OECM package or tool. The schemas are a
  copy in `packages/schema/spec/oecm-1.0`, the types are written by hand, and the reader in
  `packages/core/src/oecm` builds the view model the views use
  ([ADR 0022](docs/adr/0022-oecm-as-the-input-format.md)). The former dataset format is not
  read.

- **English in the repository.** Code, comments, documentation, commit messages and test
  names are in English. Reply to the maintainer in the language they write in.
- **Synthetic data only.** Example names from RFC 2606 (`example.com`), AWS documentation
  example IDs (`123456789012`), made-up people and companies. Never add references to real
  organizations, their systems or private documents, and never commit `.npmrc` files or
  private briefs. When something looks sensitive, say so instead of committing it.
- **Conventional Commits** with the scopes in `commitlint.config.mjs`; releases follow SemVer
  through release-please. `npm run hooks:install` sets up the hooks that check messages,
  formatting and the hygiene rules.
- **Branches.** Every change reaches `main` through a branch and a pull request, one feature
  per pull request, each based on `main`.

## Commands

```sh
npm ci                  # first, when node_modules is missing
npm run typecheck       # TypeScript in every package
npm test                # unit tests
npm run test:e2e        # browser journeys; needs Chromium from `npx playwright install`
npm run check:bundle    # after a build: first-load budget, licenses, one React
npm run format          # Prettier
```

The LikeC4 page ([docs/likec4.md](docs/likec4.md)) has its own install in `tools/likec4`:
`npm run likec4:install` once, then `npm run likec4:check` builds the demo's page and runs its
browser checks.

## Visual iterations

Views are chosen by trying them on real data; the process and the decisions so far are in
[visual iterations](docs/evaluation/README.md#visual-iterations) and the reports
[A](docs/evaluation/iteration-a.md) to [F](docs/evaluation/iteration-f.md). A new view:

1. On a branch of its own, build it as another renderer of its area
   (`packages/viewer/src/<area>/<name>/`), registered after the default in the area's
   `active.ts` and listed in `e2e/renderers.ts`. It takes its facts from `@domain-map/core` and
   the shared details panels, so it shows the same facts as the other views and only the
   drawing and the navigation differ. It loads only when shown.
2. Run the checks, the journeys of its area with it (for a flow view,
   `DOMAINMAP_FLOWS=<id> npx playwright test flow`) and `npm run check:bundle`, and look at
   screenshots of it on the demos before asking for a review.
3. The maintainer tries it through the right-click view menu, on the demos and on real data,
   and keeps it or drops it. Record the decision in `docs/evaluation/iteration-<letter>.md`;
   a view that does not prove itself is removed with its journeys.

The prototypes of rounds A to F are archived as the tag `archive/prototypes`.

## Cloud sessions

- The image has Node.js 22 on the path, which is enough (22.18 or newer). The LikeC4 build
  fetches Node.js 24 through npx.
- Chromium for Playwright comes from `cdn.playwright.dev` and
  `playwright.download.prss.microsoft.com`; the environment must allow both. See
  [cloud development environments](docs/development.md#cloud-development-environments).
- Without `DOMAINMAP_DENYLIST`, the denylist check skips itself; the other hooks and the CI
  still run.
