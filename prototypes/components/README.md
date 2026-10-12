# Iteration A: component chart

Decision: all four are kept as switchable views; see
[the report](../../docs/evaluation/iteration-a.md) on `main`.

| Name     | Folder   | Idea                                                               |
| -------- | -------- | ------------------------------------------------------------------ |
| `c4`     | `c4`     | C4-style boxes and boundaries; landscape, domain and context views |
| `map`    | `map`    | One stable map with semantic zoom: domains, components, details    |
| `radial` | `radial` | A focus in the middle, callers left, callees right, animated walk  |
| `likec4` | `likec4` | The dataset exported to LikeC4, drawn by LikeC4's own viewer       |

`likec4` is not built by `proto:build`: `npm run proto:likec4` exports the model and runs
LikeC4's own build, which writes `likec4.html` and `likec4-flows.html`.
