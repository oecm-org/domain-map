---
status: accepted
date: 2026-12-18
---

# OECM as the input format

## Context and problem statement

DomainMap has always read a format of its own, the dataset format, up to 0.9
([ADR 0002](0002-schema-source-format.md), [ADR 0003](0003-dataset-format-fundamentals.md)).
The Open Enterprise Context Model (OECM) describes the same things and more: domains, systems,
components, interfaces, interactions, flows, deployments, data stores and their tables,
contracts, a glossary, and where each fact comes from. It was designed so that what a DomainMap
dataset says can be said in OECM. Two formats for one description split the tools that write
them, and the authors of a model have to choose which one to keep.

Should DomainMap keep its own format, read both, or read OECM only? And how does it read OECM
without being tied to the tooling of another project?

## Decision drivers

- One description of a system that DomainMap and other tools read.
- DomainMap is a viewer. It reads a model that is built a certain way; it does not define or
  publish that model.
- No dependency on the packages or the tooling of OECM. The structure is a design, and its
  schemas are files.
- The views, the checks and the exports keep working as they do, without rewriting them.
- Diagnostics point at the place in the file the author wrote, not at an internal structure.
- The first load of the viewer stays under its budget, and the viewer keeps its policy of no
  code from strings.

## Considered options

1. Keep the dataset format and convert OECM into it with a separate tool.
2. Read both formats, the dataset format and OECM.
3. Read OECM only, through a reader that builds the structure the views already use.

## Decision outcome

Chosen option: 3.

- **Input.** DomainMap reads one OECM 1.0 model, as JSON or YAML, with `oecm: '1.0'`. Either the
  form an author writes, with a `namespace` and local keys, or the normalized form, with
  qualified keys. Contract documents are embedded as `documents` with their `content`.
  Includes (`$include`, `$includeText`) and lists of models (`models`) must be resolved before:
  DomainMap reports them as `unresolved-model`.
- **The dataset format is removed.** No release reads it, and none converts it. A file with
  `specVersion` is reported as `unsupported-version`, with a hint to write it in OECM. The
  examples are OECM models.
- **Schemas, copied.** The OECM schemas are copied into `packages/schema/spec/oecm-1.0`, with
  their origin and license recorded. The TypeScript types of the model are written by hand in
  `packages/schema/src/oecm.ts`. Precompiled Ajv standalone code validates against the schemas,
  so that the viewer needs no code from strings. Nothing is installed from OECM. The types and
  the schemas may later come from a library of their own; until then they live here.
- **Checks.** After the schemas, DomainMap runs the checks that the schemas cannot express:
  duplicate IDs across collections, references to entities that do not exist or are of the
  wrong type, references by a former ID (`renamed-reference`, a warning), former IDs that clash,
  the ends of `reads` and `writes` relationships, and containment cycles.
- **Reader.** `readModel` builds the view model, the structure the views, the rules and the
  exports read; its types are those of the dataset format, kept inside `packages/core`. The
  reader decides how OECM is shown:
  - A component inherits the domain of its system. An external system without components and an
    actor are shown as components, of kind `external-system` and `actor`.
  - An interface stands for the component that provides it. An interaction that names a system
    as an end is not drawn (`system-interaction`, a warning), and neither are the flow steps that
    use it.
  - A deployment of a system expands to its components. A data store whose provider is not a
    component gets a component of its own.
  - The structure of a table is shown as a snapshot of origin `model`, next to the data
    snapshots.
  - What the views have no place for is left out. [The model reference](../model-reference.md)
    lists what is read and what is not.
- **Positions.** The reader records, for every object it builds, where it comes from in the
  model. The rules run on the view model, and their diagnostics are mapped back to the members of
  the OECM model.
- **Viewer.** The compiled validator is about 66 kB compressed. It loads with the worker, or on
  the main thread when there is no worker, in a chunk of its own, not in the first load.
- **Generator.** The generator still builds a view model and writes it as OECM, so that the scale
  tests read the same input as everyone else.

### Consequences

- Good: one model, written once, opens in DomainMap and in any other tool that reads OECM.
- Good: the views, the rules and the exports did not change; only the reader is new.
- Good: no package of OECM is installed; updating the schemas is copying files.
- Bad: every dataset written in 0.9 has to be written again in OECM. There is no converter.
- Bad: what OECM says beyond the views, such as people, groups, owners, endpoints and checks, is
  read but not shown. It stays in the model for other tools.
- Neutral: the parts of a dataset ([ADR 0010](0010-a-dataset-in-parts.md)) and the `bundle`
  command are gone; a model in several files is resolved into one before DomainMap reads it, for example with the [reference tooling of OECM](https://github.com/oecm-org/oecm-tools).
- Neutral: a later version of OECM needs its schemas copied and, where it changes members, the
  reader updated. [ADR 0023](0023-minor-versions-of-oecm.md) does so for 1.1.
