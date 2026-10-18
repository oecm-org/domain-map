---
status: accepted
date: 2026-10-18
---

# Phases in the format (0.3)

## Context and problem statement

Phases, the main stages of a flow's story, were tried on a separate line of the viewer
([ADR 0012](0012-map-first-navigation.md)) in the extension `x-phases`, so that one dataset
worked on both lines. An extension is not described by the schema: an editor does not suggest
it, the reference does not list it, the validator does not check its shape, and an AI agent
writing a dataset has only prose to follow. With one line again, that reason is gone, and the
datasets are written by AI agents, which follow a schema more reliably than prose.

## Decision drivers

- An agent finds every field it may write in the schema and the reference.
- The validator rejects a malformed phase before a reader sees it.
- Datasets that already use `x-phases`, and datasets of format 0.2, keep opening.

## Considered options

1. Keep `x-phases` as an extension the viewer reads.
2. A flow's `phases` in the format, as version 0.3, converting `x-phases` while reading.

## Decision outcome

Chosen option: 2.

- A flow has optional `phases`: each with an `id` unique within the flow, a `name`, an optional
  `description` and a `startStepId`. A phase starts with that step, at any depth of the flow, and
  lasts until the next one starts; phases start in the order the steps are written.
- The schema checks the shape. The rules check what it cannot: a phase ID used twice
  (`duplicate-id`), a start that is not a step of the flow (`unknown-phase-step`, an error), and
  phases out of order (`phase-order`, a warning). The diagnostic `invalid-phase` is gone.
- A dataset of format 0.2 is read as 0.3: its flows' `x-phases` become their `phases`, with the
  note `migrated-spec-version`. A dataset of format 0.1 goes through both conversions.

### Consequences

- Good: phases are in the schema, the reference and the editor support, like every other field.
- Neutral: datasets are written in 0.3; older ones open with a note.
