# Built-in views: gates and measurements

The views kept in [visual iterations](README.md#visual-iterations) A to E are built into the
viewer as switchable renderers ([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md),
[ADR 0006](../adr/0006-switchable-data-views.md),
[ADR 0007](../adr/0007-switchable-contract-views.md),
[ADR 0008](../adr/0008-switchable-deployment-views.md)), inside the navigation frame of iteration
F ([ADR 0009](../adr/0009-navigation-frame.md)), and LikeC4 is offered as a page next to it
([ADR 0005](../adr/0005-likec4-as-an-exported-page.md)). This page records how they meet the
hard gates and what was measured before each change was merged: A and B on 2026-10-14, below;
C on 2026-10-15, under [data views](#data-views); and D, E and F the same day, under
[contract views](#contract-views), [deployment views](#deployment-views) and
[navigation](#navigation).

Setup: Node.js 22.22.0, Playwright 1.64.0 with Chromium 156, Linux, an Intel Xeon at 2.8 GHz
with 4 threads and 16 GB of memory.

## Hard gates

All five pass for every registered view.

| Gate         | Result                                                                          |
| ------------ | ------------------------------------------------------------------------------- |
| offline      | No request left the viewer in any journey                                       |
| noUnsafeEval | The policy is unchanged; no code evaluates strings at run time                  |
| licenses     | 19 bundled packages; elkjs 0.12.0 under EPL-2.0, unmodified, its notice shipped |
| singleReact  | React 19.3.0, installed and bundled once                                        |
| journeys     | 99 passed, none failed                                                          |

Journeys per view (the shared, offline and bundle journeys come on top):

| View           | Passed | View            | Passed |
| -------------- | ------ | --------------- | ------ |
| `graph:c4`     | 9      | `flow:swimlane` | 11     |
| `graph:map`    | 9      | `flow:route`    | 14     |
| `graph:radial` | 10     | `flow:list`     | 8      |
| `graph:list`   | 9      |                 |        |

`npm run likec4:check` builds the demo's LikeC4 page and passes its four browser checks: no
outside request, no policy violation besides LikeC4's eval probe, and links in both directions.

## Bundle

Gzip-compressed sizes:

| What                                                 | Size     |
| ---------------------------------------------------- | -------- |
| Everything in the build                              | 767.2 kB |
| Before the first view (baseline 142.3 kB, budget +5) | 145.1 kB |
| Until the default views drew the demo's overview     | 726.1 kB |
| ... and then a flow                                  | 739.9 kB |

The flow page and its renderers load when a flow is opened, which keeps the first view under
the budget. Of what loads until the overview is drawn, 451 kB is the ELK layout worker that the
C4 chart needs; the rest is the entry, the dataset worker (56 kB), @xyflow/react (43 kB) and the
chart itself. The lists load no diagram code.

## Scale

On the generated dataset with 2,000 components and 20,000 interactions, each view on its own,
one after the other. Times run from opening the file for the overview, from the search for a
component, and from the address change for a flow.

| View            | Overview drawn | Component drawn | Flow drawn | Frame rate | Heap  |
| --------------- | -------------- | --------------- | ---------- | ---------- | ----- |
| `graph:c4`      | 4.3 s          | 0.5 s           |            | 36 fps     | 33 MB |
| `graph:map`     | 4.5 s          | 3.9 s           |            | 47 fps     | 37 MB |
| `graph:radial`  |                | 2.1 s           |            |            | 20 MB |
| `graph:list`    | 3.4 s          | 1.2 s           |            | 31 fps     | 37 MB |
| `flow:swimlane` |                |                 | 0.4 s      |            | 18 MB |
| `flow:route`    |                |                 | 1.0 s      |            | 18 MB |
| `flow:list`     |                |                 | 0.4 s      |            | 17 MB |

Every view stays within the limits of ADR 0004: the overview within 15 s, a component or a flow
within 5 s. An earlier run on the same machine the same day was up to 1.5 s faster (the map's
component page 2.7 s, the radial graph 0.7 s); the map's component page, which lays out the whole
map once per dataset, is the closest to its limit. The radial graph draws no overview, so it has
no frame rate there.

## Integration

| What                                       | Value                                          |
| ------------------------------------------ | ---------------------------------------------- |
| Lines in renderer folders and diagram code | 8,744                                          |
| Lines changed elsewhere, compared to main  | 6,710                                          |
| Comments marked `workaround:`              | 1 (the ELK worker loader)                      |
| Added dependencies                         | @xyflow/react, elkjs, d3-zoom and d3-selection |

## Data views

The four data views kept in [iteration C](iteration-c.md) joined the viewer next to the lists
([ADR 0006](../adr/0006-switchable-data-views.md)), measured on 2026-10-15 on a different
machine: Windows 11, Node.js 22.19, Playwright 1.64.0 with Chromium.

| View          | Journeys passed | Data page drawn | Table drawn | Heap  |
| ------------- | --------------- | --------------- | ----------- | ----- |
| `data:er`     | 6               | 0.5 s           | 0.2 s       | 19 MB |
| `data:matrix` | 6               | 1.0 s           | 0.1 s       | 20 MB |
| `data:focus`  | 5               |                 | 0.4 s       | 19 MB |
| `data:map`    | 6               | 1.2 s           | 0.5 s       | 39 MB |
| `data:list`   | 6               | 0.7 s           | 0.1 s       | 18 MB |

Times run from the address change on the generated dataset with 2,000 components, 200 data
stores and about 700 tables, each view on its own. On that dataset the diagram and the matrix
offer the list of stores on the data page and draw the store a table belongs to. The focus view
draws table pages only, so it has no data page time.

The data pages now load on first use, like the flow page: what loads before the first view is
2.6 kB (gzip) smaller than before. The drawn data views add 4 to 8 kB each (gzip), loaded when
shown; the data map shares the map with the component and route views.

## Contract views

The contract views kept in [iteration D](iteration-d.md) joined the viewer next to the plain
text view ([ADR 0007](../adr/0007-switchable-contract-views.md)), measured on 2026-10-15 on the
machine of the data views.

| View                 | Journeys passed | Contracts drawn | Document drawn | Heap  |
| -------------------- | --------------- | --------------- | -------------- | ----- |
| `contract:reference` | 10              | 4.4 s           | 2.5 s          | 84 MB |
| `contract:graph`     | 5               | 1.2 s           | 0.8 s          | 45 MB |
| `contract:payloads`  | 5               | 1.6 s           | 1.3 s          | 64 MB |
| `contract:fields`    | 5               | 1.3 s           | 0.8 s          | 78 MB |
| `contract:raw`       | 7               | 0.5 s           | 0.4 s          | 22 MB |

Four more contract journeys check the fallback for an unknown view, the operation card beside
the route, with and without a contract, and the chips on the map. The whole suite passed: 160
journeys, none failed.

Times run from the address change on the generated dataset with 2,000 components, which now
has an OpenAPI document for four in five services: 885 documents with 2,430 operations, used by
6,396 of the 8,971 HTTP calls. On it the graph offers the list of documents on the page of every
contract and draws the document a page is about with its users and providers. The reference is
the slowest, as it lists every document with its users and every call without a contract on
one page; it stays within the limits of 15 s and 5 s. The other views measured at scale did not
slow down with the documents added.

The contract pages load on first use. Marking `@domain-map/core` free of side effects let the
bundler leave the contract and data facts out of the first load, which had grown to 155.6 kB:
what loads before the first view is 142.4 kB (gzip), the baseline. The drawn contract views add
5 to 8 kB each (gzip) and share the details panel (7 kB).

## Deployment views

The four deployment views kept in iteration E joined the viewer on a page of their own
([ADR 0008](../adr/0008-switchable-deployment-views.md)), measured on 2026-10-15 on the machine
of the data views.

| View                        | Journeys passed | Page drawn | Selection drawn | Heap  |
| --------------------------- | --------------- | ---------- | --------------- | ----- |
| `deployment:infrastructure` | 4               | 0.6 s      | 0.4 s           | 27 MB |
| `deployment:matrix`         | 4               | 1.5 s      | 0.8 s           | 58 MB |
| `deployment:topology`       | 5               | 0.5 s      | 0.1 s           | 24 MB |
| `deployment:hosting`        | 3               | 1.1 s      | 0.4 s           | 31 MB |

Three more journeys check the fallback for an unknown view, the link from the overview's
deployment perspective, and a component with no recorded place. The whole suite passed: 179
journeys, none failed.

Times run from the address change on the generated dataset with 2,000 components, for the page
in production and then for a component selected in staging. On it the topology groups the
components by domain and place and draws three bands, one per pair of places; with a domain
chosen in the filter it draws the components one by one. Working out where everything runs
takes under 30 ms for that dataset in the core.

The deployment page loads on first use: what loads before the first view is 142.6 kB (gzip),
0.3 kB above the baseline. The drawn views add 2 to 5 kB each (gzip).

## Navigation

The frame of iteration F, a home page, a tree of pages with breadcrumbs, and a palette, joined
the viewer around every view ([ADR 0009](../adr/0009-navigation-frame.md)), measured on
2026-10-15 on the machine of the data views. Eight navigation journeys pass; the whole suite
passed with 187 journeys, none failed.

On the generated dataset with 2,000 components the home page draws 3.0 s after the file is
opened, most of it reading and checking the file, and shows the 40 domains with a count each;
the tree of a component page draws 0.1 s after the address changes, with 24 MB of heap.

The home page, the tree, the breadcrumbs and the palette's dialog load with the page model when
first shown. What loads before the first view is 143.6 kB (gzip), 1.3 kB above the baseline;
with the frame in the first load it was 152.5 kB, over the budget.

## Sequence diagram

The sequence diagram kept in [iteration B](iteration-b.md) joined the flow views as
`flows=sequence` ([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md)), measured on
2026-10-16 on the machine of the data views. The nine flow journeys pass with it; the whole suite
passed with 197 journeys, none failed.

| View            | Flow drawn | Heap  |
| --------------- | ---------- | ----- |
| `flow:swimlane` | 0.4 s      | 22 MB |
| `flow:route`    | 1.1 s      | 43 MB |
| `flow:sequence` | 0.5 s      | 22 MB |
| `flow:list`     | 0.5 s      | 22 MB |

Times run from the address change to the first flow of the generated dataset with 2,000
components, each view on its own; the other three views are measured again for comparison on
the same machine. The sequence diagram loads when shown and adds 5.8 kB (gzip, script and style
sheet); what loads before the first view did not change.

## LikeC4 dynamic views

LikeC4's dynamic views of iteration B joined the LikeC4 page, not the viewer
([ADR 0005](../adr/0005-likec4-as-an-exported-page.md)), on 2026-10-16. The export writes a
dynamic view for every way through a flow, at most 16 per flow: 15 for the demo, as in the
prototype. `npm run likec4:check` builds the demo's page, and `likec4 validate` accepts the
model. Six browser checks pass, two of them new: the viewer opens a flow's dynamic view, and a
flow's other way links back to the flow page. The viewer gains only the link on flow pages.

## Known gaps

- **Expand all interactions** on the overview does not expand the edges between domains in the
  C4 chart's landscape and one-domain views, whose keys are its own; each edge still expands on
  its own.
- The map does not draw the deployment perspective yet; the C4 chart draws it instead.
- A dark theme is later work.
- The data views do not apply the filters yet: they show every store, table and reader.
- The data views have no dark theme yet; the prototypes had one.
- The contract views do not apply the filters either, and the reference lists every document
  on one page, which takes seconds on very large datasets.
- The deployment views have no dark theme yet, like the other built-in views; the prototypes had
  one.
