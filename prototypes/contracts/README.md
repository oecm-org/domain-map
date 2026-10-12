# Iteration D: contract pages

Decision: pending; the report will be `docs/evaluation/iteration-d.md` on `main`.

The contract prototypes share the contract logic in `../shared/contractlogic.ts`: the
operations of every OpenAPI, AsyncAPI, protobuf and Markdown document, which interactions use
each one and in which flows, the interactions no document describes, the operations nothing
uses, and every payload as a tree of fields that can be searched across documents, whatever
the spelling (`walletId` and `wallet_id` are one field). It is tested in
`../test/contracts.test.ts`. Every prototype shows the same facts in the same panel
(`../shared/ContractPanel.tsx`).

| Name              | Folder            | Idea                                                                    |
| ----------------- | ----------------- | ----------------------------------------------------------------------- |
| `api-reference`   | `api-reference`   | A documentation-style reference: operations, request, response, callers |
| `contract-graph`  | `contract-graph`  | Callers, contracts with their operations, providers; gaps highlighted   |
| `schema-explorer` | `schema-explorer` | Every payload as a field tree, with where-is-this-field-used search     |
| `contract-layer`  | `contract-layer`  | The operation as a card on the map and on the flow played over it       |

The protobuf and Markdown readers (`../shared/contractproto.ts`,
`../shared/contractmarkdown.ts`) come from the structured contract view on
`candidate/contract-custom`. `contract-layer` reuses the map of iteration A and the route of
iteration B as they are.
