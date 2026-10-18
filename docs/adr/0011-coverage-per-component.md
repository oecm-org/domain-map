---
status: accepted
date: 2026-10-18
---

# Coverage per component in place of evidence per fact (format 0.2)

## Context and problem statement

[ADR 0003](0003-dataset-format-fundamentals.md) gave format 0.1 evidence records: each fact
could point at a source with a basis (observed, declared, documented, inferred, asserted), a
confidence and the date it was last confirmed, besides discovery runs, contradictions with
their claims, unresolved components and a staleness threshold. The viewer showed all of it,
and its filter offered ten states.

The maintainer found the states hard to read, and the datasets of real systems will be written
by AI agents from the code: nearly every fact would be "declared" from a commit, so the
distinctions rarely tell a reader anything. What a reader wants to know is whether a part of
the system was analyzed from its own code, is known only from elsewhere, or is only known to
exist, and which state of each repository the dataset describes, so that an update reads only
what changed.

## Decision drivers

- Readers grasp the state of a component at a glance.
- An AI agent can state it reliably for every component.
- The commit of each repository stays recorded, for updates.
- The data stays interpretable on its own; contradictions are rare enough for a sentence.
- Datasets of format 0.1 keep opening.

## Considered options

1. Keep evidence per fact and simplify only the viewer's filter.
2. A coverage level per component, a note, and sources with a date and a commit (format 0.2).
3. No provenance at all.

## Decision outcome

Chosen option: 2, because it keeps what matters for reading and updating and drops what an
AI-written dataset would fill in mechanically.

- Components have `coverage`: `covered` (their own code or configuration was analyzed),
  `partial` (described from indirect sources), `uncovered` (known to exist, nothing specific
  enough yet). `coverageNote` says in a sentence what it rests on or what is missing, also when
  sources disagree; `sourceIds` names the sources.
- Interactions, data stores and contracts state no coverage: an interaction takes the better
  coverage of its two components, a data store that of its component, a contract that of the
  component it documents.
- `sources` are a repository at a `commit`, a `document` or anything `other`, each with
  `capturedAt`; viewers show how long ago each was read.
- `evidence`, `discoveryRuns`, `contradictions`, `resolution`, `resolutionHint` and
  `staleAfterDays` are gone. `basis` stays on data fields and relations, where it says how a
  structure is known.
- The viewer's filter is Coverage (covered, partially covered, uncovered), a criterion on
  components like the domain or the kind.
- A 0.1 dataset is converted while it is read, with the note `migrated-spec-version`: an
  unresolved component becomes uncovered with its hint as the note, evidence from code,
  configuration or a running system makes a component covered, other evidence partially
  covered, contradictions join the note, discovery runs are dropped.

### Consequences

- Good, because a reader sees in one word how well a component is known, and the filter has
  three meaningful choices.
- Good, because the commit and date of each source still tell an update where to start.
- Bad, because a fact can no longer carry its own source; a component's sources cover all of it.
- Bad, because contradictions are prose, not structure; tools cannot list the claims.

### Confirmation

- The fixtures `uncovered-component` and `migrated-spec-version` and the unit tests of the core
  cover the conversion and the derived coverage.
- The browser journeys check the coverage badge, the note and sources on a component page, the
  coverage page and its links to the filter.
