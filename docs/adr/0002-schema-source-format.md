---
status: superseded by 0022
date: 2026-10-11
---

# Author the dataset schema as JSON Schema in YAML

## Context and problem statement

The dataset format is published as a JSON Schema (draft 2020-12). It is the public
contract for tools in any language, and the TypeScript code needs matching types. Should
the schema be written directly as JSON Schema, or generated from a TypeScript-first
library?

## Considered options

- JSON Schema authored in YAML, with generated TypeScript types
- TypeBox 1.x (TypeScript-first), emitting JSON Schema

## Decision outcome

Chosen option: **JSON Schema authored in YAML**. A build step converts it to the
published JSON file, generates TypeScript types with json-schema-to-typescript and
compiles a standalone Ajv validator. All generated files are committed, and CI checks
that they are up to date.

The same subset (technology, documentation target, component, interaction) was written
both ways and compared:

| Aspect                                   | JSON Schema in YAML                                            | TypeBox 1.x                                                         |
| ---------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| Emitted schema                           | 2.2 KB, five named `$defs`                                     | 2.7 KB, every reference inlined (named definitions need extra work) |
| Errors for the same invalid sample (Ajv) | 4                                                              | 13 (unions of literals become `anyOf`)                              |
| Type safety                              | closed interfaces, literal unions; a misspelled property fails | equivalent, but literal unions need care to avoid `never`           |
| Standalone validator                     | no `require`, usable in the browser                            | same                                                                |
| Reviewing a change                       | the diff is the contract                                       | the contract is a generated artifact                                |
| Dependency risk                          | generator used at build time only                              | runtime-adjacent, ESM-only, single maintainer                       |

### Consequences

- Good, because the contract is readable and reviewable by people who do not use
  TypeScript, and YAML allows comments next to definitions.
- Good, because validation errors stay specific and the browser can use the precompiled
  validator without `unsafe-eval`.
- Bad, because there is a build step, and json-schema-to-typescript supports only part of
  draft 2020-12. The schema therefore sticks to a conservative keyword subset (no
  `unevaluatedProperties`, `$dynamicRef` or `prefixItems`).
- Neutral: extension properties (`x-*`) are removed before generating types, so the
  generated interfaces stay closed; extensions are read through a helper.
