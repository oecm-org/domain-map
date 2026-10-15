---
status: proposed
date: 2026-10-15
---

# Switchable data views, with the facts about tables in the core

## Context and problem statement

Visual iteration C compared four ways to show the data stores, their tables and who uses them:
an entity-relationship diagram, a CRUD matrix, one table in focus with its surroundings, and a
data layer on the component map. The maintainer kept all four, as switchable views, because each
answers a different question ([iteration C](../evaluation/iteration-c.md)). The viewer showed the
data as pages of lists, without a way to switch.

The prototypes shared their data logic in a module of their own: a table's fields merged across
the snapshots of its store with what differs in each, its keys and links, and who reads and
writes it in which flows. How do the four views become part of the viewer, and where does that
logic live?

## Decision drivers

- The hard gates and the measures of [ADR 0004](0004-switchable-views-in-the-viewer.md) hold for
  every data view: no outside requests, the same Content Security Policy, the license allowlist,
  one React, journeys per view, the first view near the baseline, and the large dataset within
  the limits.
- Every view shows the same facts and keeps the selected store, table or component when the
  reader switches.
- Addresses stay a public interface; existing data links keep their meaning.
- The derived guess of who may reach a table through another component stays apart from facts.

## Considered options

Where the facts about tables live:

1. In each view, as in the prototypes
2. In @domain-map/core, worked out once per model

How the views reach readers:

3. A renderer registry for the data pages, like the graph and the flows, chosen by a `data`
   parameter
4. Separate pages next to the data lists

How a view copes with many stores:

5. Draw everything and rely on panning
6. Draw everything up to a limit, then the store the page is about, with a list of stores to pick
   from

## Decision outcome

Chosen options: 2, 3 and 6.

- **Facts in the core.** `describeEntity`, `describeStore`, `entityAccess`, `flowDataAccess`,
  `entityReach` and their companions in @domain-map/core work out the facts once per model and
  keep them with it. The flows that use each interaction, directly or through subflows, are
  indexed in one pass, so that the facts stay fast on large datasets.
- **A data renderer registry.** The data pages draw with the renderer named by `data`: `er`, the
  diagram and the default; `matrix`; `focus`; `map`; and `list`, the former pages, which draw
  every page and stay the accessible view. The path names the store or the table
  (`#/data/<store>/<entity>`, as before), and the new `component` parameter a component that
  reads or writes data. Version 1 of the data renderer interface gives a renderer the page's path,
  the selection, links to other selections, and its own parameters (`er.fields`, `er.users`,
  `matrix.grid`, `matrix.columns`, `matrix.reach`, `matrix.differences`, `map.traffic`,
  `map.field`). `data` joins the parameters kept across views.
- **Limits.** The diagram shows every store up to 120 tables, the matrix up to 30,000 cells;
  beyond that both show the store the page is about, or the stores a selected component uses,
  and offer the list of stores otherwise. The data map draws only the reads and writes of the
  selection on a large map. The focus view puts one table in the middle, so the default view
  draws the other pages and says so.
- **Facts and guesses.** The matrix shows who may reach a table through another component only
  on request, hatched and worded as "may reach", derived one step out on the call graph.
- **Loading.** The data pages and their facts load when the data is opened, like the flow
  page; each drawn view loads when it is shown. The data map reuses the component map, which
  takes a size per card and keeps the data variant of its layout apart from the plain map.

### Consequences

- Good, because readers switch between four drawings of the same facts and keep their place.
- Good, because the facts about tables are tested once in the core and are ready for exports and
  diagnostics, such as tables nobody writes.
- Good, because the first view is 2.6 kB (gzip) smaller than before: the data lists load on
  first use.
- Bad, because five data views are maintained side by side and the journeys run for each.
- Neutral: links to the data pages without `data` open in the diagram instead of the lists.

### Confirmation

- `npm run test:e2e` runs the data journeys for every data view, each checking that the named
  view drew the page; the journeys gate of `npm run eval` requires them. A unit test keeps the
  journeys' list of views equal to the registry.
- The diagram style sheets of the data views only style their own classes, by prefix.
- On the generated dataset with 2,000 components every data view draws the data page within
  15 s and a table within 5 s; the figures are in
  [built-in views](../evaluation/built-in-views.md).
