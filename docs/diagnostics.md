# Diagnostics

The validator reports problems with a stable code, a severity, a JSON Pointer path and, when
possible, a line and column. Errors make a model invalid; warnings and notes do not, unless
`--strict` is used, which turns warnings into failures. Every code has an example in
[examples/diagnostics](../examples/diagnostics/).

Structural checks run first. Semantic checks only run once the model matches the schemas, so
fixing structural errors can reveal further problems.

## Reading and structure

| Code                  | Severity | Meaning and fix                                                                                                                                                                                                                       |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parse-error`         | error    | The text is not valid JSON or YAML, uses custom tags, or expands too many aliases. Fix the syntax.                                                                                                                                    |
| `duplicate-key`       | error    | A mapping repeats a key; parsers would silently keep only one value. Remove or rename one.                                                                                                                                            |
| `missing-version`     | error    | The document has no `oecm` member. Start the model with `oecm: '1.0'`.                                                                                                                                                                |
| `unsupported-version` | error    | `oecm` names a version this version of DomainMap does not read, or the file is a dataset of the former DomainMap format (`specVersion`), which is no longer read. Write the model in OECM 1.0 or 1.1.                                 |
| `unresolved-model`    | error    | The model lists other `models`, or uses `$include` or `$includeText`. DomainMap reads one resolved document: resolve the model first and embed contract documents as `documents` with their `content`.                                |
| `schema-violation`    | error    | The model does not match the OECM schemas: missing or unknown members, wrong types or values, or a member that came with 1.1 in a model that states 1.0. Also a key with `/` in a model that has a `namespace`, whose keys are local. |

## Identifiers and references

| Code                   | Severity | Meaning and fix                                                                                                                                            |
| ---------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `duplicate-id`         | error    | An ID is used twice, in one collection or across two (step IDs: twice in one flow). IDs must be unique; rename one.                                        |
| `duplicate-entry`      | error    | A field, or the structure of an entity, is listed twice in one place. Merge the entries.                                                                   |
| `unknown-reference`    | error    | A reference names an ID that does not exist.                                                                                                               |
| `renamed-reference`    | warning  | A reference names a former ID of an entity. It resolves to the entity; write its current ID.                                                               |
| `wrong-reference-type` | error    | A reference names an entity of the wrong type, such as a `reads` relationship whose target is not a data store or table, or a table of another data store. |
| `former-id-conflict`   | error    | A former ID is still used by a live entity, or listed by two entities. Former IDs must be retired.                                                         |
| `removed-id`           | warning  | With `--previous`: an ID disappeared. If the entity was renamed, list the old ID in `formerIds`.                                                           |

## Model rules

| Code                       | Severity | Meaning and fix                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parent-cycle`             | error    | Following `parent` leads back to the start (domains, systems, components, deployment resources).                                                                                                                                                                                                                                                                                 |
| `subflow-cycle`            | error    | Flows run each other in a loop through subflow steps.                                                                                                                                                                                                                                                                                                                            |
| `unknown-field`            | error    | A key, index or relation names a field that the structure does not define.                                                                                                                                                                                                                                                                                                       |
| `self-interaction`         | warning  | An interaction starts and ends at the same component. Describe internal work as an action step.                                                                                                                                                                                                                                                                                  |
| `uncovered-component`      | note     | A component is declared as uncovered: known to exist, but nothing specific enough is known yet. Shown for awareness.                                                                                                                                                                                                                                                             |
| `system-candidate`         | info     | A component takes part in no interaction while its parts (components with it as their `parent`) do, as an application made of parts that run on their own is often written. If they do, make the component a system: move it to `systems` and give its parts `system` instead of `parent`. A broker and its channels stay as they are.                                           |
| `missing-domain`           | warning  | A component has no domain, neither its own nor its system's, in a model that has domains. Only brokers, channels that several domains share, actors, external systems and unknown dependencies stand outside every domain; give the others their `domain`, or their system one.                                                                                                  |
| `missing-targets`          | warning  | An interaction has no `documentation` although the operation or message is described: the other side of its channel names the message, or the component it calls documents its API. Point it at what it uses, so that the callers and receivers of each operation are complete.                                                                                                  |
| `missing-contract`         | warning  | A component whose own code was read (`coverage: covered`) answers calls over HTTP, gRPC or the like that point at no operation, and no contract names it. Embed its OpenAPI, AsyncAPI or protobuf document (or write one from its routes and controllers), name it in the component's `documentation`, and point the calls' `documentation` at its operations.                   |
| `conflicting-environments` | error    | A component, interaction, flow or step names both the environments it exists in (`environments`) and those it does not (`exceptEnvironments`). Give one of them: usually the environments it is missing from, as environments mostly match.                                                                                                                                      |
| `environment-mismatch`     | warning  | An interaction exists in an environment where one of its components does not, a deployment places a component in an environment where it does not exist, or a flow step happens in an environment where its interaction or its component does not exist. Say where the interaction, the component or the step exists, so that each environment's picture holds together.         |
| `isolated-component`       | warning  | A component takes part in no interaction, neither itself nor through its parts or the component it is part of, so the map draws no line to it. Connections written only as relationships or in a description are not drawn: record the calls and messages it sends or receives as interactions. Checked once the model has interactions and all their ends are known components. |
| `system-domain-mismatch`   | warning  | A component serves another domain than its system, or none while the system names one. A system and its components serve one domain; leave the component's `domain` out, so that it serves the system's.                                                                                                                                                                         |
| `empty-system`             | warning  | No component names the system in its `system`. Name it in the components the system is made of, or remove it.                                                                                                                                                                                                                                                                    |
| `system-interaction`       | warning  | An interaction names a system as its source or target. DomainMap draws the interactions of components, so it does not draw this one, nor the flow steps that use it. Name the component of the system, or an interface of one.                                                                                                                                                   |
| `flow-without-phases`      | note     | A flow of more than ten steps has no phases. Name its main stages in `phases`, for an outline before the steps.                                                                                                                                                                                                                                                                  |

## Documents

| Code                   | Severity | Meaning and fix                                                                                     |
| ---------------------- | -------- | --------------------------------------------------------------------------------------------------- |
| `document-parse-error` | error    | An embedded OpenAPI, AsyncAPI, JSON Schema or Avro document is not valid JSON or YAML.              |
| `invalid-doc-target`   | error    | A documentation target combines several ways of targeting, or uses one the format does not support. |
| `unknown-doc-target`   | error    | The operation, channel, message or JSON Pointer of a documentation target does not exist.           |
| `external-reference`   | warning  | A document refers to another file or URL. It is never fetched; embed what it names in the document. |
| `broken-reference`     | warning  | A document refers to a part of itself that does not exist.                                          |

## Phases

The phases of a flow (see the [producer guide](producer-guide.md#phases)); a phase ID used twice
in one flow is a `duplicate-id`. While one of these is found, the viewer shows no phases for that
flow.

| Code                 | Severity | Meaning and fix                                                                                                                                        |
| -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `unknown-phase-step` | error    | A phase starts with a step that its flow does not have.                                                                                                |
| `phase-order`        | warning  | The first phase does not start with the first step of the flow, or a phase does not start after the one before it, in the order the steps are written. |
