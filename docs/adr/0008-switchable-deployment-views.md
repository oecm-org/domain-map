---
status: proposed
date: 2026-10-15
---

# Switchable deployment views, with where everything runs worked out in the core

## Context and problem statement

Visual iteration E compared four ways to show where the system runs: the resources of an
environment as boxes inside boxes, every component against every environment, the places side
by side with the calls that cross between them, and the component map colored by hosting. The
maintainer kept all four, with a switch between them, as for the data views
([iteration E](../evaluation/iteration-e.md)). The viewer showed the deployment only as a
perspective of the overview, drawn by the C4 chart.

The prototypes shared their logic in one module that walked the whole dataset for every
question, and the topology placed its places and the VPN at fixed coordinates of the demo. How
do the four views become part of the viewer, and where does that logic live?

## Decision drivers

- The hard gates and the measures of [ADR 0004](0004-switchable-views-in-the-viewer.md) hold for
  every deployment view.
- Every view shows the same facts, in the same environment, and keeps the selected component,
  resource or call when the reader switches.
- Addresses stay a public interface.
- What the dataset does not record, such as a component without a place, is shown as a gap,
  never guessed.

## Considered options

Where the logic lives:

1. In the viewer, as in the prototypes
2. In @domain-map/core, indexed once per model and environment

How the views reach readers:

3. More renderers of the overview's deployment perspective
4. A page of its own with a renderer registry, chosen by a `deployment` parameter

How the environment is chosen:

5. A parameter of the page
6. The `env` filter that every view already has

## Decision outcome

Chosen options: 2, 4 and 6.

- **Facts in the core.** `describeDeployment` works out, per environment, where each component
  is placed, the components without a place that take part through the calls of placed ones,
  the calls that cross between places, and the resource tree; and over all environments, the
  rows of every component with what differs. A place is the cloud when the outermost resource
  is not on premises, the data center when it is, outside for outside systems, and no recorded
  place otherwise. How a component is hosted follows the kind of its resource. Networks with
  nothing deployed to them and nothing inside, such as a VPN, are the links between places.
- **A page with a renderer registry.** `#/deployment` draws with the renderer named by
  `deployment`: `infrastructure`, the default; `matrix`, a table that stays the accessible view;
  `topology`; and `hosting`. `component`, `resource` and `call` select an item. Their own
  parameters are `matrix.differences` and `topology.calls`. `deployment` joins the parameters
  kept across views. The overview's deployment perspective stays the C4 chart's; the two link
  to each other.
- **The environment is the filter.** The views draw the environment of `env`, or the first
  one, and switch it through the same parameter, so the choice carries over to the other
  views. The other filters narrow down the components, as on the overview.
- **Large datasets.** Above 150 components in view the topology puts the components of one
  domain in one place into one box and draws the calls between two places as one band; a box
  narrows the view to its domain. The infrastructure and the matrix are HTML and draw every
  component; the hosting map reuses the component map and its layout.

### Consequences

- Good, because readers see what differs between environments and which calls cross between
  the cloud, the data center and the outside, which neither the C4 chart nor LikeC4 shows.
- Good, because the facts are tested once in the core and are ready for exports and
  diagnostics, such as calls to components that do not run in an environment.
- Bad, because four more views are maintained, with journeys for each.
- Neutral: choosing an environment on the deployment page also filters the other views until
  the filter is cleared.

### Confirmation

- `npm run test:e2e` runs the deployment journeys for every view, each checking that the named
  view drew the page; the journeys gate of `npm run eval` requires them. A unit test keeps the
  journeys' list of views equal to the registry.
- The style sheets of the deployment views only style their own classes, by prefix.
- On the generated dataset with 2,000 components every deployment view draws within 15 s, and a
  selection in another environment within 5 s; the figures are in
  [built-in views](../evaluation/built-in-views.md).
