# Iteration E: deployment

Decision: open; the maintainer picks after trying the gallery. The decision will be recorded in
`docs/evaluation/iteration-e.md`.

Where the demo runs: half of it in a cloud account, half in a data center, joined by a VPN, in
two environments, production and staging. The viewer already draws a deployment perspective in
its C4 chart and links LikeC4's deployment views; these prototypes look for what neither shows:
what differs between the environments, and which calls cross from one place to another.

The prototypes share the deployment logic in `../shared/deployment.ts`, tested in
`../test/deployment.test.ts`: where each component runs in each environment, how it is hosted,
the resource tree of an environment, the calls that cross between the cloud, the data center,
the outside systems and the components with no recorded place, and every component against
every environment with what differs. `../shared/DeployDetails.tsx` is their details panel for a
component, a resource or a call, with the environment switch and the resource icons.

| Name                 | Folder               | Idea                                                                          |
| -------------------- | -------------------- | ----------------------------------------------------------------------------- |
| `infrastructure`     | `infrastructure`     | The resources as boxes inside boxes, with the components where they run       |
| `environment-matrix` | `environment-matrix` | Components against environments, the gaps and the differences marked          |
| `hybrid-topology`    | `hybrid-topology`    | Outside, cloud and data center side by side; the calls that cross drawn thick |
| `hosting-overlay`    | `hosting-overlay`    | The zoom map of iteration A with each card colored by how it is hosted        |

The demo records no place for two components, the ledger postings channel and the tax
reporting endpoint. The prototypes show that as a gap instead of guessing, which is also why
the only path from the cloud to the data center runs through a component with no place.
