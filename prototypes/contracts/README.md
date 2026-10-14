# Iteration D: contract pages

Decision: open; the maintainer picks after trying the gallery. The decision will be recorded in
`docs/evaluation/iteration-d.md` on `main`.

The contract prototypes share the contract logic in `../shared/contractlogic.ts`, tested in
`../test/contracts.test.ts`: the operations of every document (OpenAPI, AsyncAPI, protobuf and a
Markdown file format), who serves and who uses each of them through the interactions of the
dataset, the calls that no contract covers, the operations nobody uses, and every field of every
payload, matched across contracts by name. They also share the details panel
`../shared/ContractDetails.tsx`, so each one shows the same facts about an operation, a
document, a component or a call without a contract. The protobuf and Markdown readers come from
the structured contract view on `archive/candidate/contract-custom`.

| Name              | Folder            | Idea                                                                         |
| ----------------- | ----------------- | ---------------------------------------------------------------------------- |
| `api-reference`   | `api-reference`   | A documentation-style reference: operations, request and response, who calls |
| `contract-graph`  | `contract-graph`  | Providers with their operations as rows, users drawn into them, gaps marked  |
| `schema-explorer` | `schema-explorer` | Payloads as expandable trees, with "where is this field used" across all     |
| `contract-layer`  | `contract-layer`  | Operations as tags and cards on the zoom map, and on each step of a flow     |

`contract-layer` builds on the map of iteration A (`../components/map`) and the flow walk of
iteration B (`../shared/flowlogic.ts`) without changing them.
