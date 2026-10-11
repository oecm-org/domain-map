# Visual iteration A: component chart

The first visual round compared four clearly different ways to draw the components and
their relationships. Each approach was a prototype on the demo dataset, built on the
`explore/visuals` branch under `prototypes/`, and the maintainer tried them hands-on through
a gallery of private pages. See [visual iterations](README.md#visual-iterations) for the
process.

## Approaches

| Prototype | Approach                                                                                                                                                                                                                                                                                                                   | Built with                       |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `c4`      | C4-style boxes: a shape for each kind of component, dashed domain boundaries, relationships labeled with what happens on them. Drill-down from the landscape to a domain to one component, whose context puts callers above, called services below, data stores and channels to the right and outside systems to the left. | xyflow, ELK                      |
| `map`     | One stable map with semantic zoom. Zoomed out: domains as regions and the traffic between them. In between: the components. Zoomed in: what each component offers and the data it uses. Nothing moves while zooming.                                                                                                       | xyflow, ELK                      |
| `radial`  | A radial focus graph: what calls the component on the left, what it calls on the right, the next step out on an outer ring. Clicking a component moves it to the middle with an animation; a trail keeps where the reader has been.                                                                                        | SVG, d3-zoom                     |
| `likec4`  | The dataset exported to the LikeC4 modeling language and drawn by LikeC4's own viewer: the landscape, a view per domain and per component, and a deployment view per environment.                                                                                                                                          | LikeC4 1.59.4, single-file build |

All four rendered without console errors and without outside requests, in the light and the
dark theme.

## Decision

- **All four approaches are kept.** The maintainer wants to switch between them in the
  product, on the same data, because each answers a different question well.
- **`c4`, `map` and `radial`** become switchable chart styles in the viewer, which already
  switches between graph renderers (`packages/viewer/src/graph/active.ts`).
- **LikeC4 is still open.** Recommended: a `domain-map export likec4` command and a LikeC4
  page built from its output, linked both ways with the viewer. This keeps the viewer offline
  under its strict Content Security Policy. Building LikeC4 into the viewer would mean
  allowing WebAssembly and inline styles, about 4 MB more, and an ADR.

## Notes for building it in

- The component context of `c4` uses its own compass layout. ELK's partitioning placed the
  relationship labels in the row of the called components, so the context view does not use
  ELK.
- `map` switches levels at zoom 0.62 and 1.1. Text and arrowheads keep their size on screen,
  and the regions are packed with ELK's rectangle packing.
- `likec4` needs Node.js 22.22.3 or newer for the LikeC4 command line; the prototype build
  fetches Node.js 24 through npx. LikeC4's share and export menus need its online service or
  a file download.
