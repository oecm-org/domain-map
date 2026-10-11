# Iteration C: data structures

The data prototypes share the data logic in `../shared/datalogic.ts`: each table's fields merged
across the snapshots of its store, with what differs, its keys and links, and who reads and writes
it. `../shared/DataDetails.tsx` is their details panel for tables and stores.

| Name      | Folder    | Idea                                                                 |
| --------- | --------- | -------------------------------------------------------------------- |
| `er`      | `er`      | An entity-relationship diagram with readers and writers, by snapshot |
| `matrix`  | `matrix`  | A CRUD matrix of tables and users, and fields against snapshots      |
| `focus`   | `focus`   | One table in the middle, linked tables at the sides, users above     |
| `datamap` | `datamap` | The zoom map with databases that open into their tables and fields   |
