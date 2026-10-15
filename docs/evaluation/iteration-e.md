# Visual iteration E: deployment

The fifth visual round compared four ways to show where the system runs. The demo runs half in
a cloud account and half in a data center, joined by a VPN, in two environments, production and
staging. The viewer already draws a deployment perspective in its C4 chart and links LikeC4's
deployment views; the prototypes looked for what neither shows: what differs between the
environments, and which calls cross from one place to another. Each approach was a prototype on
the demo dataset under `prototypes/deployment/`, tried hands-on through a gallery of private
pages and a decision page with screenshots of both environments, on 2026-10-15.

## Approaches

| Prototype            | Approach                                                                                                                                                                                                                                            | Built with                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `infrastructure`     | The resources of an environment as boxes inside boxes (account, region, network, cluster, namespace, data center, host), the components inside the resource they run on, the outside systems and the components with no recorded place beside them. | HTML boxes                     |
| `environment-matrix` | Every component against every environment: where it runs, how it is hosted, and what differs, with a filter for the differences only.                                                                                                               | HTML tables                    |
| `hybrid-topology`    | The outside systems, the cloud and the data center side by side, the calls that cross a boundary drawn thick, and a list of the crossings per boundary under the drawing.                                                                           | SVG                            |
| `hosting-overlay`    | The zoom map of iteration A with each card colored by how the component is hosted: Kubernetes, a managed service, a machine, outside, or no recorded place.                                                                                         | xyflow, the map of iteration A |

All four rendered without console errors and without outside requests, in the light and the
dark theme, and switch between the environments.

## Decision

- **All four approaches are kept,** as switchable views of the deployment with a view switch
  between them, as for the data views of [iteration C](iteration-c.md).
- **What each one shows best:** the infrastructure the structure of an environment, the matrix
  what differs between the environments, the topology which calls cross between the cloud, the
  data center and the outside, and the hosting map how each part of the architecture is run.
- **The demo stays as it is.** It records no place for the ledger postings channel and the tax
  reporting endpoint, and in staging the transfer service posts to a ledger that does not run
  there. The views show these gaps instead of guessing, which is what they are for.

## Notes for building it in

- The prototypes share their logic in `prototypes/shared/deployment.ts`, tested in
  `prototypes/test/deployment.test.ts`: where each component runs in each environment, how it
  is hosted, the resource tree of an environment, the calls that cross between places, and the
  matrix with its differences. It is a candidate for `@domain-map/core`.
- A component with deployments of its own runs only where they are; one without any, such as a
  channel or a topic, runs in an environment when a component it talks to is placed there.
- All four show the same details panel for a component, a resource or a crossing
  (`prototypes/shared/DeployDetails.tsx`), and keep the selected environment, so a switch
  between them can keep both.
- The infrastructure overlaps with the deployment perspective of the C4 chart, which also draws
  the calls. The view switch should link the two rather than merge them.
- The hosting map reuses the map layout and regions of iteration A with its own card.

## Built in

The four views joined the viewer on 2026-10-15 as switchable views of a deployment page
([ADR 0008](../adr/0008-switchable-deployment-views.md)), with the infrastructure as the default
and the matrix as the accessible view. One module in `@domain-map/core`, indexed per
environment, replaced the prototypes' logic; the topology no longer places the places and the
VPN at fixed coordinates, and groups a large drawing by domain. Gates and measurements are in
[built-in views](built-in-views.md#deployment-views).
