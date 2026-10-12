# Iteration B: flow chart

Decision: the swimlane and the route on the map come first, the sequence diagram and LikeC4's
dynamic views follow; see [the report](../../docs/evaluation/iteration-b.md) on `main`.

The flow prototypes share the flow logic in `../shared/flowlogic.ts`: what each step means, a
walk along one way through a flow, and every distinct way through it.

| Name           | Folder                 | Idea                                                          |
| -------------- | ---------------------- | ------------------------------------------------------------- |
| `sequence`     | `sequence`             | A sequence diagram with alt, par, loop, break and ref boxes   |
| `swimlane`     | `swimlane`             | A flowchart with a lane per component or per domain           |
| `route`        | `route`                | The flow played on the zoom map, with a choice at each branch |
| `likec4-flows` | `../components/likec4` | Every way through every flow as a LikeC4 dynamic view         |
