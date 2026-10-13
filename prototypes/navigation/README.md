# Iteration F: navigation

How a reader gets from one view to the next: component charts, flows, data, contracts and
deployment. Every prototype offers the same pages and the same links between them
(`../shared/nav/site.ts`); only the frame around them differs.

| Name        | Folder      | Idea                                                                              |
| ----------- | ----------- | --------------------------------------------------------------------------------- |
| `hub`       | `hub`       | One big landscape is the home page; every page is a room with exits from it       |
| `sidebar`   | `sidebar`   | A documentation site: a page tree on the left, a breadcrumb, pages that read down |
| `search`    | `search`    | A search page as home, a palette on every page, related pages beside the view     |
| `workbench` | `workbench` | An IDE: tree, tabs with a view switch, details on the right, references below     |

The views of earlier rounds are embedded as they were built: each opens in its own frame from
`dist/<name>.html`, and the navigation drives it to the page through the view's own search
and flow picker. Build the earlier rounds first; `proto:build` does, as it builds the folders
in order. LikeC4's sites are too large to embed and are linked, as are the candidates of
round C, when `dist/links.json` names them (`likec4`, `likec4-flows`, `er`, `focus`,
`matrix`, `datamap`). Data, contracts and deployment have no chosen view yet; a stand-in
shows the facts such a view will draw.

The four pages are large, about 9 MB each, because each carries the six embedded views.
