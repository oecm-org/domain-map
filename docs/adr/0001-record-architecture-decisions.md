---
status: accepted
date: 2026-10-11
---

# Record architecture decisions

## Context and problem statement

DomainMap makes decisions whose reasons are easy to lose: the shape of the dataset
format, how compatibility between format versions is handled, and which libraries render
graphs and contracts. Several of these are made by comparing candidate implementations
(see [docs/evaluation](../evaluation/README.md)), and the reasons for rejecting a
candidate matter as much as the final choice. How should these decisions be recorded?

## Considered options

- Markdown Architectural Decision Records (MADR) in the repository
- Decisions described only in pull requests and issues
- A wiki outside the repository

## Decision outcome

Chosen option: MADR 4.0 records in `docs/adr/`, because they are versioned with the code,
reviewed in pull requests, and their "Considered options" section captures eliminated
candidates together with the reasons.

### Consequences

- Good, because every significant decision has a durable record next to the code it
  affects.
- Good, because candidate evaluations end in a record that explains the outcome.
- Bad, because records need care: superseded decisions are marked as such instead of
  being edited away.

## Conventions

- Files are named `NNNN-title-in-kebab-case.md` and numbered sequentially.
- The status is one of `proposed`, `accepted`, `rejected`, `deprecated` or
  `superseded by NNNN`.
- Accepted records are not rewritten; a new record supersedes an old one.
