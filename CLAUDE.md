# Working on DomainMap

DomainMap turns one validated dataset into an offline, read-only explorer for architecture,
flows, contracts and data structures. Start with the [README](README.md),
[development](docs/development.md) and [contributing](CONTRIBUTING.md).

## Rules that always apply

- **English in the repository.** Code, comments, documentation, commit messages and test
  names are in English. Reply to the maintainer in the language they write in.
- **Synthetic data only.** Example names from RFC 2606 (`example.com`), AWS documentation
  example IDs (`123456789012`), made-up people and companies. Never add references to real
  organizations, their systems or private documents, and never commit `.npmrc` files or
  private briefs. When something looks sensitive, say so instead of committing it.
- **Conventional Commits** with the scopes in `commitlint.config.mjs`; releases follow SemVer
  through release-please. `npm run hooks:install` sets up the hooks that check messages,
  formatting and the hygiene rules.
- **Branches.** Every change reaches `main` through a branch and a pull request. Visual
  prototypes live under `prototypes/`, a private workspace that is never released, and use the
  scope `proto`. Each round of prototypes works on its own branch.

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

For the prototypes: `npm run proto:build`, `npm run proto:likec4` and `npm run proto:smoke`;
see `prototypes/README.md`.

## Visual iterations

Views are chosen in rounds of prototypes; the process and the decisions so far are in
[visual iterations](docs/evaluation/README.md#visual-iterations) and the reports
[A](docs/evaluation/iteration-a.md) to [F](docs/evaluation/iteration-f.md). A round:

1. On a branch of its own, build each approach as a prototype page under `prototypes/` on the
   demo dataset. Reuse `prototypes/shared` (data, details panel, flow logic) so every
   approach shows the same facts and only the drawing and the navigation differ.
2. Build, run the smoke checks (no console errors, no outside requests, light and dark) and
   look at the screenshots in `prototypes/dist/screens`; `prototypes/scripts/tour.ts` takes
   more of them.
3. Publish each page from `prototypes/dist/fragments/<name>.html` as a private page for the
   maintainer. Put the links into `prototypes/dist/links.json`, which is never committed,
   add the round's gallery template under `prototypes/gallery/`, run `npm run gallery` and
   publish the gallery.
4. The maintainer tries them and picks. Record the decision in
   `docs/evaluation/iteration-<letter>.md`.

## Cloud sessions

- The image has Node.js 22 on the path, which is enough (22.18 or newer). The LikeC4 build
  fetches Node.js 24 through npx.
- Chromium for Playwright comes from `cdn.playwright.dev` and
  `playwright.download.prss.microsoft.com`; the environment must allow both. See
  [cloud development environments](docs/development.md#cloud-development-environments).
- Without `DOMAINMAP_DENYLIST`, the denylist check skips itself; the other hooks and the CI
  still run.
