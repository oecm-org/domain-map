---
status: accepted
date: 2026-10-24
---

# The version read and the version that runs (format 0.7)

## Context and problem statement

A dataset says which commit of each repository it was read at and when, but not which version
that was, nor which version runs in each environment. A reader cannot tell whether what the
viewer shows is the version that runs today, or one that a newer release has left behind.

## Decision drivers

- A reader sees which version a description rests on, and whether a newer one runs.
- Nothing is guessed: the viewer compares versions only where the dataset records both.
- The agents that write datasets find the versions where they already look.

## Considered options

1. A version on each component.
2. The version on what was read, the source, and on what runs, the deployment.

## Decision outcome

Chosen option: 2, as format 0.7.

- `sources[].version`: the version of what was read, as its project names it: the release tag
  at the commit, or the version in its build file; for a document, its own version.
- `deployments[].version`: the version that runs there, as the deployment names it, such as an
  image tag.
- The viewer shows them with the coverage of a component: in the details of its coverage chip,
  which leads to its row in the inventory, in the inventory's sources, and with each deployment.
  A version that runs and that no source of the description was read at stands out in another
  color; the viewer does not judge further whether the description is out of date.
- Commits and versions link to the repository where its host is GitHub, GitLab, Bitbucket or
  Azure DevOps, whose addresses are known; other hosts get no link rather than a guessed one.

Option 1 mixes what was read with what runs, which differ from one environment to another.

### Consequences

- Good: a reader sees that staging runs a release the description has not caught up with.
- Neutral: datasets are written in 0.7; older ones open with a note and show no versions.
