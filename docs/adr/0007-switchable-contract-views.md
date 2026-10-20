---
status: accepted
date: 2026-10-15
---

# Switchable contract views, with the facts about contracts in the core

## Context and problem statement

Visual iteration D compared four ways to show the contract documents: an API reference, a
contract graph, a schema explorer and a contract layer on the map, each in two versions from two
sessions. The maintainer kept the second version of the reference, with the first version's
overview as the page of every contract; the second version of the graph; both schema explorers,
as switchable designs; and no contract layer of its own, but its two halves inside other views:
the operation card beside the route flow view and the markers on the lines of the component map
([iteration D](../evaluation/iteration-d.md)).

The viewer showed a contract as text: the fragment an address names and the definitions it
needs. The two prototype versions read the same facts with logic of their own, each with
strengths the other lacked. How do the views become part of the viewer, and where does that
logic live?

## Decision drivers

- The hard gates and the measures of [ADR 0004](0004-switchable-views-in-the-viewer.md) hold for
  every contract view: no outside requests, the same Content Security Policy, the license
  allowlist, one React, journeys per view, the first view near the baseline, and the large
  dataset within the limits.
- Every view shows the same facts and keeps the document, the operation or the component when
  the reader switches.
- Addresses stay a public interface; existing contract links keep their meaning.
- A call without a contract is a fact worth showing, with the reason the dataset gives.

## Considered options

Where the facts about contracts live:

1. In each view, as in the prototypes
2. In @domain-map/core, one module that merges the two prototype versions

How the views reach readers:

3. A renderer registry for the contract pages, like the graph, the flows and the data, chosen
   by the `contracts` parameter that already existed
4. Separate pages next to the text view

Where the contract layer goes:

5. A view of its own, a flow played on the map with operation cards
6. Into the views it extends: a card per step beside the route, a switchable layer on the map

## Decision outcome

Chosen options: 2, 3 and 6.

- **Facts in the core.** `describeContracts` works out the documents, their operations with who
  serves and who uses each, the payloads and definitions, the fields and where each name
  travels, the calls without a contract and the operations nobody uses, once per model.
  `contractOperationFor` and `contractTargetOf` go from an interaction's target to an operation
  and back. The module keeps the data model of the second prototype and what the first handled
  better: AsyncAPI 2 next to 3, webhooks, procedures of the same name in two services, protobuf
  maps and enums, `allOf`, optional alternatives and null types. The protobuf and Markdown
  readers of iteration 1 moved into the core with it.
- **A contract renderer registry.** Version 2 of the contract renderer interface draws the page
  of every contract (`#/contracts`, new) and a document's page (`#/contract/<document>`, as
  before), with a selection: the operation the address names, or `component` or `gap` on the
  page of every contract. The renderers are `reference`, the default; `graph`; `payloads`;
  `fields`; and `raw`, the former text view, which draws every page and stays the accessible
  view. Their own parameters are `graph.family`, `graph.gaps`, `payloads.payload`,
  `payloads.definition`, `payloads.field`, `payloads.focus`, `fields.item` and `fields.name`.
- **The contract layer inside other views.** The route flow view shows a card per operation of
  the current step, from the target its interaction names, or says that no document describes
  it. The component map has a switch, `map.contracts=on`, that draws a chip on every line with
  the number of documented operations and a red mark for the calls without a contract. (Since
  0.12 the chips are part of the line labels, under the one switch `map.labels`.)
- **Limits.** The graph draws everything up to 40 documents and 400 lines; beyond that it draws
  the selected document, or the selected component, with what is around it, and offers the list
  of documents otherwise. The other views are lists and panels that need no limit.
- **Loading.** The contract pages and their facts load when contracts are opened; each drawn
  view loads when it is shown. The route card and the map chips read the same facts, which are
  worked out on first use. `@domain-map/core` is marked free of side effects, so that the
  bundler leaves the facts out of the first load.

### Consequences

- Good, because readers switch between five drawings of the same facts and keep their place.
- Good, because the facts about contracts are tested once in the core and are ready for exports
  and diagnostics, such as calls without a contract.
- Good, because a flow now shows what goes over the wire at each step, and the map where
  contracts are missing.
- Bad, because five contract views are maintained side by side and the journeys run for each.
- Neutral: links to a document without `contracts` open in the reference instead of the text.

### Confirmation

- `npm run test:e2e` runs the contract journeys for every contract view, each checking that the
  named view drew the page. A unit test keeps the journeys' list of views equal to the registry.
- The style sheets of the contract views only style their own classes, by prefix.
- The generated dataset has an OpenAPI document for four in five services. On it, with 2,000
  components and about 900 documents, every contract view draws the page of every contract
  within 15 s and a document within 5 s; the figures are in
  [built-in views](../evaluation/built-in-views.md).
