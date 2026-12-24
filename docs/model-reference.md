# Model reference

DomainMap reads one model of the [Open Enterprise Context Model](https://github.com/oecm-org/open-enterprise-context-model)
(OECM), version 1.0 or 1.1. The OECM specification defines every member; this page says which of
them DomainMap reads, what each becomes in the views, and what it leaves out
([ADR 0022](adr/0022-oecm-as-the-input-format.md)). The [producer guide](producer-guide.md)
explains how to write a model that DomainMap shows well, and the [diagnostics](diagnostics.md)
list the checks.

The schemas DomainMap validates against are copied in
[packages/schema/spec](../packages/schema/spec/). A model shows the same in both versions. What 1.1
adds is checked and [not shown yet](#what-11-adds), and a model of 1.0 cannot use it
([ADR 0023](adr/0023-minor-versions-of-oecm.md)).

## The model

```yaml
oecm: '1.0' # quoted: YAML reads 1.0 as a number
namespace: wallet # optional
title: Wallet
components:
  ledger-service:
    name: Ledger service
```

- **One resolved document.** DomainMap reads a single JSON or YAML document. `models` (a list of
  other models) and `$include` or `$includeText` anywhere outside an `x-` member are reported as
  `unresolved-model`: resolve them first, for example with `oecm export --format oecm` of the
  [reference tooling](https://github.com/oecm-org/oecm-tools). Contract documents are embedded as `documents` with
  their `content`.
- **Both forms.** A model with a `namespace` has local keys (`ledger-service`), and its
  references may be local (`ledger-service`), qualified (`payments/ledger-service`) or at the
  root (`/ledger-service`). A model without one, such as the normalized form, has qualified keys
  (`wallet/ledger-service`). The views show qualified IDs where a model has them.
- **IDs.** An ID is unique across all collections, not only within its own. A former ID
  (`formerIds`) still resolves, with the warning `renamed-reference`.
- **Extensions.** Members whose names start with `x-` are allowed everywhere. DomainMap keeps
  them with the objects it reads and checks no reference inside them.

The model's `title` (else `name`) is the name the viewer shows. Its `id`, else a slug of that
name, else the `namespace`, is the ID under which saved views and the LikeC4 export are kept.
`description`, `revision`, `generatedAt` and `generator` are shown with it.

## Names

Everywhere, the name shown is `title`, else `name`, else the local part of the ID. `summary` is
the one sentence that says what a thing is for; `description` is the longer text.

## Collections

| Collection      | Read as                                                              |
| --------------- | -------------------------------------------------------------------- |
| `domains`       | domains, with `parent`                                               |
| `systems`       | systems; an external system without components becomes a component   |
| `components`    | components                                                           |
| `actors`        | components of kind `actor`                                           |
| `interfaces`    | not shown on their own: an interface stands for its `provider`       |
| `interactions`  | interactions between components                                      |
| `relationships` | relationships, such as `reads` and `writes`                          |
| `flows`         | flows with their steps and phases                                    |
| `environments`  | environments                                                         |
| `resources`     | deployment resources                                                 |
| `deployments`   | deployments, one for each component and resource                     |
| `logSources`    | log sources                                                          |
| `repositories`  | repositories                                                         |
| `sources`       | sources                                                              |
| `documents`     | documents, when they have `content`                                  |
| `dataStores`    | data stores                                                          |
| `tables`        | the entities of their store, with the structure the model gives them |
| `dataSnapshots` | snapshots of the structure of a store's tables                       |
| `terms`         | the glossary                                                         |
| `topics`        | the names of the topics of glossary terms                            |

The other collections are validated and not shown: `people` and `groups`; the contracts
(`types`, `operations`, `messages`, `channels` and `securitySchemes`); `views` and `styles`;
`glossaries`; and `formats`.

### What 1.1 adds

These members are read without an error, and the views do not show them yet: `aiResources`; the
`notes` and `translations` of glossaries, topics and terms, and the `memberOrder` of topics; the
`command` and `transport` of endpoints; the `tags` of relations between tables and of lineage steps;
and data views. An interaction with the `protocol` `mcp` is shown like any other.

## Systems and components

- **Domain.** A component's `domain`, else the `domain` of its system. The system is found
  through `system`, or through the `parent` chain to a component that has one.
- **Kind.** OECM kinds are shown as they are, with these named as DomainMap names them:
  `database` as `data-store`, `website` as `web-client`, `queue` and `topic` as `channel`. A
  component without a kind is `unknown`.
- **Lifecycle.** `deprecated` and `retired` are shown; every other value is shown as active.
- **Repositories.** `source.repository` and `repositories` together.
- **Technologies.** The first technology of each kind `language`, `runtime`, `framework` and
  `product` is shown in its place. The version shown is that of the product, else of the runtime,
  the language or the framework. Technologies of other kinds, or of none, are named together as
  the product. `library` technologies are left out.
- **Coverage, presence and sources.** `coverage` (`level` and `note`), `environments` and
  `exceptEnvironments`, and the sources that `citations` name.
- **Read as written.** `summary`, `description`, `responsibilities`, `aliases`, `codenames`,
  `infrastructureNames`, `peripheral`, `links` and `tags`.
- **External systems.** An external system that no component belongs to is shown as a component
  of kind `external-system`, with its own coverage, lifecycle and documentation. One that has
  components is shown as a system.
- **Actors.** Shown as components of kind `actor`. They need no domain and no contract.
- **Interfaces.** The documentation of an interface is shown with its provider.

## Interactions

- **Ends.** `source` and `target` name components, actors, external systems shown as components,
  or interfaces, which stand for their provider. An interaction with a system that is shown as a
  system at either end is not drawn, and neither are the flow steps that use it
  (`system-interaction`): name the component, or an interface of one. A phase that starts with
  such a step starts with its next step shown, and is left out when it has none.
- **Read.** `title` (else `name`, else `summary`) as its label, `description`, `protocol` (`https`
  is shown as `http`; none as `unknown`), `pattern` (none as `unknown`), `dataFlow` as its
  direction, `documentation`, `environments`, `exceptEnvironments`, `correlatesWith`,
  `dataAccess` and `tags`.
- **Left out.** `style`, `technologies` and `uses`.

## Documents

A document is shown when it has `content`: its `format` (OpenAPI, AsyncAPI, JSON Schema, Avro,
GraphQL, Protocol Buffers, Markdown; other formats as `other`), `formatVersion`, `version`,
`mediaType`, `description` and its first cited source. A document locator (`document`,
`operationId`, `method` and `path`, `channel` and `message`, `pointer`, `label`) that names a
document without content is left out.

## Flows

Steps are read with their `kind`: `interaction`, `action` (with `performer`), `choice`,
`parallel`, `wait`, `subflow` and `end`. A step without an `id` gets `step-1`, `step-2` and so on,
skipping IDs the flow already uses. `onFailure` paths are read, and a wait step's `onTimeout` is
shown as its failure path. Phases are read with `start` as their first step. `trigger`,
`environments` and `exceptEnvironments` are read for flows and steps.

## Deployment and operations

- **Environments.** `kind` is one of production, staging, test, development or other; another
  value is shown as other.
- **Resources.** `kind` (none as `other`), `provider`, `parent`, `environment`,
  `infrastructureNames`, `description` and `tags`.
- **Deployments.** A deployment names a `component`, or a `system`, which stands for each of its
  components. It is shown once for each component and resource, as `id` when there is one and
  `id~1`, `id~2` and so on when there are several. Its environment is `environment`, else that
  of the resource.
- **Log sources.** `platform` is shown as the log system, `storage` as its kind, `locations` as
  its names (else the log source's own name), `field` and the `value` of each writer. A writer's
  `subject` is a component, or a deployment, which stands for its component.

## Data

- **Stores.** `engine` (none as `unknown`), `engineVersion` and `description`. A store's
  component is its `provider` when that is a component; otherwise DomainMap shows a component of
  kind `data-store` for it, with the ID `<store>~component`, in the system that provides it.
- **Tables.** The tables of a store, whose `store` names it, are its entities, with `kind` (none
  as `table`), `schema` as their namespace and `description`.
- **Structure.** When tables give `columns`, keys, indexes or relations, the store shows a
  snapshot of origin **model** (`<store>~model`) with that structure. Each `dataSnapshots` entry
  is another snapshot: `expected` is shown as from migrations, `captured` as an export,
  `documented` as documentation and `inferred` as inferred. A snapshot's tables name their
  `table`, or match a table of the store by `name` and `schema`.
- **Keys and relations.** `primaryKey`, `uniqueKeys` and columns marked `unique` are keys. A
  relation is a foreign key unless it is `enforced: false`; then it is a relation of the model.
  A relation without `targetColumns` points to the primary key of its table.
- **Basis.** How a column or relation is known comes from a citation whose `about` names it, such
  as `/columns/2` on a table or `/tables/0/columns/2` on a snapshot.
- **Left out.** Enums, checks, lineage, records and the reliability of data.

## Knowledge and glossary

- **Sources.** `kind` (`repository` and `document`; others as other), `repository`, `revision`
  (shown as the commit), `version`, `path`, `document`, `url`, `capturedAt` and `description`.
- **Terms.** `definition` (else `summary`), `aliases` as synonyms, `about` as what they relate to,
  the names of their `topics`, `scope` and `level`.

## Not shown

These are validated and kept in the model, for other tools that read it: people, groups and
owners; interfaces as entities of their own, their endpoints and health checks; the contract
collections; instances; views and styles; glossaries; topics as entities; alternatives and reliability; and
the `parent` of a system.
