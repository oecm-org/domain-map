# Built-in views: gates and measurements

The views kept in [visual iterations](README.md#visual-iterations) A and B are built into the
viewer as switchable renderers ([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md)), and
LikeC4 is offered as a page next to it ([ADR 0005](../adr/0005-likec4-as-an-exported-page.md)).
This page records how they meet the hard gates and what `npm run eval` measured before the
change was merged, on 2026-10-14.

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

## Known gaps

- **Expand all interactions** on the overview does not expand the edges between domains in the
  C4 chart's landscape and one-domain views, whose keys are its own; each edge still expands on
  its own.
- The map does not draw the deployment perspective yet; the C4 chart draws it instead.
- A dark theme, the sequence diagram and LikeC4's dynamic flow views are later work.
