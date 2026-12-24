# Development

## Setup

DomainMap needs Node.js 22.18 or newer (the version in `.nvmrc`, 24 LTS, is recommended)
and npm. The TypeScript sources run directly on Node.js.

```sh
npm ci                                # dependencies, exactly as locked
npm run hooks:install                 # commit hooks (Conventional Commits, hygiene checks)
npx playwright install chromium       # once, for the browser tests
```

Everyday commands are listed in the [README](../README.md#development).

## Cloud development environments

The repository works the same way in a container or a hosted session, for example a
browser-based coding session that clones the repository:

- Use the Node.js version from `.nvmrc`.
- Run `npm ci`, and `npx playwright install --with-deps chromium` before the browser tests;
  `--with-deps` also installs the system libraries Chromium needs on Linux.
- The denylist check reads a word list from the file named by `DOMAINMAP_DENYLIST`, which
  stays outside the repository. Without that variable it skips itself with a notice; the
  other hygiene checks and the CI still run.
- Nothing in the project needs network access at run time; only installing dependencies
  does. The optional LikeC4 page (`npm run likec4:install`, see [LikeC4](likec4.md)) also
  installs from the registry, and with a Node.js older than 22.22.3 its build fetches
  Node.js 24 through `npx`.

For a hosted coding session, for example Claude Code on the web, set up its environment
once:

- **Network access:** the usual package registries, plus `cdn.playwright.dev` and
  `playwright.download.prss.microsoft.com`, where Playwright downloads Chromium.
- **Setup script:** install Chromium with its system libraries, at the Playwright version
  in `package-lock.json`, so the environment's cache keeps it for later sessions:

  ```sh
  #!/bin/bash
  npx -y playwright@1.64.0 install --with-deps chromium
  ```

- **Each session:** run `npm ci` first when `node_modules` is missing.

## Trying a new view

A new way to draw something is built as another renderer of its area and switched to from the
right-click view menu; see [visual iterations](evaluation/README.md#visual-iterations). The
standalone prototypes of rounds A to F are archived as the tag `archive/prototypes`; rounds A
to C were built on the `explore/visuals` branch, archived as the tag `archive/explore/visuals`.

## Texts of the viewer

The drawing carries the meaning; the viewer's own texts name things and step back.

- A button, a heading or a field has a label of one or two words. A link that says only **Open →**
  has an `aria-label` that names what it opens, starting with the words on it.
- No sentences that stand on a page all the time. What needs explaining goes behind a `Hint`
  (`packages/viewer/src/components/Hint.tsx`), which opens with the pointer, the keyboard and a
  tap; a page's own explanation goes into its `PageTitle`.
- A `title` attribute is not an explanation: a phone and a keyboard do not show it. Keep it for
  what the page says elsewhere too.
- State in as few words as it takes: "None", "No matches", "Filtered: 5 of 18 components".
- Errors, and anything the reader has to decide about, stay whole sentences.
- Texts of the dataset are never shortened or reworded.

## The demos

The four demos of the start page are copies from
[oecm-examples](https://github.com/oecm-org/oecm-examples)
([ADR 0024](adr/0024-demos-from-oecm-examples.md)). Change them there, then take the change over:

```sh
npm run examples:update               # the latest commit
npm run examples:update -- <commit>   # or a given one
```

## Publishing the demo site

Each release publishes a built copy of the viewer with the demo datasets to the public
repository `oecm-org/domain-map-demo`, which GitHub Pages serves at
https://oecm-org.github.io/domain-map-demo/. The source stays in this repository.

- Release Please calls [publish-demo.yml](../.github/workflows/publish-demo.yml) when it has
  made a release; the workflow can also be run by hand from the Actions tab.
- [tools/release/site.ts](../tools/release/site.ts) assembles the site: the viewer build without
  its `.vite` folder, `LICENSE`, `NOTICE`, the third-party notices and a README. It refuses to
  write anything when a file holds a user folder path, a private key, a token, an access key, a
  source map or, with `DOMAINMAP_DENYLIST`, a denylisted term.
- A custom domain is set in the Pages settings of the public repository, which write it to the
  `CNAME` file there; publishing keeps that file, so the domain stays.
- The workflow pushes with a deploy key: its public half is a deploy key with write access on
  the public repository, its private half the Actions secret `DEMO_DEPLOY_KEY` here. To replace
  it, create a new key pair, add the public half on the public repository and update the
  secret.
- Try a site locally before it is published:

  ```sh
  npm run viewer:build
  node tools/release/site.ts packages/viewer/dist ../site 0.0.0
  ```

  Serve `../site` from a folder named `domain-map-demo`, as Pages does, and open the demos.
