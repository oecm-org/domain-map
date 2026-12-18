---
status: superseded by 0022
date: 2026-10-16
---

# A dataset in parts, assembled before it is read

## Context and problem statement

[ADR 0003](0003-dataset-format-fundamentals.md) made a dataset one self-contained file, authored
as a source whose contract documents may live in their own files. A real system often spans
several repositories. Keeping its whole description in one file means that one file collects
the facts of every project, away from the code they describe, and everybody edits it.

The maintainer wants the option to keep each project's description on its own, even in that
project's repository, without having to. How can a dataset be authored in parts, and where are
they put together?

## Decision drivers

- The viewer keeps reading one validated dataset, offline, without fetching anything.
- The views that cross projects keep working: flows through several services, contracts one
  project offers and another uses, the deployment of everything.
- A project can check its own part without the others, and every problem names the file and
  line it is in.
- The dataset still describes the technical system; a part is a unit of authoring, not of the
  organization.

## Considered options

1. The viewer reads several datasets and links them by ID while it runs
2. A main source lists its parts; the bundler joins them into one dataset before it is read
3. One file, as before

## Decision outcome

Chosen option: 2, because it keeps the viewer and the format as they are and checks the whole
dataset, including every reference between projects, before anybody reads it.

- **The main source** is a dataset source with a `parts` list: files, or directories whose
  dataset files are read in name order, named by relative paths, which may lead out of its
  directory (`../orders-service/domainmap.yaml`) but not to an absolute path or a URL. It holds
  the dataset header and whatever the parts share.
- **A part** has a `part` header (name, description, revision, generatedAt), the same
  `specVersion`, and collections only. Its documents' `contentFile`s are read next to it.
- **Assembling** joins the collections in the order of the main source and then its parts,
  checks the result as one dataset, and points every diagnostic at the file and line it comes
  from. IDs must be unique across all parts. The dataset lists its parts in `dataset.x-parts`,
  an extension field, so that the format does not change.
- **Checking a part alone** reports references to objects it does not hold as warnings
  (`reference-in-other-part`), and everything else as in a whole dataset. Malformed parts are
  errors (`invalid-part`).
- `domain-map validate` recognizes a main source, a part or a dataset; `domain-map bundle`
  writes the assembled dataset.

### Consequences

- Good, because each project can keep its description next to its code and check it in its
  own pipeline, while one place builds and checks the whole.
- Good, because nothing changes for the viewer, the format or existing datasets.
- Bad, because the parts of a project in another repository must be checked out beside the main
  source to be bundled.
- Neutral: the same object cannot be split between parts; one part holds it, others refer to it.

### Confirmation

- A test splits the demo dataset into a main source and two parts and checks that bundling them
  gives the same dataset.
- [examples/parts](../../examples/parts/) is bundled in a test and must match the checked-in
  `shop.dataset.yaml`.
- Every new diagnostic code has a fixture in [examples/diagnostics](../../examples/diagnostics/).
