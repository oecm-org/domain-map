# Iteration C: data structures

Decision: all four are kept as switchable views of the data; see
[the report](../../docs/evaluation/iteration-c.md) on `main`.

The data prototypes share the data logic in `../shared/datalogic.ts`: each table's fields merged
across the snapshots of its store, with what differs, its keys and links, and who reads and writes
it. `../shared/DataDetails.tsx` is their details panel for tables and stores.

Unlike the layout rule, this round also extends three existing files, without changing what
they do for the earlier rounds: `../shared/Details.tsx` and `../shared/facts.ts` turn the tables
in a component's Data section into links when a prototype asks for it, and
`../components/map/layout.ts` takes a size per card, so the data map can fit a store's tables.

| Name      | Folder    | Idea                                                                 |
| --------- | --------- | -------------------------------------------------------------------- |
| `er`      | `er`      | An entity-relationship diagram with readers and writers, by snapshot |
| `matrix`  | `matrix`  | A CRUD matrix of tables and users, and fields against snapshots      |
| `focus`   | `focus`   | One table in the middle, linked tables at the sides, users above     |
| `datamap` | `datamap` | The zoom map with databases that open into their tables and fields   |
