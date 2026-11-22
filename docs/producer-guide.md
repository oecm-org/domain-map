# Producer guide

This guide explains how to describe a software system as a DomainMap dataset, by hand or with
a tool: how to go about it, how to model common situations, and what the viewer does with each
part. Four other pages complete it:

- the [dataset reference](dataset-reference.md) lists every object and field, generated from
  the [schema](../packages/schema/spec/0.9/dataset.schema.yaml), which is the authoritative
  definition;
- the [diagnostics](diagnostics.md) explain every problem the validator reports;
- the [agent guide](agent-guide.md) describes how an AI agent writes a dataset from a system's
  repositories and updates it from the commits that changed since;
- the examples show the format in use: the [minimal example](../examples/minimal/), the
  [feature tour](../examples/feature-tour/src/feature-tour.source.yaml), a small bookshop that
  uses every part of the format, and the [demo](../examples/demo/src/wallet.source.yaml), a
  wallet that runs half in a cloud account and half in a data center.

## Principles

- **Record what is known, and how well.** A dataset describes the components, interactions
  and data that someone found, not a guaranteed complete inventory. Say how well each component
  is known instead of guessing silently: covered when its own code was read, partially covered
  when it is known from elsewhere, uncovered when it is only known to exist. Name the sources,
  with the date they were read and, for a repository, the commit.
- **One fact in one place.** A component is described once, and everything else points at it
  by ID. Viewers derive the rest: the traffic between domains, who uses a table, which flows
  touch a component.
- **The technical system, not the organization.** A dataset describes components, how they
  communicate, their data, their contracts and where they run. Teams, people and the structure
  of the company are out of scope: there is no field for them, and the views never group by
  them. Domains group components by the business capability they serve.
- **Names for people, IDs for links.** Every object has a human-readable `name` and a stable
  `id`. Names can change; IDs never do.
- **Self-contained and private.** A dataset is one file that carries its contract documents.
  Viewers never fetch anything it points to, and the tools never send it anywhere. Keep secrets
  out of it altogether (see [privacy](#privacy)).

## Documenting a system step by step

Work in rounds. A first round of components and interactions is already useful; each later
round adds contracts, data, deployment, flows and coverage. Validate after every round and
look at the result in the viewer: gaps are easier to see in a drawing than in a file.

1. **Set the frame.** Fill in `dataset` (an `id`, a `name`, what the dataset covers in
   `description`), the `environments` the system runs in, and the business `domains` you will
   group components by. Two to eight domains are a good start; nest them with `parentId` when
   a domain is large.
2. **List the components.** Go through the code repositories, the deployment configuration, the
   API gateway routes, the message broker's topics and queues, the databases and the outside
   services the system calls. Each of them is a [component](#components), with a `kind`, a
   one-sentence `purpose`, its `technology` and its `domainId`. Record the repositories too and
   link them with `repositoryIds`. Note every other name people use in `aliases` and
   `codenames`, so that search finds the component by any of them.
3. **Record the interactions.** For each component, find what it calls, publishes and consumes:
   HTTP and gRPC clients, message producers and listeners, database access, file transfers,
   scheduled exports. Record one [interaction](#interactions) per operation or message, from
   the caller or producer to the callee or channel, with its `protocol` and `pattern`. Use
   `unknown` for what you cannot tell yet.
4. **Embed the contracts.** Add the OpenAPI, AsyncAPI, protobuf and other contract
   [documents](#documents) the components offer, and point at them: `documentation` on the
   component that offers an API, `targets` on each interaction that uses an operation or a
   message.
5. **Describe the data.** For each database, list its tables or collections as
   [data entities](#data-stores), with their business meaning, and add the structure as each
   source knows it: the migrations in the repository, an export of a running database, the
   documentation. Then say on each database interaction which tables it reads or writes.
6. **Say where things run.** Build the tree of [deployment resources](#deployment) (cloud
   accounts, regions, networks, clusters, namespaces, data centers, hosts, managed services)
   and record a deployment for each component in each environment it runs in.
7. **Tell the business flows.** Write the important scenarios as [flows](#flows): a customer
   signs up, money is added, a refund is made. Each step uses a recorded interaction or
   describes work inside one component; decisions, parallel work, waits and subflows have
   their own step types.
8. **Say how well each component is known.** Give every component its
   [coverage](#coverage-and-sources) and list the sources you read (repositories at a commit,
   documents, anything else), each with the date it was read.
9. **Check and look.** Run the validator, fix every error, read every warning, and open the
   dataset in the viewer. The inventory lists what is only partially covered or uncovered
   and every source with its age; the diagnostics page lists what the validator found.

## The dataset file

A dataset is one JSON or YAML file. The smallest useful dataset looks like this:

```yaml
specVersion: '0.9'
dataset:
  id: minimal-example
  name: Minimal example
components:
  - { id: web-app, name: Web app, kind: web-client }
  - { id: orders-api, name: Orders API, kind: service }
interactions:
  - id: web-app-creates-order
    sourceId: web-app
    targetId: orders-api
    protocol: http
    pattern: request-response
```

Quote the version in YAML: `specVersion: 0.1` would be read as a number. YAML is easier to
write and review by hand; JSON is easier to generate.

Check a dataset with the command-line tool, after `npm install` in this repository:

```sh
npx domain-map validate my-system.dataset.yaml
```

Problems are reported as `file:line:column` with a stable code. `--strict` also fails on
warnings, `--format json` gives machine-readable output, and `--previous old.yaml` warns about
IDs that disappeared since an earlier revision.

Editors that understand JSON Schema complete and explain the fields as you type when they know
the schema. Point them at
[packages/schema/spec/0.9/dataset.schema.json](../packages/schema/spec/0.9/dataset.schema.json):
in a JSON file with a `$schema` field at the top, in a YAML file in Visual Studio Code (with the
YAML extension) with a first line `# yaml-language-server: $schema=<path to the schema>`, or in
the editor's settings for `*.dataset.yaml` files. DomainMap tools never fetch the `$schema`
URL.

## A dataset in parts

A system that spans several repositories can be described in parts: each project describes
itself in a part, and one main source lists the parts and holds what they share. The bundler
joins them into one dataset, which is what the viewer opens. The parts can live wherever suits
you: in folders next to the main source, or each in its own project's repository, checked out
beside the repository of the main source.

The main source is a dataset source with a `parts` list. Each entry is a file, or a directory
whose `.yaml`, `.yml` and `.json` files are read in name order, named relative to the main
source:

```yaml
specVersion: '0.9'
dataset:
  id: shop
  name: Shop
parts:
  - ../orders-service/domainmap.yaml # in the orders service's repository
  - parts/ # every file in this folder
domains:
  - { id: sales, name: Sales }
environments:
  - { id: production, name: Production, kind: production }
```

A part has a `part` header instead of a dataset header, names the same `specVersion`, and holds
collections only:

```yaml
specVersion: '0.9'
part:
  name: Orders service
  revision: 3f2a9c1 # optional: the commit or date it describes; also description, generatedAt
components:
  - { id: orders-api, name: Orders API, kind: service, domainId: sales }
documents:
  - { id: orders-openapi, name: Orders API, format: openapi, contentFile: openapi.yaml }
```

What usually goes where:

| Main source                                              | Each part                                                        |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| The dataset header and the list of parts                 | Its components, with their technology and repositories           |
| Domains, environments, the glossary                      | The interactions its components start                            |
| Shared deployment resources: accounts, regions, clusters | The contracts it offers, with `contentFile` beside the part      |
| Flows that cross projects, sources used by several parts | Its data stores, its deployments, the sources about its own code |

The collections are joined in the order of the main source and then the parts, and the result
is checked as one dataset. IDs must be unique across all parts; a duplicate is reported in the
part that repeats it, with the first use in the other. Every problem is reported in the file
and line it comes from.

```sh
npx domain-map validate ../orders-service/domainmap.yaml  # one part on its own
npx domain-map validate shop.source.yaml                   # everything together
npx domain-map bundle shop.source.yaml --output shop.dataset.yaml
```

A part checked on its own reports references to objects it does not hold, such as a domain of
the main source or a component of another part, as warnings (`reference-in-other-part`); a
project's own pipeline can run that check. The whole dataset is checked when the main source is
validated or bundled. The bundled dataset lists its parts with their name and revision in
`dataset.x-parts`, so that readers can tell which state of each project it shows.

Content files stay next to the part that names them: a `contentFile` is read relative to its
part and may not leave the part's directory. Paths in `parts` may go up (`../`) but must be
relative, so that the main source works on every machine. Nothing is ever fetched from the
network: a part in another repository is read from a checkout of that repository.
[examples/parts](../examples/parts/) has a complete example.

### Ways to split a dataset

DomainMap does not prescribe how a dataset is split; it checks every layout the same way. Choose
what suits the people and tools that write and update it:

- **One file**, when one person or one tool writes the whole description.
- **Parts**, one per repository as in the table above, or grouped otherwise: by domain, by a set
  of services, or one deployable of a large repository each. Several parts can describe one
  repository, as long as each object is in one of them.
- **Where the parts live:** beside the main source, or each in its own project's repository,
  checked out next to the main source.

What several parts use, such as a broker, a topic or an outside system, can be in either place:

- **In the main source.** The grocery demo keeps its event bus and its topic there, and every
  part refers to them.
- **In the part of the repository that declares it**, such as the service whose configuration
  creates the topic. [examples/parts](../examples/parts/) keeps its event bus in the main source
  and its topic with the orders service, which publishes to it; the stock service, which reads
  it, only refers to it. When the dataset is updated repository by repository, from the commits
  since each part's `revision`, a change to the topic is then found where it is declared.

Whatever the layout, the same checks apply. Each part can be checked on its own, with references
to other parts as warnings, and the main source checks the whole. Which part holds an object does
not change the assembled dataset: an object can move from one part to another, or between the
main source and a part, and keeps its ID, so links, saved views and `--previous` comparisons keep
working.

A few situations to watch for in any layout:

- **The same object in two parts.** IDs are unique across all parts, so the second copy is
  reported as `duplicate-id` in the part that repeats it. Describe it once and refer to it
  elsewhere.
- **The same thing under two IDs.** When two parts describe one topic under different IDs, the
  validator cannot tell that they are the same, and the map shows two topics. IDs derived from
  natural keys, such as the topic's name, keep this from happening.
- **A reference to a project not described yet.** The whole dataset reports it as an unknown
  reference until that project's part exists. A placeholder component in that part, with
  `coverage: uncovered` and what is known in `coverageNote`, keeps the dataset valid meanwhile.
- **One repository in several parts.** Record the repository, and its source at a commit, in one
  of them; the others refer to them by ID.

## Identifiers

Every object in the top-level sections has an `id`, and so do data entities, data snapshots and
flow steps. IDs:

- use lowercase ASCII letters and digits separated by single hyphens (`orders-api`), at most
  100 characters;
- are unique across the whole dataset, whatever the kind of object; flow step IDs only need to
  be unique within their flow;
- never change once published, because links, saved views and comparisons rely on them.

Derive IDs from stable natural keys: the service name, the repository and path, the table's
schema and name. Tools that generate datasets must never derive them from random values or the
order of a run. A convention that reads well is a name with a suffix for the kind where names
would collide: `orders-api`, `orders-db`, `orders-table`, `orders-topic`.

When something must be renamed, keep the old ID in `formerIds` of the renamed object, so that
old links and saved views still find it. `domain-map validate new.yaml --previous old.yaml`
warns about IDs that disappeared without such an entry.

References are always explicit fields such as `componentId` or `sourceId`, and the validator
checks that each one points at an existing object of the right kind.

## Writing it the same way every time

Datasets of real systems are written by people and by AI agents, often several over time. The
views compare, group and search what they find, so the same thing must be written the same way
everywhere. These conventions are what a reader, and the views, can rely on.

### Names and sentences

| Field                           | Convention                                                                                                           | Example                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Domain `name`                   | The business capability, a short noun phrase in sentence case                                                        | Payments, Customer accounts                 |
| Component `name`                | The name people use, in sentence case, without technical prefixes or suffixes, environment or version                | Transfer service, Order database, Web shop  |
| Component `purpose`             | One sentence, starting with a verb in the third person, ending with a full stop                                      | Keeps each customer's wallets and balances. |
| Interaction `name` of a request | What it asks for, as a verb phrase in sentence case; not the operation ID, which goes in `targets`                   | Reserve stock, Charge card                  |
| Interaction `name` of a message | The event it carries, the same on both sides of the channel                                                          | Order placed                                |
| Flow `name`                     | What happens, a phrase in sentence case starting with a verb                                                         | Add money from a card                       |
| Flow `trigger`                  | What starts it, one sentence                                                                                         | The customer confirms a top-up.             |
| Step `description`              | What happens, one sentence in business terms and the present tense                                                   | The provider reports the result.            |
| Choice `condition`              | When the branch runs, a short statement                                                                              | Approved, Rejected by risk rules            |
| Phase `name`                    | The stage, a short noun phrase                                                                                       | Payment initiation                          |
| IDs                             | From natural keys, lowercase with hyphens, a kind suffix where names would collide (see [identifiers](#identifiers)) | `orders-api`, `orders-db`, `orders-topic`   |

### The kind of a component

| It is                                                  | `kind`                                   |
| ------------------------------------------------------ | ---------------------------------------- |
| What users run: a web front end, a mobile app          | `web-client`, `mobile-client`            |
| A backend that runs all the time and answers calls     | `service`                                |
| Serverless code that runs per event or request         | `function`                               |
| Code that runs on a schedule or by hand, then stops    | `job`                                    |
| A layer that routes calls from clients to services     | `gateway`                                |
| A database, a file or object store that keeps data     | `data-store`                             |
| A store that keeps copies to answer faster             | `cache`                                  |
| The message broker itself                              | `broker`                                 |
| A topic or queue inside a broker                       | `channel`, with the broker as `parentId` |
| A system that someone else runs: a provider, a partner | `external-system`                        |
| Shared code that is not deployed on its own            | `library`                                |
| Known to exist, but what it is cannot be told yet      | `unknown`, with `coverage: uncovered`    |

A managed cloud service is the kind of what the system uses it as: a managed database is a
`data-store`, a managed queue a `channel`. Where it runs is a deployment resource.

### Domains

Every component that serves one business capability has a `domainId`: services, clients,
functions, jobs, gateways, data stores and caches. Leave it out only for:

- a broker, and a channel that components of several domains use; a channel used within one
  domain belongs to it;
- an external system;
- a dependency that is not identified yet (`unknown`).

The views group the components without a domain together, so nothing else should be there. The
validator warns about any other component without a domain (`missing-domain`).

### Interactions

- **One interaction per operation and caller.** A client that calls three operations of an API
  has three interactions; two clients that call the same operation have one each.
- **`targets` on every hop.** Whenever a document describes the operation or the message, every
  interaction that uses it points at it: from a client and from the gateway it goes through,
  from a producer to the channel and from the channel to each consumer. Who calls or receives an
  operation is read from these targets, and is incomplete where one is missing. The validator
  warns where it can tell (`missing-targets`): on one side of a channel whose other side names
  the message, and on a call to a component that documents its API.
- **No interaction for an answer.** A `request-response` interaction covers the answer; a flow
  step shows it with `leg: response`. A callback is its own interaction, with
  `pattern: callback` and `correlatesWith` pointing at the request.
- **Through a channel, never around it.** A producer and a consumer are linked through the
  channel only; the views derive the connection between them.

### Flows

- Each step uses a recorded interaction or is an action inside one component; record a missing
  interaction first.
- A business decision is a `choice`, with a branch per outcome. A technical failure, after the
  `retry` that is tried, is the `onFailure` of its step, not a choice.
- Waiting for something from outside, such as a callback, is a `wait` with its `timeout`; what
  happens when it does not come is its `onFailure`.
- Steps that several flows share become a flow of their own, run as a `subflow`.
- Every branch and failure path that ends the scenario ends with an `end` step and its
  `outcome`.
- A flow of more than about ten steps gets three to seven [phases](#phases); the validator notes
  one without them (`flow-without-phases`).

### Glossary

The glossary explains the words of names and flows to a reader who does not know them yet, and
can be learned from: the viewer filters it and downloads it as flashcards or a quiz.

- `term` as people say it, in sentence case unless it is an abbreviation; `definition` in one or
  two plain sentences of what it means here, not how a system implements it; other spellings and
  abbreviations as `synonyms`.
- `relatedIds` names what the term is about: the components, systems, domains, flows, tables or
  contracts. The viewer rolls a component up to its system and domain, so name the most specific
  object.
- `topics` are the subject areas, one or two per term, such as "Payments" or "Accounting". Reuse
  the same few topics across the glossary, spelled exactly the same; a topic is not a domain
  name by rule, though it is often close to one.
- `scope` says who uses the term with this meaning:

  | Scope      | When                                                                                       | Example                             |
  | ---------- | ------------------------------------------------------------------------------------------ | ----------------------------------- |
  | `common`   | Everyone uses it so, in everyday language                                                  | Wallet, Order, Refund               |
  | `industry` | The trade or profession uses it so, in any company of it; standards and textbooks name it  | Chargeback, Idempotency key, SKU    |
  | `company`  | Only this organisation: its own jargon, nicknames of systems, product names, abbreviations | A system's team nickname, Risk hold |

  When a term is a common or industry word with a meaning of its own here, it is `company`, and
  the definition says how it differs.

- `level` says how much prior knowledge the term takes, for someone new to the organisation:

  | Level          | Who knows it already               |
  | -------------- | ---------------------------------- |
  | `basic`        | Anyone; general knowledge          |
  | `intermediate` | Anyone who works in business or IT |
  | `advanced`     | People who work in this field      |
  | `expert`       | Specialists of a narrow area       |

  Scope and level are separate: a company nickname can be `basic` once explained, and an
  industry term can be `expert`.

## Sections

| Section               | Contains                                                                |
| --------------------- | ----------------------------------------------------------------------- |
| `dataset`             | ID, name, description, revision, generation time, generator             |
| `glossary`            | Business terms and the objects they relate to                           |
| `domains`             | Business domains, optionally nested with `parentId`                     |
| `environments`        | Production, staging and other environments                              |
| `repositories`        | Source repositories; one repository can hold several components         |
| `systems`             | Components built and run together, such as an application's parts       |
| `components`          | Services, clients, functions, jobs, data stores, brokers, channels, ... |
| `deploymentResources` | Where things run: accounts, regions, clusters, namespaces, VMs, ...     |
| `deployments`         | Which component runs on which resource in which environment             |
| `interactions`        | Communication: one use of one operation or message                      |
| `relationships`       | Everything that is not communication, such as ownership                 |
| `flows`               | Business scenarios as steps                                             |
| `documents`           | Embedded contract documents: OpenAPI, AsyncAPI, JSON Schema, ...        |
| `dataStores`          | Tables or collections, and their structure as known from each source    |
| `sources`             | Where facts come from: repositories at a commit, documents, the rest    |

All sections except `specVersion` and `dataset` are optional, and their order does not matter.

## Components

A component is anything that can be addressed in an architecture: a web or mobile client, a
service, a serverless function, a scheduled job, a gateway, a database, a cache, a broker, a
queue or topic, an external system. Viewers label components with four things, so fill them in
carefully:

- `name`: a human-readable name, not a code name;
- `purpose`: one sentence about what the component is for;
- `kind`: one of the known values in [the kind of a component](#the-kind-of-a-component); other
  values are allowed and shown as given, but the known ones get their own shape and icon;
- `technology`: `language`, `runtime`, `framework`, `product` and `version`. A database shows
  its engine as `product`; a function shows its `language` and `runtime`.

```yaml
components:
  - id: orders-api
    name: Orders API
    kind: service
    purpose: Takes and tracks book orders.
    description: Validates orders, reserves stock and starts the payment.
    responsibilities: [Validate orders, Reserve stock, Start payment]
    technology: { language: Kotlin, runtime: JVM 21, framework: Spring Boot }
    domainId: sales
    repositoryIds: [orders-repo]
    aliases: [order service]
    codenames: [falcon]
    infrastructureIds: [orders-api-prod]
    documentation:
      - { documentId: orders-openapi }
```

A component is something that runs or keeps data on its own: its own process, function, job,
database, queue or outside system. Modules, packages and layers inside one process are not
components; write them into the component's `responsibilities` or description. Several
components built and released together, such as the API, the worker and the database of one
application, belong to a [system](#systems) (`systemId`). `parentId` places a component inside
another that runs it, such as a queue or topic inside its broker. Keep other names in their own
searchable fields: `aliases`, `codenames`, `repositoryIds` and `infrastructureIds`.

A dependency that is known to exist but could not be identified is still a component, with
`coverage: uncovered` and what is known in `coverageNote`, such as a host name pattern. This is
different from a reference to an ID that does not exist, which is an error.

`lifecycle` says whether a component is in use: `active`, the default, which you leave out;
`deprecated` when it still runs but is being replaced or phased out; `retired` when it no longer
runs but stays in the dataset, such as a legacy project whose code was mapped after it was shut
down. Keep the interactions of a retired component as they were, for its history.

`peripheral: true` marks a component that supports the system without being part of its
architecture: a web analytics vendor that counts visits, a metrics or reporting job that only
watches. It is a fact about the component, not a wish about a picture: write it when a picture of
how the system works would miss nothing without it.

`environmentIds` or `exceptEnvironmentIds` say in which environments a component exists, when
not in all of them, such as a sandbox that only staging uses (see [environments](#environments)).

Viewers leave retired and peripheral components off the map of the system unless asked, and show
them wherever they take part, such as on their own page or in a flow.

```yaml
components:
  - id: classic-shop
    name: Classic shop
    kind: service
    purpose: Sold the products before the new storefront took over.
    lifecycle: retired
  - id: web-analytics
    name: Web analytics
    kind: external-system
    purpose: Counts visits and sales for the marketing team.
    peripheral: true
```

## Systems

A system groups the components that work together to provide one capability and are usually
built and released together, such as an application made of an API, a worker and its database.
It is the software system of the C4 model and the system of Backstage's catalog. A system does
not run on its own: its components do, and their interactions are recorded on them, never on the
system. The viewer draws a system as a frame around its components on the map, selects it as a
whole, and gives it a page that counts its interactions with the rest once each.

```yaml
systems:
  - id: orders
    name: Orders
    purpose: Takes orders and hands them to fulfilment.
    domainId: sales
    repositoryIds: [orders-repo]
components:
  - { id: orders-api, name: Orders API, kind: service, domainId: sales, systemId: orders }
  - { id: orders-worker, name: Orders worker, kind: job, domainId: sales, systemId: orders }
  - { id: orders-db, name: Orders database, kind: data-store, domainId: sales, systemId: orders }
```

- Make a system when the material shows several components that belong together as one
  application or project: one repository with several deployable units, one product name for an
  API and its workers, one release for all of them. A component on its own needs no system.
- A system and its components serve one domain: give each component the system's `domainId`.
  The validator warns with `system-domain-mismatch` otherwise, and with `empty-system` about a
  system that no component names.
- A component belongs to one system at most. Systems do not nest; a larger grouping is a domain.
- What several systems share, such as a broker or a database, stays outside every system.

## Interactions

An interaction records one known use of one operation or message between two components. A
client that calls five endpoints of an API has five interactions; viewers group them into one
line between the two components and expand it on request.

The arrow always points the way the request or message travels:

- request-response: from the caller to the callee, even though the answer comes back;
- messaging: from the producer to the channel, and from the channel to the consumer. Model
  queues and topics as components of kind `channel`, with the broker as their `parentId`.
  Viewers then show a producer-to-consumer connection "via" the channel, derived from the two
  recorded interactions.

Every interaction states `protocol` and `pattern`. Use `unknown` rather than leaving facts
out:

- `protocol`: lowercase application protocol such as `http`, `grpc`, `websocket`, `amqp`,
  `kafka`, `mqtt`, `sql`, `smtp`, `sftp`, `file` or `unknown`; product names belong in the
  component's technology, not here;
- `pattern`: `request-response`, `one-way`, `publish-subscribe`, `point-to-point`,
  `streaming`, `batch`, `polling`, `callback` or `unknown`;
- `direction`: `source-to-target` (the default), `bidirectional` or `unknown`.

Further fields:

- `name`: a short label such as the operation or message name, shown on the line;
- `targets` points at the operations or messages used (see
  [documentation targets](#documentation-targets));
- `environmentIds` or `exceptEnvironmentIds` say where the interaction exists, when not in every
  environment (see [environments](#environments));
- `correlatesWith` links a callback or reply to the interaction it answers;
- `dataAccess` lists the tables or collections read or written.

```yaml
interactions:
  - id: orders-api-reserves-stock
    sourceId: orders-api
    targetId: stock-api
    name: Reserve stock
    protocol: http
    pattern: request-response
    targets:
      - { documentId: stock-openapi, operationId: reserveStock }
  - id: orders-api-publishes-order-placed
    sourceId: orders-api
    targetId: order-events
    name: Order placed
    protocol: kafka
    pattern: publish-subscribe
    targets:
      - { documentId: order-events-asyncapi, channel: orderEvents, message: orderPlaced }
  - id: fulfilment-consumes-order-placed
    sourceId: order-events
    targetId: fulfilment-worker
    name: Order placed
    protocol: kafka
    pattern: publish-subscribe
    targets:
      - { documentId: order-events-asyncapi, channel: orderEvents, message: orderPlaced }
  - id: orders-api-stores-orders
    sourceId: orders-api
    targetId: orders-db
    name: Store orders
    protocol: sql
    pattern: request-response
    dataAccess:
      - { entityId: orders-table, mode: read-write }
```

Where a component runs, who owns what and which component replaces another are not
interactions; record them as `deployments` and `relationships` (`owns`, `depends-on`,
`replaces`, `related-to`). The other way round, a call or a message is always an interaction,
never only a `depends-on` relationship or a sentence in a description: the map draws lines for
interactions only, and the validator warns with `isolated-component` about a component that takes
part in none.

## Documents

Contract documents are embedded unchanged, as text, in `content`. Supported formats are
`openapi`, `asyncapi`, `json-schema`, `avro`, `graphql`, `protobuf`, `markdown` and `other`.
Only references inside the same document (`#/...`) are resolved; external references are
reported and never fetched, so bundle them into the document when you produce the dataset.

For real systems, keep the contracts in their own files and write a dataset source whose
documents use `contentFile` with a path relative to the source. The bundler produces the
self-contained dataset:

```yaml
documents:
  - id: orders-openapi
    name: Orders API
    format: openapi
    formatVersion: 3.1.0
    contentFile: contracts/orders.openapi.yaml
```

```sh
npx domain-map bundle my-system.source.yaml --output my-system.dataset.yaml
```

Keep the source and its contract files under version control and treat the bundled dataset as
a build output.

### Documentation targets

`documentation` on components and `targets` on interactions point at a document, or at one
part of it. Use at most one way of targeting:

| Field                          | Formats            | Points at                         |
| ------------------------------ | ------------------ | --------------------------------- |
| (none)                         | all                | the whole document                |
| `operationId`                  | OpenAPI, AsyncAPI  | an operation                      |
| `method` and `path`            | OpenAPI            | an operation by HTTP method, path |
| `channel` (optional `message`) | AsyncAPI           | a channel or one of its messages  |
| `pointer`                      | structured formats | any fragment, by JSON Pointer     |

The validator checks that the operation, channel, message or fragment exists.

`label` names the target for readers. In formats without these locators, such as protobuf
or Markdown, it is the only way to name the place, for example `ReserveFunds` for a gRPC
method; viewers show it and may use it to find that place in the document.

## Data stores

A data store describes the data of a component of kind `data-store`. Its `entities` (tables,
views, collections, ...) have stable IDs, a `namespace` such as the schema, and a business
`description`; they are what interactions refer to in `dataAccess`. The structure lives in
`snapshots`, one per source:

- `migrations`: the state the repository's migrations are expected to produce;
- `export`: the state of an environment (`environmentId`) at `capturedAt`;
- `documentation` and `inferred` for other sources.

Each snapshot lists `structures`, one per entity it describes, with `fields`, `keys`
(primary, unique and foreign), `indexes` and `relations`. A relation is a link that no key
enforces, such as an ID kept in another database; give it a `cardinality` and a `basis`.
Fields and relations can state their own `basis` (`documented`, `declared`, `observed`,
`inferred`, `asserted`).

```yaml
dataStores:
  - id: orders-store
    componentId: orders-db
    engine: postgresql
    engineVersion: '16'
    entities:
      - id: orders-table
        name: orders
        namespace: sales
        kind: table
        description: One row per order, with its state.
    snapshots:
      - id: orders-store-migrations
        origin: migrations
        sourceId: orders-repo-at-release
        structures:
          - entityId: orders-table
            fields:
              - { name: order_id, type: uuid, nullable: false }
              - { name: customer_id, type: uuid, nullable: false }
              - { name: state, type: text, nullable: false, description: 'placed, paid or shipped' }
            keys:
              - { kind: primary, fields: [order_id] }
            indexes:
              - { name: orders_by_customer, fields: [customer_id] }
            relations:
              - fields: [customer_id]
                references: { entityId: customers-table, fields: [customer_id] }
                cardinality: many-to-one
                basis: inferred
                description: Customers live in the accounts database.
```

Snapshots are never merged: viewers show where they differ, for example a field that the
migrations add but the production export lacks. A snapshot that leaves out `fields` for an
entity says nothing about them, which viewers show as unknown rather than missing. To capture a
running database, export its catalog (for PostgreSQL, `information_schema.columns`, the
constraints and `pg_indexes`) and convert it into a snapshot of origin `export`; take only the
structure, never the data.

## Deployment

Deployment resources nest with `parentId`, so a cloud account can contain regions, a region
networks and clusters, and a cluster namespaces; a data center can contain hosts and VMs.
Known kinds are `cloud-account`, `region`, `network`, `datacenter`, `cluster`, `namespace`,
`workload`, `function`, `vm`, `host`, `managed-database`, `managed-queue`, `bucket` and
`other`. `provider` says who operates a resource (for example `aws` or `on-premise`). A
deployment connects a component, a resource and optionally an environment:

```yaml
deploymentResources:
  - { id: shop-account, name: Shop account, kind: cloud-account, provider: aws }
  - { id: shop-region, name: eu-west-1, kind: region, provider: aws, parentId: shop-account }
  - { id: shop-cluster, name: Shop cluster, kind: cluster, provider: aws, parentId: shop-region }
  - { id: shop-namespace, name: shop, kind: namespace, provider: aws, parentId: shop-cluster }
  - { id: warehouse-dc, name: Warehouse data center, kind: datacenter, provider: on-premise }
  - { id: stock-host, name: stock-01, kind: host, provider: on-premise, parentId: warehouse-dc }
deployments:
  - id: orders-api-in-production
    componentId: orders-api
    resourceId: shop-namespace
    environmentId: production
  - id: stock-api-in-production
    componentId: stock-api
    resourceId: stock-host
    environmentId: production
```

Deploy each component to the deepest resource you know, once per environment, with the
`version` that runs there when the deployment names it. A deployment without `environmentId`
applies to every environment. A component without any deployment, such
as a topic whose broker is not described, has no recorded place; record one when you know
where it runs. External systems run outside and need none.

The deployment views read a few things from these fields, so it pays to set them consistently:

- **The place.** A component runs on-premise when the outermost resource above it has
  `provider: on-premise`, and in the cloud for any other provider. Set `provider` on the
  outermost resource at least; the views do not guess it from names. The cards of the map say
  it in their corner.
- **The hosting.** The kind of the resource a component is deployed to says how it is hosted:
  `bucket`, `managed-gateway`, `function`, `managed-database` and `managed-queue` are managed
  services, `vm` and `host` machines, and every other kind a cluster or container platform.
  Deploy to the namespace or the function, not to the account, when you know it.
- **The environment of a resource.** A resource belongs to the environment it names, or the one
  its nearest parent names; without either it is shared by every environment, like an account
  or a data center. Give a cluster of one environment its `environmentId`, and its namespaces
  follow.
- **Links between places.** A resource of kind `network` with nothing deployed to it and
  nothing inside it, such as a site-to-site VPN, is drawn as a link between the places.
- **Components without a place.** A component without any deployment, such as a channel, takes
  part in an environment when a placed component calls it or is called by it there; the views
  show it under "no recorded place" instead of guessing.

## Logs

When something goes wrong, the reader needs to know where a component's logs can be read. A log
source is a place in a log system that components write to: an Elasticsearch index, index
pattern, data stream or Kibana data view, a Loki stream, a CloudWatch log group. Record it once,
with every component that writes to it and the name it has in each environment:

```yaml
logSources:
  - id: shop-logs
    system: elasticsearch
    kind: data-stream
    field: service.name
    writers:
      - { componentId: orders-api, value: orders-api }
      - { componentId: stock-api, value: stock-api }
    names:
      - name: logs-shop-production
        environmentIds: [production]
        url: https://kibana.example.com/app/discover#/view/shop-production
      - name: logs-shop-nonprod
        exceptEnvironmentIds: [production]
    description: Application logs of the shop services, kept for 30 days.
```

- **`system` and `kind`** say what to open: known systems are `elasticsearch`, `opensearch`,
  `loki`, `cloudwatch`, `splunk` and `other`; known kinds `index`, `index-pattern`,
  `data-stream`, `data-view`, `log-group`, `stream` and `other`.
- **`field` and each writer's `value`** say how one component's lines are found when several
  share the place, such as `service.name: orders-api`. Leave both out when a component has a
  place of its own.
- **`names`** say what the place is called where: a name without environments applies to every
  environment, `environmentIds` to those named and `exceptEnvironmentIds` to all others, as
  elsewhere in the format. One name for several environments needs one entry, not one per
  environment.
- **`url`** links a name to where it is read, such as a Discover view; it opens only when
  clicked. The viewer never queries a log system.

Record what the configuration says: the service name a logging library or agent sets (such as
`OTEL_SERVICE_NAME` or the `service.name` resource attribute of OpenTelemetry), and the index,
data stream or log group a shipper writes to (such as the output of Filebeat, Fluent Bit or a
Logback appender). Index and data stream names can tell an outsider about the organization's
infrastructure; keep them in private datasets only.

## Environments

The `environments` list names where the system runs, such as production and staging. Most of
the system exists in each of them; say so only for what does not. Components, interactions,
flows and every kind of flow step take one of two fields:

- `environmentIds`: exists only in these, such as a payment sandbox that only staging calls;
- `exceptEnvironmentIds`: exists in every environment but these, such as an analytics service
  that staging does without.

Missing both means every environment. Pick the shorter list: `environmentIds: [production]` for
what only production has, `exceptEnvironmentIds: [staging]` for what all but staging have, so
that a new environment gets it without another edit. Never give both; the validator reports
`conflicting-environments`.

```yaml
components:
  - {
      id: payment-provider,
      name: Payment provider,
      kind: external-system,
      environmentIds: [production],
    }
  - { id: payment-sandbox, name: Payment sandbox, kind: external-system, environmentIds: [staging] }
  - id: analytics
    name: Analytics
    kind: external-system
    peripheral: true
    exceptEnvironmentIds: [staging]
flows:
  - id: top-up
    name: Add money from a card
    steps:
      - {
          type: interaction,
          id: charge-sandbox,
          interactionId: transfer-charges-sandbox,
          environmentIds: [staging],
        }
      - {
          type: interaction,
          id: charge-card,
          interactionId: transfer-charges-card,
          environmentIds: [production],
        }
  - id: reconcile
    name: Reconcile the settlement file
    environmentIds: [production]
    steps: [...]
```

How the fields fit together:

- **Interactions.** An interaction exists where it says, and needs both its components there.
  Limit the interactions of a component that some environments lack as well; the validator
  warns with `environment-mismatch` otherwise.
- **Flow steps.** A flow shows, in one environment, only the steps that happen there, in its
  branches, failure paths and subflows too. A step happens where it says and where the steps
  around it and its flow do; the interaction it uses, or the component of an action, must
  exist there, or the validator warns with `environment-mismatch`. When an environment does a
  step differently, write both steps, each with its environments, one after the other, as the
  top-up above charges the sandbox in staging and the card in production. A phase whose first
  step does not happen in an environment starts with its next step that does.
- **Flows.** A flow that runs in some environments only, such as a nightly job against a
  provider that only production has, takes the field itself.
- **Deployments.** A deployment says where a component runs in an environment; the fields here
  say whether it exists there at all, which matters most for what has no deployment, such as an
  outside system. A deployment in an environment where its component does not exist is an
  `environment-mismatch` too.

## Flows

A flow is a business scenario told as steps. Steps either use a recorded interaction or
describe an explicit action inside one component; they never invent connections. When a step
needs a connection that is not recorded yet, record the interaction first.

| Step type     | Purpose                                                     |
| ------------- | ----------------------------------------------------------- |
| `interaction` | Uses an interaction; `leg` can pick its request or response |
| `action`      | Work inside one component                                   |
| `choice`      | Exactly one of several branches runs                        |
| `parallel`    | All branches run at the same time                           |
| `wait`        | Waits for an event, optionally with a `timeout`             |
| `subflow`     | Runs another flow                                           |
| `end`         | Ends the flow with an `outcome`                             |

```yaml
flows:
  - id: place-order
    name: Place an order
    trigger: A customer confirms the basket.
    steps:
      - { type: interaction, id: send-order, interactionId: storefront-places-order }
      - { type: action, id: check-order, componentId: orders-api, description: Checks prices. }
      - type: choice
        id: in-stock
        description: Are the books in stock?
        branches:
          - condition: All books in stock
            steps:
              - { type: interaction, id: reserve, interactionId: orders-api-reserves-stock }
              - { type: subflow, id: pay, flowId: take-payment }
              - { type: end, id: placed, outcome: success }
          - condition: A book is missing
            steps:
              - { type: end, id: rejected, outcome: failure }
```

Interaction, action and wait steps can carry `retry` and `onFailure`; interaction and action
steps can mark an `asyncBoundary`, after which processing continues asynchronously. Flows that
several scenarios share, such as taking a payment, become flows of their own and run as
subflows. Flows derived from code describe supported scenarios, not observed executions.

### Phases

Phases are the main stages of a flow's story, named so that a reader sees its outline before the
steps. They are optional; give them to a flow of more than about ten steps.

```yaml
flows:
  - id: top-up
    name: Add money from a card
    phases:
      - id: request
        name: Customer request
        description: The customer asks for the top-up; the gateway checks access.
        startStepId: request-top-up
      - { id: risk, name: Risk check, startStepId: assess-risk }
      - { id: payment, name: Payment initiation, startStepId: store-pending }
```

A phase starts with the step that `startStepId` names, at any depth of the flow, and lasts
until the next phase starts. Each step belongs to the last phase that starts at or before it in
the order the steps are written, branches and failure paths included; the steps of a subflow
belong to the phase of the subflow step. The first phase starts with the first step, and each
phase starts after the one before it. One way through a flow can pass only some of its phases:
a rejected top-up never reaches the payment.

Name the phases in business terms, three to seven per flow; they do not replace the descriptions
of the steps. A phase ID is unique within its flow. `duplicate-id`, `unknown-phase-step` and
`phase-order` report mistakes, and while one is found, the viewer shows no phases for that flow.

## Coverage and sources

Every component says how well it is known, with `coverage`:

- `covered`: its own code or configuration was analyzed;
- `partial`: it is described well enough, but from indirect sources, such as the code of its
  callers, its contracts or documents; outside systems and managed services are usually here;
- `uncovered`: it is known to exist, but nothing specific enough is known yet, such as a host
  name seen in a call.

`coverageNote` says what the coverage rests on or what is missing, in a sentence; it is also the
place for sources that disagree. `sourceIds` names the sources the component's description
rests on. Interactions, data stores and contracts state no coverage of their own: an interaction
is as well known as the better known of its two components, whose code shows it; a data store
as its component; a contract as the component it documents.

`sources` lists what was read: a repository at a `commit`, a `document`, or anything `other`,
such as a database export or a conversation, each with `capturedAt`, the date it was read. The
commit is what an update starts from: it tells which state of a repository the dataset
describes, so that only what changed since needs reading again. `version` says which version
that state is, as the project names it: the release tag at the commit, or the version in its
build file (`package.json`, `pom.xml`, `Chart.yaml`); for a document, its own version. Viewers
show how long ago each source was read, its version and its commit, linked to the repository
where its host is GitHub, GitLab, Bitbucket or Azure DevOps.

A deployment can say which `version` runs there, as the deployment names it: an image tag or
the app version of a chart. The viewer shows it beside the versions the description was read at,
so that a reader sees when another version runs.

```yaml
components:
  - id: orders-api
    name: Orders API
    kind: service
    coverage: covered
    sourceIds: [orders-repo-at-release]
  - id: stock-api
    name: Stock API
    kind: service
    coverage: partial
    coverageNote: Known from the calls the orders API makes and its OpenAPI document.
  - id: shipping-labels
    name: Shipping labels
    kind: unknown
    coverage: uncovered
    coverageNote: Called as labels.example.invalid; nobody has identified it yet.
sources:
  - id: orders-repo-at-release
    kind: repository
    repositoryId: orders-repo
    commit: 4f2a9c1
    version: 2.4.0
    capturedAt: '2026-10-01'
  - id: ops-conversation
    kind: other
    description: Conversation with the operations team.
    capturedAt: '2026-09-12'
```

## Modeling recipes

| Situation                                        | How to model it                                                                                                                                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A client calls a service through an API gateway  | Gateway as a component of kind `gateway`; one interaction from the client to the gateway and one from the gateway to the service per operation, both with the same `targets`.                         |
| A topic with producers and consumers             | The topic as a `channel` with the broker as `parentId`; producer to topic and topic to consumer, `pattern: publish-subscribe`.                                                                        |
| A work queue                                     | The queue as a `channel`; producer to queue and queue to worker, `pattern: point-to-point`.                                                                                                           |
| A webhook or callback from a third party         | The third party as an `external-system`; the request from your side, then the callback from the third party to your endpoint with `pattern: callback` and `correlatesWith` pointing at the request.   |
| A nightly file export over SFTP                  | The job as a `job`; an interaction to the receiving system with `protocol: sftp` and `pattern: batch`.                                                                                                |
| A database shared by two services                | One data-store component and one data store; an interaction from each service with its own `dataAccess`. The data views then show both as readers or writers of each table.                           |
| A cache in front of a database                   | The cache as a component of kind `cache`, with interactions from its users; the database stays its own component.                                                                                     |
| A managed cloud service (queue, bucket, storage) | A component for what the system uses (`channel`, `data-store`) and a deployment resource of the matching kind (`managed-queue`, `bucket`, `managed-database`) for where it runs.                      |
| A dependency found only as a host name           | A component with `coverage: uncovered` and the host pattern in `coverageNote`.                                                                                                                        |
| A sandbox used only in staging                   | Two external systems, the real one and the sandbox, each with its `environmentIds`, as are their interactions and the flow steps that use them.                                                       |
| A monolith with modules                          | The application as one component, its modules in `responsibilities`; interactions only where something outside calls it or it calls out.                                                              |
| A service owns its database                      | A relationship `owns` from the service to the data-store component. Ownership here is technical; teams and people are out of scope.                                                                   |
| An application deployed as several parts         | A system, with each part that runs on its own as a component naming it in `systemId`: the API, the workers, the database.                                                                             |
| A component replaced by a new one                | Both components, a relationship `replaces` from the new to the old one, the old one with `lifecycle: deprecated` while it still runs, and its interactions limited to the environments where it does. |
| A project shut down, its code mapped             | A component with `lifecycle: retired`, its interactions kept as they were.                                                                                                                            |
| An analytics, metrics or reporting tool          | A component with `peripheral: true`.                                                                                                                                                                  |
| A fact from an old wiki page                     | A source of kind `document` with the date it was read as `capturedAt`, named in the component's `sourceIds`; the viewer shows its age.                                                                |
| Two sources disagree                             | The value you trust most on the object, and the disagreement in a sentence in `coverageNote`.                                                                                                         |

## What the viewer shows from each part

| Part of the dataset                                   | Where it shows                                                                                                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Components with `name`, `kind`, `purpose`, technology | Every diagram card, the inspector, the component page, and search (names, aliases, code names, infrastructure IDs, technology)                                                                         |
| Domains                                               | The regions of the map, a domain's page and its summary, the scope beside the breadcrumbs, the domain filter, the traffic between domains                                                              |
| Systems and `systemId`                                | A frame around the components of each system on the map, selectable as a whole; the system's page with its components and its interactions with the rest; the tree of pages and search                 |
| Interactions                                          | Every line and its label, the page of two components with where they meet in flows, the protocol filter                                                                                                |
| Documents and targets                                 | The contract pages (reference, graph, payloads, field index, text), who calls or receives each operation, search by operation, the operation card beside each flow step, the contract marks on the map |
| Data stores and `dataAccess`                          | The data pages: diagram, matrix, focus, map and lists                                                                                                                                                  |
| Log sources                                           | The Logs section of each component's page: where to read its logs in the environment chosen, the filter for its lines and who else writes there                                                        |
| Deployment resources and deployments                  | The deployment page (infrastructure, environment matrix, topology, hosting map), the deployment perspective of the C4 chart and the LikeC4 deployment views                                            |
| Flows and phases                                      | The flow pages: route on the map, swimlane, sequence diagram and lists, with the phases above them and the ways through each flow                                                                      |
| Glossary                                              | The glossary page and search                                                                                                                                                                           |
| Coverage and sources                                  | The coverage badges, the coverage filter, the inventory with its sources, and the details of each component                                                                                            |
| `lifecycle` and `peripheral`                          | Retired and peripheral components are off the map of the system and of a domain until the reader asks for them, and on their own page, in flows and in lists; a deprecated one is marked everywhere    |
| `environmentIds` and `exceptEnvironmentIds`           | The environment chosen in the top bar leaves out, on every page, what does not exist there; what exists in some environments only is marked as such on cards, in lists and in the step details         |

## Checklist before sharing a dataset

- `npx domain-map validate` reports no errors, and every warning is understood.
- Names, purposes and descriptions follow [the conventions](#names-and-sentences).
- Every component has a `name`, a `purpose`, a `kind` from the known list where one fits, and
  its `domainId` unless [the domain rules](#domains) leave it out.
- Every interaction has a `name`, `unknown` only where it truly is unknown, and `targets` on
  every hop whose operation or message a document describes.
- Every covered component that others call has its contract in `documentation`, written from
  its routes when the repository has none, and the calls point at its operations; the validator
  warns with `missing-contract` otherwise.
- Every component takes part in an interaction, itself or through its parts, unless it truly
  talks to nothing.
- Flows of more than about ten steps have phases.
- Every component has its `coverage`, and the sources name their commit and the date they were
  read.
- IDs of objects that existed in the previous revision are unchanged, or listed in
  `formerIds`; `--previous` confirms it.
- `dataset.revision` and `generatedAt` say which state of the system the dataset describes.
- The dataset contains no secrets and nothing that must not leave the organization (see
  below).

## Extensions

Every object accepts extra properties whose names start with `x-`, for example
`x-runbook: https://runbooks.example.com/ledger`. Viewers ignore them; other tools can use them. Other unknown properties are
errors, which catches typos.

## Versions and compatibility

`specVersion` names the format as MAJOR.MINOR. While the format is below 1.0, every minor
version is a separate format: tools either migrate a dataset or refuse it with a clear
message. From 1.0 on, newer minor versions only add optional things and load with warnings,
older major versions are migrated, and newer major versions are refused.

The current format is 0.9. Datasets of formats 0.1 to 0.8 are still read: they are converted
while they are read, and a note (`migrated-spec-version`) says so.

- **0.8 to 0.9:** nothing changes; 0.9 adds `logSources`, where the logs of the components can
  be read (see [Logs](#logs)).
- **0.7 to 0.8:** nothing changes; 0.8 adds the `topics`, `scope` and `level` of a glossary
  term (see [Glossary](#glossary)).
- **0.6 to 0.7:** nothing changes; 0.7 adds the `version` a source was read at and the
  `version` a deployment runs.
- **0.5 to 0.6:** nothing changes while reading; 0.6 adds `systems` and a component's
  `systemId`. A component whose parts run on their own is better a system: see
  [from 0.5 to 0.6](#from-05-to-06).
- **0.4 to 0.5:** nothing changes; 0.5 lets components, flows and steps say which environments
  they exist in, and interactions say it the other way too (`exceptEnvironmentIds`).
- **0.3 to 0.4:** nothing changes; 0.4 adds a component's `lifecycle` and `peripheral`, and the
  components of a 0.3 dataset are active and part of the architecture, as they were.
- **0.2 to 0.3:** the phases of a flow, written in the extension `x-phases`, become its
  `phases`.
- **0.1 to 0.2:** the per-fact evidence becomes a coverage per component: an unresolved
  component becomes uncovered, with its hint as the note; one with evidence from code,
  configuration or a running system becomes covered, one with other evidence partially covered;
  contradictions join the note; discovery runs are dropped.

Write new datasets in 0.9.

### From 0.5 to 0.6

A dataset of 0.5 opens as it is. To draw its applications as systems, convert it:

1. Set `specVersion: '0.9'`.
2. Validate it. A note `system-candidate` names each component that takes part in no
   interaction while its parts (the components with its `parentId`) do: in 0.5 that was the way
   to write an application made of several parts.
3. For each one, decide whether its parts run on their own: their own process, deployment or
   address.
   - **They do**, such as the API and the worker of one project: the component becomes a
     system. Move it from `components` to `systems` with the same `id`, and keep its `name`,
     `purpose`, `description`, `domainId`, `repositoryIds`, `aliases`, `sourceIds`, `links`,
     `tags` and `formerIds`; its `kind`, `technology`, `coverage` and the other fields of a
     component go. Give each part `systemId` with that `id` in place of its `parentId`, and the
     system's `domainId`. Move the interactions, deployments and flow steps that named the old
     component to the part they belong to; the validator reports each one left
     (`wrong-reference-type`), as the `id` now names a system.
   - **They do not**, such as modules inside one process: the parent stays a component. Move
     the modules' interactions with the rest to it, drop those between the modules, write the
     modules into its `responsibilities`, and remove them as components; list their `id` in its
     `formerIds` so that links to them still lead somewhere.
4. A broker and its channels keep `parentId`: a channel lives in its broker.
5. Validate again. `isolated-component` warns about a component left without interactions.

Before and after, for an application with an API and a worker:

```yaml
# 0.5
components:
  - { id: orders-service, name: Orders service, kind: service, domainId: sales }
  - { id: orders-api, name: Orders API, kind: service, domainId: sales, parentId: orders-service }
  - { id: orders-worker, name: Orders worker, kind: job, domainId: sales, parentId: orders-service }

# 0.6
systems:
  - { id: orders-service, name: Orders service, domainId: sales }
components:
  - { id: orders-api, name: Orders API, kind: service, domainId: sales, systemId: orders-service }
  - { id: orders-worker, name: Orders worker, kind: job, domainId: sales, systemId: orders-service }
```

## Privacy

Datasets about real systems often contain internal names and details. Keep them out of
public repositories and issue trackers. DomainMap tools never send dataset content anywhere.

Never put secrets into a dataset: no passwords, tokens, keys, connection strings with
credentials, or personal data from databases. A data store's snapshot describes the structure
of a database, never its rows. Contract documents copied from a running system sometimes carry
example values or server addresses; review them before embedding.
