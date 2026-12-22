# Contributing to DomainMap

Thank you for your interest in improving DomainMap. This document describes the
conventions the project relies on.

## Language

Everything in the repository is written in English: code, comments, documentation,
commit messages, issues, pull requests and example data. A pre-commit hook and CI flag
text that is not in English.

## Setup

```sh
npm install
```

`npm install` also installs the git hooks through lefthook. If your environment blocks
install scripts, run `npx lefthook install` once after cloning.

## Commit messages

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(<optional scope>): <lower-case subject>

<optional body>

<optional footers>
```

- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`,
  `style`, `revert`.
- Scopes: `schema`, `core`, `cli`, `viewer`, `graph`, `contracts`, `demo`, `eval`, `docs`,
  `deps`, `ci`, `release`, `repo`.
- Mark breaking changes with `!` after the type or scope, or with a `BREAKING CHANGE:`
  footer.
- Headers are ASCII-only and at most 100 characters long.
- Do not reference keys from external issue trackers; link GitHub issues instead.

Examples:

```text
feat(schema): add retry policy to flow steps
fix(core): report dangling interaction references with line numbers
docs: describe offline usage
```

The `commit-msg` hook checks every message, and CI checks them again. Pull requests are
squash-merged, so the pull request title must follow the same format.

## Versioning and releases

The project follows [Semantic Versioning 2.0.0](https://semver.org/). Releases are
prepared from `main` by release-please, which derives the next version and the changelog
from commit messages. While the version is below 1.0, breaking changes increase the
minor version.

DomainMap reads models of OECM, whose version (`oecm`) is that of the OECM specification. Which
versions DomainMap reads is recorded in [ADR 0022](docs/adr/0022-oecm-as-the-input-format.md)
and in the [model reference](docs/model-reference.md).

## Branches

- `main` holds the shared code and is always releasable.
- Every change reaches `main` through a branch and a pull request. How views are chosen in
  rounds is described in [docs/evaluation/README.md](docs/evaluation/README.md).

## Data and privacy

- Use synthetic data only. Do not add names, hostnames, identifiers, logs or screenshots
  from real systems, and do not paste them into issues.
- Use reserved example names: `example.com`, `example.net`, `example.org`, and the
  `.test`, `.example` and `.invalid` top-level domains. For cloud account IDs, use the
  values that the provider documents as examples (for AWS: `123456789012`).
- Never commit credentials or registry configuration such as `.npmrc`.
- Optional guard: point the environment variable `DOMAINMAP_DENYLIST` at a private file
  outside the repository that lists terms which must never be committed (one per line,
  `#` starts a comment). The hooks then reject staged files and commit messages that
  contain any of them.
