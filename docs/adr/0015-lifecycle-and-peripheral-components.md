---
status: accepted
date: 2026-10-22
---

# Lifecycle and peripheral components (format 0.4)

## Context and problem statement

A dataset describes everything that was mapped, and that includes things that are no longer, or
not quite, part of the system: a legacy project whose code was read after it was shut down, a
service being phased out, a web analytics vendor that only counts visits. On the map of the
system they stand among the rest, and someone learning the system takes them for parts of it.
Hiding them by hand on every visit, as a filter would, is a chore that every reader repeats and
forgets to undo.

## Decision drivers

- A reader learning the system sees what it is made of today, without hiding anything by hand.
- Whoever needs the retired or peripheral parts can still see them, and every page that is about
  them, such as their own page or a flow they take part in, shows them.
- The dataset is written by AI agents from the material they read: it states facts an agent can
  tell from that material, not wishes about a picture.
- Datasets of format 0.3 keep opening.

## Considered options

1. Leave it to the readers: a filter to hide domains and components on every page.
2. A flag on a component that hides it from the map, such as `hidden: true`.
3. Two facts about a component: its `lifecycle` and whether it is `peripheral`; the viewer
   decides from them what the map of the system leaves out.

## Decision outcome

Chosen option: 3, as format 0.4.

- `lifecycle` is `active` (the default), `deprecated` (still runs, being replaced or phased out)
  or `retired` (no longer runs, kept for its history). The values follow the lifecycle of
  software catalogs such as Backstage.
- `peripheral: true` marks a component that supports the system without being part of its
  architecture, such as an analytics vendor or a metrics job.
- The map of the system and of a domain leave retired and peripheral components out unless the
  reader asks for them; a deprecated component is drawn, marked. Every other page shows them
  where they are relevant.
- A dataset of format 0.3 is read as 0.4 without changes, with the note `migrated-spec-version`.

Option 1 was tried on a branch and dropped: each domain and component already has a page that
narrows the map to it, and a filter set by hand applies everywhere until someone remembers to
clear it. Option 2 states a wish about one picture; the same facts also serve the lists, the
LikeC4 export and the coverage page, and an agent can tell them from the material.

### Consequences

- Good: the map of the system shows what the system is made of today, and an agent records the
  facts in the same way as every other field.
- Neutral: datasets are written in 0.4; older ones open with a note.
- Neutral: other kinds of difference, such as between environments, are not covered by this and
  stay a separate question.
