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
  does.

## Prototypes

Visual approaches are tried out as prototypes before they are built into the viewer; see
[visual iterations](evaluation/README.md#visual-iterations). Prototypes live on the
`explore/visuals` branch under `prototypes/` and use the commit scope `proto`.
