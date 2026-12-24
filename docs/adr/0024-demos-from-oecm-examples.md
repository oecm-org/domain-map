---
status: accepted
date: 2026-12-23
---

# Demos copied from oecm-examples

## Context and problem statement

The demos of the start page are models of OECM. They describe made-up systems, not DomainMap, and
other tools that read OECM can show them too. In this repository each showed what DomainMap draws,
and left out what only other tools use, such as the columns of every table or a GraphQL schema.

Where do the demos live, and how does DomainMap get them?

## Decision drivers

- One set of examples that every tool for OECM can show, so that their pictures can be compared.
- DomainMap depends on no OECM package or tool ([ADR 0022](0022-oecm-as-the-input-format.md)), and a
  build or a test makes no network requests.
- A change to a demo reaches the tests here only when someone takes it over.

## Considered options

1. Keep the demos here, and copy them to other projects from here.
2. A git submodule or an npm package of the examples.
3. Copies of the files, at a recorded commit, as with the schemas.

## Decision outcome

Chosen option: 3.

- **Where.** [oecm-examples](https://github.com/oecm-org/oecm-examples) holds the library, the
  grocery, the wallet and the marketplace with its generator. They are changed there.
- **Copies.** `npm run examples:update` copies the four files at the latest commit, or at the one
  it is given, and writes the commit and the checksums into `examples/upstream.json`. A test
  compares the files with the checksums, so that an edit here does not go unnoticed.
- **What stays here.** The minimal example, the feature tour and the models with mistakes are about
  DomainMap itself: its documentation and its messages.

### Consequences

- Good: the demos became more complete, and the marketplace has real contracts.
- Bad: a correction to a demo takes two changes, one there and one here.
- Bad: many tests count what is in the wallet, so taking over a new version may mean new numbers.
