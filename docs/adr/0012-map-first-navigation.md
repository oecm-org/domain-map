---
status: accepted
date: 2026-10-18
---

# Map-first navigation with an inspector

## Context and problem statement

[ADR 0009](0009-navigation-frame.md) made a board the home page: the architecture by domain in
the middle, the flows, data, contracts and deployment around it. Two outside reviews of the
explorer, made from the point of view of a developer who does not know the system yet, found the
pieces useful but not connected: a board of links in front of the explorer, separate pages for
each perspective, two searches, and no clear way from the system down to one API call and back.
A first answer, task cards above the board ("Where to start"), made the landing page busier
rather than clearer.

The question was how one explorer can serve both a newcomer, who needs the outline first, and an
experienced developer, who wants one operation's documentation now.

## Decision drivers

- One model of the system, explored from the outside in: system, domain, component, interaction,
  operation, with the way back at each step.
- No guidance layer to explain the navigation: the frame itself shows where one is.
- Direct access stays one step away for those who know what they want.
- The views built so far stay; only the frame around them changes.

## Considered options

1. Keep the board and the task cards above it.
2. The map as the home page, with an inspector beside every map, the scope and its perspectives
   beside the breadcrumbs, and one search.
3. A guided tour or wizard for newcomers.

## Decision outcome

Chosen option: 2, tried as a separate line (the "guided variant") with its own demo site and
adopted as the main line on 2026-10-18.

- **Home is the map.** `#/home`, the architecture and a domain's page are one map page: the map
  of the system or of one domain, with its semantic zoom. The board and the task cards are gone.
- **Selecting comes before opening.** A click on a map selects a domain, a component or a line;
  the inspector beside it previews the selection, with the link that opens it. With nothing
  selected the inspector sums up the scope. The selection is in the address (`select=…`), and
  the map keeps its camera per address in the tab, so Back finds the map as it was left.
- **The scope and its perspectives.** Beside the breadcrumbs: Map, Flows, Data, Contracts and
  Deployment, with counts, keeping the domain in view as the filter.
- **One search.** The palette is the search field of the top bar and finds operations by name,
  method and path, each leading to its place in the contract with a way back.
- **The levels below.** A component page has the inspector too; the page of two components
  says where their interactions happen in the flows; an operation lists who calls it.
- **Map labels follow one rule.** They show on the lines of what is selected and at the details
  level; one label is open at a time.
- **Flows tell their outline.** Phases name the main stages of a flow (see the
  [producer guide](../producer-guide.md#phases)); the step details go from meaning to detail and
  say when a step rests on components that are only partially covered or uncovered.

### Consequences

- Good: a newcomer starts on the outline and narrows down; an experienced developer searches for
  the operation and lands on it; both find their way back.
- Good: every map page works the same way, and the details have one place, the inspector.
- Bad: the board's overview of every page at once is gone; the tree of pages carries it.
- Bad: a narrower map beside the inspector opens on the domains level on smaller screens.

### Confirmation

The journeys in `e2e/navigation.spec.ts`, `e2e/scope.spec.ts`, `e2e/domain.spec.ts`,
`e2e/camera.spec.ts`, `e2e/expand.spec.ts` and `e2e/phases.spec.ts` check the frame, the
selection and the ways back. The release line before this decision is kept on the branch
`classic/0.9` and as the tag `v0.9.0`.
