# Visual iteration C: data structures

The third visual round compared four ways to show the data: the data stores with their tables
and fields, the keys and links between tables, the snapshots that describe a store and how they
differ, and which components read and write each table. As in [iteration A](iteration-a.md) and
[iteration B](iteration-b.md), each approach was a prototype on the demo dataset on the
`explore/visuals` branch, tried hands-on through a gallery of private pages.

## Approaches

| Prototype | Approach                                                                                                                                                                                                                                                                                                                                             | Built with                     |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `er`      | An entity-relationship diagram: each table a box with its fields and types inside a frame for its database, crow's foot lines from field to field, solid for a foreign key and dashed for a relation nothing enforces. Readers and writers sit beside the databases. Each database switches between its snapshots, which strikes out missing fields. | SVG, ELK, d3-zoom              |
| `matrix`  | A CRUD matrix: tables down the side, components or flows across the top, and R, W or RW where they meet, optionally with the components that may reach a table through another one, and a check for tables nobody writes or reads. A second grid lines up every field, key and index against the snapshots of its store.                             | HTML tables                    |
| `focus`   | One table in the middle with every field and a mark per snapshot on each row; the tables it points to on the left and those pointing to it on the right, joined at the linking fields; its writers and readers above. Clicking a table at the side moves it to the middle.                                                                           | SVG, d3-zoom                   |
| `datamap` | The zoom map of iteration A with a data layer: at the component level a database shows its tables, zoomed in further their fields, and every read and write runs from a component to one table while the other traffic fades.                                                                                                                        | xyflow, the map of iteration A |

All four rendered without console errors and without outside requests, in the light and the
dark theme.

## Decision

- **All four approaches are kept,** as switchable views of the data, because the maintainer
  finds each useful from a different angle.
- **What each one shows best:** the diagram the whole schema and its links, the matrix who
  reads and writes what and where the snapshots differ, the focus everything about one table,
  and the data map where the data sits in the architecture.

## Notes for building it in

The four views are built in; see [ADR 0006](../adr/0006-switchable-data-views.md) and
[built-in views](built-in-views.md). The notes below guided that work.

- The prototypes share their data logic in `prototypes/shared/datalogic.ts`: a table's
  fields merged across the snapshots of its store with what differs in each, its keys,
  indexes and links (foreign keys and documented or inferred relations, with cardinality and
  whether they cross stores), and who reads and writes it, in which flows, directly or through
  a subflow. It is tested in `prototypes/test/data.test.ts` and
  builds on `entityStructures`, `entityUsage` and `compareStructures`; it is a candidate for
  `@domain-map/core`.
- All four show the same details panel for tables and stores
  (`prototypes/shared/DataDetails.tsx`), so a switch between them can keep the selected table,
  store or component.
- A snapshot is compared with the first snapshot of its store that describes the table: the
  migrations before the production export in the demo.
- The diagram lays out the stores, their tables and the readers and writers in one ELK layered
  graph, links inside a store running from the referenced table to the referencing one between
  ports at the field rows. Links across stores stay out of ELK and are routed afterwards, through
  the gap between the stores or around the right when a table has no free side, so the stores
  can sit below each other.
- The data map needs bigger cards for data stores; the map layout of iteration A takes a size
  per card for that.
- Who may reach a table through another component is derived one step out on the call graph,
  passing through channels and brokers. Only the matrix shows it, on request, hatched and
  worded as "may reach". It is a guess about impact, not a fact from the dataset, and a built-in
  view must keep it apart from the facts.
- The matrix flags `ledger.accounts`, which nothing in the demo writes. Checks like this could
  become dataset diagnostics.
