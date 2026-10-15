# Visual iteration D: contract pages

The fourth visual round compared four ways to show the documented interfaces: the operations
of every OpenAPI, AsyncAPI, protobuf and file-format document, who serves and who uses each of
them, the calls no contract covers, the operations nobody uses, and what goes over the wire.
Two sessions built the same four ideas at the same time, so each idea came in two versions:
`prototypes/contracts/` and `prototypes/contracts-alt/`. The maintainer compared them through
two galleries of private pages and a decision page with the eight side by side, on 2026-10-14.

## Approaches

| Idea            | First version (`contracts/`)                                                                                                                                             | Second version (`contracts-alt/`)                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API reference   | An overview table of every document: who serves it, its operations, who uses it, and the calls without a contract.                                                       | A page per document in the style of API documentation: the operations, who calls each one, and a request and response example made from the schema.                             |
| Contract graph  | The providers as boxes with their operations as rows, the users drawn into them, gaps in red and amber.                                                                  | Each contract as a box between the components that use it and the one that offers it, filtered by kind (HTTP, gRPC, events, files), with a switch that lights up only the gaps. |
| Schema explorer | The payloads by operation, a selected payload field by field with type, pattern and description, how often each field appears elsewhere, and the fields contracts share. | Every payload as a tree by contract, a search over field names whatever their spelling, the fields that travel through many contracts, and the names used with different types. |
| Contract layer  | The zoom map with the number of operations on each line and markers on the calls without a contract.                                                                     | A flow played on the map, with the card of the operation each step uses.                                                                                                        |

## Decision

- **API reference:** the second version, a page per document, with the first version's
  overview table as the page that lists every document.
- **Contract graph:** the second version, the contract between its users and its provider.
- **Schema explorer:** both versions, as switchable designs. The maintainer finds each useful
  in its own way, in what it shows as much as in its menu: by operation with the details of
  every field, or by contract with an index of field names across all of them.
- **Contract layer:** not a view of its own. The second version's operation card becomes part
  of the route flow view, one card per step, and the first version's markers become a layer
  that can be switched on over the map.

## Notes for building it in

- The two versions read the same facts with separate logic, `prototypes/shared/contractlogic.ts`
  and `contractlogic-alt.ts`, each tested. Building in means one module for both, a candidate
  for `@domain-map/core`.
- The protobuf and Markdown readers come from the structured contract view of iteration 1,
  kept as the tag `archive/candidate/contract-custom`.

## Built in

The chosen views joined the viewer on 2026-10-15
([ADR 0007](../adr/0007-switchable-contract-views.md)): the reference as the default contract
view, the graph, the payloads by operation and the field index, next to the plain text view;
the operation card beside the route; and the contract chips on the map. One module in
`@domain-map/core` replaced both prototype versions of the logic. Gates and measurements are in
[built-in views](built-in-views.md#contract-views).
