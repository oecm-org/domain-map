# Iteration D, second set: contract pages

Two sessions built iteration D at the same time. The first set is in `../contracts/`; this is
the second, kept next to it so the maintainer can compare all eight. Its pages, shared files,
test and gallery carry an `-alt` suffix where the names would otherwise meet.

Decision: open, together with the first set; the decision will be recorded in
`docs/evaluation/iteration-d.md` on `main`.

The prototypes share the contract logic in `../shared/contractlogic-alt.ts`: the operations of
every OpenAPI, AsyncAPI, protobuf and Markdown document, which interactions use each one and in
which flows, the interactions no document describes, the operations nothing uses, and every
payload as a tree of fields that can be searched across documents, whatever the spelling
(`walletId` and `wallet_id` are one field). It is tested in `../test/contracts-alt.test.ts`.
Every prototype shows the same facts in the same panel (`../shared/ContractPanel.tsx`).

| Name                  | Folder                | Idea                                                                    |
| --------------------- | --------------------- | ----------------------------------------------------------------------- |
| `api-reference-alt`   | `api-reference-alt`   | A documentation-style reference: operations, request, response, callers |
| `contract-graph-alt`  | `contract-graph-alt`  | Callers, contracts with their operations, providers; gaps highlighted   |
| `schema-explorer-alt` | `schema-explorer-alt` | Every payload as a field tree, with where-is-this-field-used search     |
| `contract-layer-alt`  | `contract-layer-alt`  | The operation as a card on the map and on the flow played over it       |

The protobuf and Markdown readers (`../shared/contractproto.ts`,
`../shared/contractmarkdown.ts`) come from the structured contract view on
`archive/candidate/contract-custom`. `contract-layer-alt` reuses the map of iteration A and the route of
iteration B as they are. The gallery template is `../gallery/contracts-alt.html`, built as
`gallery-contracts-alt`.
