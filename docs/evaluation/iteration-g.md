# Visual iteration G: a guided line

Two outside reviews looked at the explorer as a developer who does not know the system yet would.
Their proposals were tried on a separate line of the viewer, the "guided variant", with a demo
site of its own, so that the released explorer stayed as it was while they were judged. The
maintainer tried each step on the demos and gave feedback in batches, on 2026-10-18.

## What was tried

| Step                   | Tried                                                                                                                                                                      | Outcome                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Flow phases            | The main stages of a flow above every flow view, "Phase n of m", the steps of other phases faded                                                                           | Kept                                                          |
| Task cards             | "Where to start" above the home board: a business process, a part of the system, the whole map                                                                             | Dropped: they competed with the outline instead of showing it |
| Step details           | From meaning to detail, with a line when a step rests on components that are not fully covered                                                                             | Kept                                                          |
| Domain summary         | What a domain holds and how it connects, first above its map, then in the inspector                                                                                        | Kept, in the inspector                                        |
| One search             | The palette as the search field, finding operations by name and path                                                                                                       | Kept                                                          |
| Scope and perspectives | Map, Flows, Data, Contracts, Deployment beside the breadcrumbs, keeping the domain in view                                                                                 | Kept                                                          |
| Map home and inspector | The map as the home page, selecting before opening, the inspector beside every map                                                                                         | Kept                                                          |
| Ways back              | The selection in the address, the camera kept per address                                                                                                                  | Kept                                                          |
| Map details            | No hooks between neighbouring regions, arcs bent around cards, room for the labels between domains, labels above lines, one label open at a time, no Expand all on the map | Kept                                                          |

A product as a concept of the dataset was proposed too. It was left out: the dataset models the
technical system, and a domain carries the role.

## Decision

The guided line became the main line on 2026-10-18 ([ADR 0012](../adr/0012-map-first-navigation.md)).
The release line before it is kept on the branch `classic/0.9` and as the tag `v0.9.0`.
