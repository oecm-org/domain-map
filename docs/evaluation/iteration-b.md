# Visual iteration B: flow chart

The second visual round compared four ways to show a flow: the steps of a business scenario,
with its decisions, parallel branches, retries, failure paths, waits and subflows. As in
[iteration A](iteration-a.md), each approach was a prototype on the demo dataset on the
`explore/visuals` branch, tried hands-on through a gallery of private pages.

## Approaches

| Prototype      | Approach                                                                                                                                                                                                                                                       | Built with                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `sequence`     | A sequence diagram: participants across the top in their domain colors and numbered messages. A choice is an alt fragment, parallel branches a par fragment, a retry a loop, a failure path a break, and a subflow a ref box that opens it.                    | SVG                            |
| `swimlane`     | A flowchart in BPMN style, left to right, with a lane per component or per domain. Each step sits in the lane of the component that handles it; choices and parallel branches are gateways, waits are timer events, failure paths leave from boundary markers. | SVG, own layered layout        |
| `route`        | The flow played as a route on the zoom map of iteration A: numbered messages, a marker travelling each one while the view follows, a choice at every decision, and a list of every way through the flow.                                                       | xyflow, the map of iteration A |
| `likec4-flows` | Every way through every flow as a LikeC4 dynamic view, fifteen for the demo, with LikeC4's step-by-step walkthrough and its sequence layout. A choice cannot branch inside one dynamic view, so every way gets its own view.                                   | LikeC4 1.59.4                  |

All four rendered without console errors and without outside requests, in the light and the
dark theme.

## Decision

- **Swimlane and route come first.** Both are kept and switchable, because they inform in
  different ways: the swimlane shows who does what and every branch at once, the route shows
  the flow moving through the architecture, one way at a time.
- **The sequence diagram and the LikeC4 dynamic views are kept as further options,** to be
  switchable as well once the first two are in. LikeC4 follows the decision on LikeC4 from
  iteration A.

## Notes for building it in

- The prototypes share their flow logic in `prototypes/shared/flowlogic.ts`: what each step
  means in plain terms, a walk along one way through a flow with its subflows inline, and
  every distinct way through it. It is tested in `prototypes/test/flows.test.ts` and is a
  candidate for `@domain-map/core`.
- A request sits in the lane of the component that receives it, and a wait belongs to the
  component that sent the last request.
- Without a choice by the reader, a walk takes the branch that ends well and does the most,
  and a step with a failure path succeeds.

## Built in

The swimlane and the route joined the viewer on 2026-10-14
([ADR 0004](../adr/0004-switchable-views-in-the-viewer.md)), and the sequence diagram on
2026-10-16 as `flows=sequence`. The flow logic of the prototypes moved to `@domain-map/core`, so
the sequence diagram tells the same story as the other flow views: the same components, the
same step details and operation cards, the same step addresses. It keeps the prototype's walk
through the steps with the keyboard, its size control and its header that stays in place while
the drawing scrolls. Gates and measurements are in
[built-in views](built-in-views.md#sequence-diagram).

On 2026-10-18 the route became the default flow view in place of the swimlane, at the
maintainer's request; the swimlane stays a click away in the view menu.

LikeC4's dynamic views joined the LikeC4 page the same day: the export writes a view for every
way through a flow, as the prototype did, with links to and from the flow's page in the viewer
([LikeC4](../likec4.md#flows-as-dynamic-views)).
