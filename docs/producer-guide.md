# Producer guide

This guide explains how to describe a software system as an
[OECM](https://github.com/oecm-org/open-enterprise-context-model) model that DomainMap shows well,
by hand or with a tool: how to go about it, how to model common situations, and what the viewer
does with each part. The OECM specification defines the model; this guide is about using it
for DomainMap. Four other pages complete it:

- the [model reference](model-reference.md) says which members of OECM DomainMap reads, what each
  becomes and what it leaves out;
- the [diagnostics](diagnostics.md) explain every problem the validator reports;
- the [agent guide](agent-guide.md) describes how an AI agent writes a model from a system's
  repositories and updates it from the commits that changed since;
- the examples show models in use: the [minimal example](../examples/minimal/minimal.oecm.yaml),
  the [feature tour](../examples/feature-tour/feature-tour.oecm.yaml), a small bookshop that uses
  every part DomainMap shows, and the [demo](../examples/demo/wallet.oecm.yaml), a wallet that
  runs half in a cloud account and half in a data center.

## Principles

- **Record what is known, and how well.** A model describes the components, interactions and
  data that someone found, not a guaranteed complete inventory. Say how well each component is
  known instead of guessing silently: covered when its own code was read, partially covered when
  it is known from elsewhere, uncovered when it is only known to exist. Name the sources, with
  the date they were read and, for a repository, the commit.
- **One fact in one place.** A component is described once, and everything else points at it by
  ID. The viewer derives the rest: the traffic between domains, who uses a table, which flows
  touch a component.
- **The technical system first.** DomainMap shows components, how they communicate, their data,
  their contracts and where they run. OECM can also describe people, groups and owners; the
  views never show or group by them. Domains group components by the business capability they
  serve.
- **Names for people, IDs for links.** Every entity has a human-readable `name` (or `title`) and
  a stable ID, its key in its collection. Names can change; IDs never do.
- **Self-contained and private.** DomainMap reads one file that carries its contract documents.
  The viewer never fetches anything it points to, and the tools never send it anywhere. Keep
  secrets out of it altogether (see [privacy](#privacy)).

## Documenting a system step by step

Work in rounds. A first round of components and interactions is already useful; each later
round adds contracts, data, deployment, flows and coverage. Validate after every round and look
at the result in the viewer: gaps are easier to see in a drawing than in a file.

1. **Set the frame.** Give the model an `id`, a `name` and a `description` of what it covers,
   the `environments` the system runs in, and the business `domains` you will group components
   by. Two to eight domains are a good start; nest them with `parent` when a domain is large.
2. **List the components.** Go through the code repositories, the deployment configuration, the
   API gateway routes, the message broker's topics and queues, the databases and the outside
   services the system calls. Each of them is a [component](#components), with a `kind`, a
   one-sentence `summary`, its `technologies` and its `domain`. Record the repositories too and
   name them in `repositories`. Note every other name people use in `aliases` and `codenames`,
   so that search finds the component by any of them. Outside services are
   [external systems](#systems) and the people who use the system are [actors](#actors).
3. **Record the interactions.** For each component, find what it calls, publishes and consumes:
   HTTP and gRPC clients, message producers and listeners, database access, file transfers,
   scheduled exports. Record one [interaction](#interactions) per operation or message, from the
   caller or producer to the callee or channel, with its `protocol` and `pattern`. Leave out what
   you cannot tell yet; the views show it as unknown.
4. **Embed the contracts.** Add the OpenAPI, AsyncAPI, protobuf and other contract
   [documents](#documents) the components offer, with their `content`, and point at them:
   `documentation` on the component that offers an API, and on each interaction that uses an
   operation or a message.
5. **Describe the data.** For each database, record a [data store](#data-stores) and its
   tables, with their business meaning, and add the structure as each source knows it: the
   migrations in the repository, an export of a running database, the documentation. Then say on
   each database interaction which tables it reads or writes.
6. **Say where things run.** Build the tree of [resources](#deployment) (cloud accounts,
   regions, networks, clusters, namespaces, data centers, hosts, managed services) and record a
   deployment for each component in each environment it runs in.
7. **Tell the business flows.** Write the important scenarios as [flows](#flows): a customer
   signs up, money is added, a refund is made. Each step uses a recorded interaction or describes
   work inside one component; decisions, parallel work, waits and subflows have their own step
   kinds.
8. **Say how well each component is known.** Give every component its
   [coverage](#coverage-and-sources) and list the sources you read (repositories at a commit,
   documents, anything else), each with the date it was read.
9. **Check and look.** Run the validator, fix every error, read every warning, and open the
   model in the viewer. The inventory lists what is only partially covered or uncovered and
   every source with its age; the diagnostics page lists what the validator found.

## The model file

DomainMap reads one JSON or YAML file. The smallest useful model looks like this:

```yaml
oecm: '1.0'
id: minimal-example
name: Minimal example
components:
  web-app: { name: Web app, kind: web-client }
  orders-api: { name: Orders API, kind: service }
interactions:
  web-app-creates-order:
    source: web-app
    target: orders-api
    protocol: http
    pattern: request-response
```

Quote the version in YAML: `oecm: 1.0` would be read as a number. DomainMap reads models of 1.0 and
1.1 and shows both the same; state `'1.1'` only when the model needs what that version adds. YAML is
easier to write and review by hand; JSON is easier to generate. Name the file `<system>.oecm.yaml`
or `<system>.oecm.json`.

Check a model with the command-line tool, after `npm install` in this repository:

```sh
npx domain-map validate my-system.oecm.yaml
```

Problems are reported as `file:line:column` with a stable code. `--strict` also fails on
warnings, `--format json` gives machine-readable output, and `--previous old.oecm.yaml` warns
about IDs that disappeared since an earlier revision.

DomainMap reads one resolved document. A model that lists other `models`, or uses `$include` or
`$includeText`, is reported as `unresolved-model`: resolve it into one document first, with the
contract documents embedded in `content`. The `oecm` command of the
[reference tooling of OECM](https://github.com/oecm-org/oecm-tools) writes that document, the
normalized form:

```sh
oecm export my-system/oecm.yaml --format oecm -o resolved
npx domain-map validate resolved/oecm.json
```

Editors that understand JSON Schema complete and explain the members as you type when they know
the schema. Point them at
[packages/schema/spec/oecm-1.0/model.schema.json](../packages/schema/spec/oecm-1.0/model.schema.json),
or at the one in [oecm-1.1](../packages/schema/spec/oecm-1.1/model.schema.json) for a model of 1.1:
in a YAML file in Visual Studio Code (with the YAML extension) with a first line
`# yaml-language-server: $schema=<path to the schema>`, or in the editor's settings for
`*.oecm.yaml` files. DomainMap tools never fetch a schema URL.

## Identifiers

An entity's ID is its key in its collection. IDs:

- use lowercase ASCII letters and digits, with single `-`, `_` or `.` between them
  (`orders-api`); hyphens read best and are what the examples use;
- are unique across the whole model, whatever the collection; flow step IDs only need to be
  unique within their flow;
- never change once published, because links, saved views and comparisons rely on them.

Derive IDs from stable natural keys: the service name, the repository and path, the table's
schema and name. Tools that generate models must never derive them from random values or the
order of a run. A convention that reads well is a name with a suffix for the kind where names
would collide: `orders-api`, `orders-db`, `orders-table`, `orders-topic`.

A model may give a `namespace`; its keys stay local, and references may name another namespace
(`payments/ledger-service`). The views show the qualified IDs of a model without a namespace,
such as the normalized form, as they are.

When something must be renamed, keep the old ID in `formerIds` of the renamed entity, so that
old links and saved views still find it. A reference that still uses the old ID resolves, with
the warning `renamed-reference`. `domain-map validate new.oecm.yaml --previous old.oecm.yaml`
warns about IDs that disappeared without such an entry.

References are members such as `component`, `source` or `table`, and the validator checks that
each one names an existing entity of the right type.

## Writing it the same way every time

Models of real systems are written by people and by AI agents, often several over time. The
views compare, group and search what they find, so the same thing must be written the same way
everywhere. These conventions are what a reader, and the views, can rely on.

### Names and sentences

| Member                          | Convention                                                                                                           | Example                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Domain `name`                   | The business capability, a short noun phrase in sentence case                                                        | Payments, Customer accounts                 |
| Component `name`                | The name people use, in sentence case, without technical prefixes or suffixes, environment or version                | Transfer service, Order database, Web shop  |
| Component `summary`             | One sentence, starting with a verb in the third person, ending with a full stop                                      | Keeps each customer's wallets and balances. |
| Interaction `name` of a request | What it asks for, as a verb phrase in sentence case; not the operation ID, which goes in `documentation`             | Reserve stock, Charge card                  |
| Interaction `name` of a message | The event it carries, the same on both sides of the channel                                                          | Order placed                                |
| Flow `name`                     | What happens, a phrase in sentence case starting with a verb                                                         | Add money from a card                       |
| Flow `trigger`                  | What starts it, one sentence                                                                                         | The customer confirms a top-up.             |
| Step `description`              | What happens, one sentence in business terms and the present tense                                                   | The provider reports the result.            |
| Choice `condition`              | When the branch runs, a short statement                                                                              | Approved, Rejected by risk rules            |
| Phase `name`                    | The stage, a short noun phrase                                                                                       | Payment initiation                          |
| IDs                             | From natural keys, lowercase with hyphens, a kind suffix where names would collide (see [identifiers](#identifiers)) | `orders-api`, `orders-db`, `orders-topic`   |

`title` is the name in the model's language when `name` is a technical name; the views show
`title` when there is one.

### The kind of a component

| It is                                               | `kind`                                 |
| --------------------------------------------------- | -------------------------------------- |
| What users run: a web front end, a mobile app       | `web-client`, `mobile-client`          |
| A backend that runs all the time and answers calls  | `service`                              |
| Serverless code that runs per event or request      | `function`                             |
| Code that runs on a schedule or by hand, then stops | `job`                                  |
| A layer that routes calls from clients to services  | `gateway`                              |
| A database, a file or object store that keeps data  | `data-store`                           |
| A store that keeps copies to answer faster          | `cache`                                |
| The message broker itself                           | `broker`                               |
| A topic or queue inside a broker                    | `channel`, with the broker as `parent` |
| Shared code that is not deployed on its own         | `library`                              |
| Known to exist, but what it is cannot be told yet   | `unknown`, with coverage `uncovered`   |

A system that someone else runs, such as a provider or a partner, is an
[external system](#systems), not a component. OECM's `database`, `website`, `queue` and `topic`
are shown as `data-store`, `web-client` and `channel`. A managed cloud service is the kind of
what the system uses it as: a managed database is a `data-store`, a managed queue a `channel`.
Where it runs is a resource.

### Domains

Every component that serves one business capability has a domain: services, clients, functions,
jobs, gateways, data stores and caches. A component of a system serves the system's `domain`
unless it names its own; give the domain to the system and leave it out on its components. Leave
it out altogether only for:

- a broker, and a channel that components of several domains use; a channel used within one
  domain belongs to it;
- an external system and an actor;
- a dependency that is not identified yet (`unknown`).

The views group the components without a domain together, so nothing else should be there. The
validator warns about any other component without a domain (`missing-domain`).

### Interactions

- **One interaction per operation and caller.** A client that calls three operations of an API
  has three interactions; two clients that call the same operation have one each.
- **`documentation` on every hop.** Whenever a document describes the operation or the message,
  every interaction that uses it points at it: from a client and from the gateway it goes
  through, from a producer to the channel and from the channel to each consumer. Who calls or
  receives an operation is read from these locators, and is incomplete where one is missing. The
  validator warns where it can tell (`missing-targets`): on one side of a channel whose other
  side names the message, and on a call to a component that documents its API.
- **No interaction for an answer.** A `request-response` interaction covers the answer; a flow
  step shows it with `leg: response`. A callback is its own interaction, with
  `pattern: callback` and `correlatesWith` naming the request.
- **Through a channel, never around it.** A producer and a consumer are linked through the
  channel only; the views derive the connection between them.
- **Between components.** An interaction names components, actors, external systems or
  interfaces at both ends, never a system that has components: DomainMap does not draw it
  (`system-interaction`).

### Flows

- Each step uses a recorded interaction or is an action inside one component; record a missing
  interaction first.
- A business decision is a `choice`, with a branch per outcome. A technical failure, after the
  `retry` that is tried, is the `onFailure` of its step, not a choice.
- Waiting for something from outside, such as a callback, is a `wait` with its `timeout`; what
  happens when it does not come is its `onTimeout`.
- Steps that several flows share become a flow of their own, run as a `subflow`.
- Every branch and failure path that ends the scenario ends with an `end` step and its
  `outcome`.
- A flow of more than about ten steps gets three to seven [phases](#phases); the validator notes
  one without them (`flow-without-phases`).

### Glossary

The glossary explains the words of names and flows to a reader who does not know them yet, and
can be learned from: the viewer filters it and downloads it as flashcards or a quiz.

- `name` as people say it, in sentence case unless it is an abbreviation; `definition` in one or
  two plain sentences of what it means here, not how a system implements it; other spellings and
  abbreviations as `aliases`.
- `about` names what the term is about: the components, systems, domains, flows, tables or
  documents. The viewer rolls a component up to its system and domain, so name the most specific
  entity.
- `topics` are the subject areas, one or two per term, such as "Payments" or "Accounting":
  entities of the `topics` collection, whose names the viewer shows. Reuse the same few topics
  across the glossary; a topic is not a domain by rule, though it is often close to one. Give
  topic IDs a prefix (`topic-payments`), as IDs are unique across collections.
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

```yaml
topics:
  topic-sales: { name: Sales }
terms:
  order:
    name: Order
    definition: A customer's request to buy one or more books.
    about: [orders-api, place-order]
    topics: [topic-sales]
    scope: common
    level: basic
```

## Collections

| Collection             | Contains                                                                |
| ---------------------- | ----------------------------------------------------------------------- |
| `terms`, `topics`      | Business terms, the entities they relate to, and their subject areas    |
| `domains`              | Business domains, optionally nested with `parent`                       |
| `environments`         | Production, staging and other environments                              |
| `repositories`         | Source repositories; one repository can hold several components         |
| `systems`              | Components built and run together, and systems someone else runs        |
| `components`           | Services, clients, functions, jobs, data stores, brokers, channels, ... |
| `actors`               | The people, roles and organisations that use the system                 |
| `interfaces`           | What a component offers to others, such as an API                       |
| `resources`            | Where things run: accounts, regions, clusters, namespaces, VMs, ...     |
| `deployments`          | Which component runs on which resources in which environment            |
| `logSources`           | Where the logs of components can be read                                |
| `interactions`         | Communication: one use of one operation or message                      |
| `relationships`        | Everything that is not communication, such as ownership                 |
| `flows`                | Business scenarios as steps                                             |
| `documents`            | Embedded contract documents: OpenAPI, AsyncAPI, JSON Schema, ...        |
| `dataStores`, `tables` | Databases, their tables or collections and their structure              |
| `dataSnapshots`        | The structure of a store's tables as one source knows it                |
| `sources`              | Where facts come from: repositories at a commit, documents, the rest    |

All collections are optional, and their order does not matter. The model reference lists the
collections DomainMap does not show.

## Components

A component is anything that can be addressed in an architecture: a web or mobile client, a
service, a serverless function, a scheduled job, a gateway, a database, a cache, a broker, a
queue or topic. The viewer labels components with four things, so fill them in carefully:

- `name`: a human-readable name, not a code name;
- `summary`: one sentence about what the component is for;
- `kind`: one of the known values in [the kind of a component](#the-kind-of-a-component); other
  values are allowed and shown as given, but the known ones get their own shape and icon;
- `technologies`: each with a `name`, its `kind` (`language`, `runtime`, `framework` or
  `product`) and, for one of them, its `version`. A database shows its engine as `product`; a
  function shows its `language` and `runtime`.

```yaml
components:
  orders-api:
    name: Orders API
    kind: service
    summary: Takes and tracks book orders.
    description: Validates orders, reserves stock and starts the payment.
    responsibilities: [Validate orders, Reserve stock, Start payment]
    technologies:
      - { name: Kotlin, kind: language }
      - { name: JVM, kind: runtime, version: '21' }
      - { name: Spring Boot, kind: framework }
    domain: sales
    repositories: [orders-repo]
    aliases: [order service]
    codenames: [falcon]
    infrastructureNames: [orders-api-prod]
    documentation:
      - { document: orders-openapi }
```

A component is something that runs or keeps data on its own: its own process, function, job,
database, queue or outside system. Modules, packages and layers inside one process are not
components; write them into the component's `responsibilities` or description. Several
components built and released together, such as the API, the worker and the database of one
application, belong to a [system](#systems) (`system`). `parent` places a component inside
another that runs it, such as a queue or topic inside its broker. Keep other names in their own
searchable members: `aliases`, `codenames`, `repositories` and `infrastructureNames`.

A dependency that is known to exist but could not be identified is still a component, with
coverage `uncovered` and what is known in its note, such as a host name pattern. This is
different from a reference to an ID that does not exist, which is an error.

`lifecycle` says whether a component is in use. The views mark `deprecated`, when it still runs
but is being replaced or phased out, and `retired`, when it no longer runs but stays in the
model, such as a legacy project whose code was mapped after it was shut down; every other value
is shown as active. Keep the interactions of a retired component as they were, for its history.

`peripheral: true` marks a component that supports the system without being part of its
architecture: a web analytics vendor that counts visits, a metrics or reporting job that only
watches. It is a fact about the component, not a wish about a picture: write it when a picture of
how the system works would miss nothing without it.

`environments` or `exceptEnvironments` say in which environments a component exists, when not in
all of them, such as a sandbox that only staging uses (see [environments](#environments)).

The viewer leaves retired and peripheral components off the map of the system unless asked, and
shows them wherever they take part, such as on their own page or in a flow.

```yaml
components:
  classic-shop:
    name: Classic shop
    kind: service
    summary: Sold the products before the new storefront took over.
    lifecycle: retired
  web-analytics:
    name: Web analytics
    kind: service
    summary: Counts visits and sales for the marketing team.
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
  orders:
    name: Orders
    summary: Takes orders and hands them to fulfilment.
    domain: sales
    repositories: [orders-repo]
components:
  orders-api: { name: Orders API, kind: service, system: orders }
  orders-worker: { name: Orders worker, kind: job, system: orders }
  orders-db: { name: Orders database, kind: data-store, system: orders }
```

- Make a system when the material shows several components that belong together as one
  application or project: one repository with several deployable units, one product name for an
  API and its workers, one release for all of them. A component on its own needs no system.
- A system and its components serve one domain: give it to the system. The validator warns with
  `system-domain-mismatch` when a component names another one, and with `empty-system` about a
  system that no component names.
- A component belongs to one system at most. The views show no system inside another; a larger
  grouping is a domain.
- What several systems share, such as a broker or a database, stays outside every system.

**External systems.** A system that someone else runs, such as a payment provider or a partner,
has `external: true`. As long as no component names it, the viewer shows it as one component of
kind `external-system`, with its own `summary`, coverage, environments and documentation:

```yaml
systems:
  payment-provider:
    name: Payment provider
    summary: Charges cards on behalf of the shop.
    external: true
    coverage: { level: partial, note: Known from its integration guide. }
```

### Actors

The people, roles and organisations that use the system are `actors`. The viewer shows each as a
component of kind `actor`, which needs no domain and no contract; record the interactions from
the actor to the client it uses.

```yaml
actors:
  customer: { name: Customer, kind: person, summary: Buys books in the web shop. }
interactions:
  customer-uses-storefront: { source: customer, target: storefront, protocol: http }
```

### Interfaces

An interface is what a component offers to others, such as its public API. An interaction may
name an interface as its end; the viewer then draws it to the component that provides it, and
shows the interface's documentation on that component.

## Interactions

An interaction records one known use of one operation or message between two components. A
client that calls five endpoints of an API has five interactions; the viewer groups them into
one line between the two components and expands it on request.

The arrow always points the way the request or message travels:

- request-response: from the caller to the callee, even though the answer comes back;
- messaging: from the producer to the channel, and from the channel to the consumer. Model
  queues and topics as components of kind `channel`, with the broker as their `parent`. The
  viewer then shows a producer-to-consumer connection "via" the channel, derived from the two
  recorded interactions.

Every interaction should state `protocol` and `pattern`; what is left out is shown as unknown:

- `protocol`: lowercase application protocol such as `http`, `grpc`, `websocket`, `amqp`,
  `kafka`, `mqtt`, `sql`, `smtp`, `sftp` or `file`; product names belong in the component's
  technologies, not here. `https` is shown as `http`;
- `pattern`: `request-response`, `one-way`, `publish-subscribe`, `point-to-point`, `streaming`,
  `batch`, `polling` or `callback`;
- `dataFlow`: `to-target` (the default) or `both`.

Further members:

- `name`: a short label such as the operation or message name, shown on the line;
- `documentation` points at the operations or messages used (see
  [document locators](#document-locators));
- `environments` or `exceptEnvironments` say where the interaction exists, when not in every
  environment (see [environments](#environments));
- `correlatesWith` links a callback or reply to the interaction it answers;
- `dataAccess` lists the tables or collections read or written.

```yaml
interactions:
  orders-api-reserves-stock:
    source: orders-api
    target: stock-api
    name: Reserve stock
    protocol: http
    pattern: request-response
    documentation:
      - { document: stock-openapi, operationId: reserveStock }
  orders-api-publishes-order-placed:
    source: orders-api
    target: order-events
    name: Order placed
    protocol: kafka
    pattern: publish-subscribe
    documentation:
      - { document: order-events-asyncapi, channel: orderEvents, message: orderPlaced }
  fulfilment-consumes-order-placed:
    source: order-events
    target: fulfilment-worker
    name: Order placed
    protocol: kafka
    pattern: publish-subscribe
    documentation:
      - { document: order-events-asyncapi, channel: orderEvents, message: orderPlaced }
  orders-api-stores-orders:
    source: orders-api
    target: orders-db
    name: Store orders
    protocol: sql
    pattern: request-response
    dataAccess:
      - { table: orders-table, mode: read-write }
```

Where a component runs, who owns what and which component replaces another are not
interactions; record them as `deployments` and `relationships` (`type`: `owns`, `depends-on`,
`replaces`, `related-to`). The other way round, a call or a message is always an interaction,
never only a `depends-on` relationship or a sentence in a description: the map draws lines for
interactions only, and the validator warns with `isolated-component` about a component that takes
part in none.

## Documents

Contract documents are embedded unchanged, as text, in `content`. The views know the formats
`openapi`, `asyncapi`, `json-schema`, `avro`, `graphql`, `protobuf` and `markdown`, and show
others as text. Only references inside the same document (`#/...`) are resolved; external
references are reported and never fetched, so embed what they name when you produce the model.
A document without `content` is not shown, and neither are the locators that name it.

```yaml
documents:
  orders-openapi:
    name: Orders API
    format: openapi
    formatVersion: 3.1.0
    version: 1.4.0
    mediaType: application/yaml
    content: |
      openapi: 3.1.0
      info: { title: Orders API, version: 1.4.0 }
      paths: {}
```

Keep the contracts in their own files under version control, and write them into the model
when you produce it.

### Document locators

`documentation` on components, systems, interfaces and interactions points at a document, or at
one part of it. Use at most one way of locating:

| Member                         | Formats            | Points at                         |
| ------------------------------ | ------------------ | --------------------------------- |
| (none)                         | all                | the whole document                |
| `operationId`                  | OpenAPI, AsyncAPI  | an operation                      |
| `method` and `path`            | OpenAPI            | an operation by HTTP method, path |
| `channel` (optional `message`) | AsyncAPI           | a channel or one of its messages  |
| `pointer`                      | structured formats | any fragment, by JSON Pointer     |

The validator checks that the operation, channel, message or fragment exists.

`label` names the place for readers. In formats without these locators, such as protobuf, GraphQL
or Markdown, it is the only way to name the place: `ReserveFunds` for a gRPC method, or `order` for
a field of the type `Query` or `Mutation`. The viewer shows it and uses it to find that place in
the document. A call that asks for several fields names each in an entry of its own.

## Data stores

A data store describes a database. Its `provider` is the component of kind `data-store` it
belongs to; without one, the viewer shows a component of its own for the store. Its tables
(tables, views, collections, ...) are entities of the `tables` collection, each naming its
`store`, with a `schema` and a business `description`; they are what interactions name in
`dataAccess`.

The structure of a table can be given on the table itself, as the model says it: `columns`,
`primaryKey`, `uniqueKeys`, `indexes` and `relations`. The viewer shows it as a snapshot of
origin **model**. Each source that knows the structure on its own is a `dataSnapshots` entry,
which names its `store` and lists its `tables`:

- `expected`: the state the repository's migrations are expected to produce (shown as from the
  migrations);
- `captured`: the state of an environment (`environment`) at `capturedAt` (shown as an export);
- `documented` and `inferred` for other sources.

A relation is a foreign key unless it is `enforced: false`: then it is a link that no key
enforces, such as an ID kept in another database; give it a `cardinality`. How a column or a
relation is known (`documented`, `declared`, `observed`, `inferred`, `asserted`) is the `basis`
of a citation whose `about` names it, such as `/tables/0/columns/2` on a snapshot.

```yaml
dataStores:
  orders-store:
    provider: orders-db
    engine: postgresql
    engineVersion: '16'
tables:
  orders-table:
    store: orders-store
    name: orders
    schema: sales
    kind: table
    description: One row per order, with its state.
dataSnapshots:
  orders-store-migrations:
    store: orders-store
    origin: expected
    citations:
      - source: orders-repo-at-release
      - basis: inferred
        about: [/tables/0/relations/0]
    tables:
      - table: orders-table
        columns:
          - { name: order_id, type: uuid, nullable: false }
          - { name: customer_id, type: uuid, nullable: false }
          - { name: state, type: text, nullable: false, description: 'placed, paid or shipped' }
        primaryKey: { columns: [order_id] }
        indexes:
          - { name: orders_by_customer, columns: [customer_id] }
        relations:
          - columns: [customer_id]
            table: customers-table
            targetColumns: [customer_id]
            enforced: false
            cardinality: many-to-one
            description: Customers live in the accounts database.
```

Snapshots are never merged: the viewer shows where they differ, for example a column that the
migrations add but the production export lacks. A snapshot that leaves out `columns` for a table
says nothing about them, which the viewer shows as unknown rather than missing. To capture a
running database, export its catalog (for PostgreSQL, `information_schema.columns`, the
constraints and `pg_indexes`) and convert it into a snapshot of origin `captured`; take only the
structure, never the data.

## Deployment

Resources nest with `parent`, so a cloud account can contain regions, a region networks and
clusters, and a cluster namespaces; a data center can contain hosts and VMs. Known kinds are
`cloud-account`, `region`, `network`, `datacenter`, `cluster`, `namespace`, `workload`,
`function`, `vm`, `host`, `managed-database`, `managed-queue`, `managed-gateway`, `bucket` and
`other`. `provider` says who operates a resource (for example `aws` or `on-premise`). A
deployment connects a component with the resources it runs on and optionally an environment:

```yaml
resources:
  shop-account: { name: Shop account, kind: cloud-account, provider: aws }
  shop-region: { name: eu-west-1, kind: region, provider: aws, parent: shop-account }
  shop-cluster: { name: Shop cluster, kind: cluster, provider: aws, parent: shop-region }
  shop-namespace: { name: shop, kind: namespace, provider: aws, parent: shop-cluster }
  warehouse-dc: { name: Warehouse data center, kind: datacenter, provider: on-premise }
  stock-host: { name: stock-01, kind: host, provider: on-premise, parent: warehouse-dc }
deployments:
  orders-api-in-production:
    component: orders-api
    resources: [shop-namespace]
    environment: production
  stock-api-in-production:
    component: stock-api
    resources: [stock-host]
    environment: production
```

Deploy each component to the deepest resource you know, once per environment, with the
`version` that runs there when the deployment names it. A deployment without `environment` is in
the environment of its resource, or in every environment when the resource has none. A
deployment of a `system` stands for one of each of its components. A component without any
deployment, such as a topic whose broker is not described, has no recorded place; record one
when you know where it runs. External systems run outside and need none.

The deployment views read a few things from these members, so it pays to set them consistently:

- **The place.** A component runs on-premise when the outermost resource above it has
  `provider: on-premise`, and in the cloud for any other provider. Set `provider` on the
  outermost resource at least; the views do not guess it from names. The cards of the map say it
  in their corner.
- **The hosting.** The kind of the resource a component is deployed to says how it is hosted:
  `bucket`, `managed-gateway`, `function`, `managed-database` and `managed-queue` are managed
  services, `vm` and `host` machines, and every other kind a cluster or container platform.
  Deploy to the namespace or the function, not to the account, when you know it.
- **The environment of a resource.** A resource belongs to the environment it names, or the one
  its nearest parent names; without either it is shared by every environment, like an account or
  a data center. Give a cluster of one environment its `environment`, and its namespaces follow.
- **Links between places.** A resource of kind `network` with nothing deployed to it and nothing
  inside it, such as a site-to-site VPN, is drawn as a link between the places.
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
  shop-logs:
    platform: elasticsearch
    storage: data-stream
    field: service.name
    writers:
      - { subject: orders-api, value: orders-api }
      - { subject: stock-api, value: stock-api }
    locations:
      - name: logs-shop-production
        environments: [production]
        url: https://kibana.example.com/app/discover#/view/shop-production
      - name: logs-shop-nonprod
        exceptEnvironments: [production]
    description: Application logs of the shop services, kept for 30 days.
```

- **`platform` and `storage`** say what to open: known platforms are `elasticsearch`,
  `opensearch`, `loki`, `cloudwatch` and `splunk`; known kinds of storage `index`,
  `index-pattern`, `data-stream`, `data-view`, `log-group` and `stream`.
- **`field` and each writer's `value`** say how one component's lines are found when several
  share the place, such as `service.name: orders-api`. Leave both out when a component has a
  place of its own. A writer's `subject` is a component, or a deployment of one.
- **`locations`** say what the place is called where: a location without environments applies to
  every environment, `environments` to those named and `exceptEnvironments` to all others, as
  elsewhere in the model. One name for several environments needs one entry, not one per
  environment.
- **`url`** links a location to where it is read, such as a Discover view; it opens only when
  clicked. The viewer never queries a log system.

Record what the configuration says: the service name a logging library or agent sets (such as
`OTEL_SERVICE_NAME` or the `service.name` resource attribute of OpenTelemetry), and the index,
data stream or log group a shipper writes to (such as the output of Filebeat, Fluent Bit or a
Logback appender). Index and data stream names can tell an outsider about the organization's
infrastructure; keep them in private models only.

## Environments

The `environments` collection names where the system runs, such as production and staging. Most
of the system exists in each of them; say so only for what does not. Components, actors,
external systems, interactions, flows and every kind of flow step take one of two members:

- `environments`: exists only in these, such as a payment sandbox that only staging calls;
- `exceptEnvironments`: exists in every environment but these, such as an analytics service that
  staging does without.

Missing both means every environment. Pick the shorter list: `environments: [production]` for
what only production has, `exceptEnvironments: [staging]` for what all but staging have, so that
a new environment gets it without another edit. Never give both; the validator reports
`conflicting-environments`.

```yaml
systems:
  payment-provider: { name: Payment provider, external: true, environments: [production] }
  payment-sandbox: { name: Payment sandbox, external: true, environments: [staging] }
flows:
  top-up:
    name: Add money from a card
    steps:
      - kind: interaction
        id: charge-sandbox
        interaction: transfer-charges-sandbox
        environments: [staging]
      - kind: interaction
        id: charge-card
        interaction: transfer-charges-card
        environments: [production]
```

How the members fit together:

- **Interactions.** An interaction exists where it says, and needs both its components there.
  Limit the interactions of a component that some environments lack as well; the validator warns
  with `environment-mismatch` otherwise.
- **Flow steps.** A flow shows, in one environment, only the steps that happen there, in its
  branches, failure paths and subflows too. A step happens where it says and where the steps
  around it and its flow do; the interaction it uses, or the component of an action, must exist
  there, or the validator warns with `environment-mismatch`. When an environment does a step
  differently, write both steps, each with its environments, one after the other, as the top-up
  above charges the sandbox in staging and the card in production. A phase whose first step does
  not happen in an environment starts with its next step that does.
- **Flows.** A flow that runs in some environments only, such as a nightly job against a provider
  that only production has, takes the member itself.
- **Deployments.** A deployment says where a component runs in an environment; the members here
  say whether it exists there at all, which matters most for what has no deployment, such as an
  outside system. A deployment in an environment where its component does not exist is an
  `environment-mismatch` too.

## Flows

A flow is a business scenario told as steps. Steps either use a recorded interaction or describe
an explicit action inside one component; they never invent connections. When a step needs a
connection that is not recorded yet, record the interaction first.

| Step `kind`   | Purpose                                                     |
| ------------- | ----------------------------------------------------------- |
| `interaction` | Uses an interaction; `leg` can pick its request or response |
| `action`      | Work inside one component, its `performer`                  |
| `choice`      | Exactly one of several branches runs                        |
| `parallel`    | All branches run at the same time                           |
| `wait`        | Waits for an event, optionally with a `timeout`             |
| `subflow`     | Runs another flow                                           |
| `end`         | Ends the flow with an `outcome`                             |

```yaml
flows:
  place-order:
    name: Place an order
    trigger: A customer confirms the basket.
    steps:
      - { kind: interaction, id: send-order, interaction: storefront-places-order }
      - { kind: action, id: check-order, performer: orders-api, description: Checks prices. }
      - kind: choice
        id: in-stock
        description: Are the books in stock?
        branches:
          - condition: All books in stock
            steps:
              - { kind: interaction, id: reserve, interaction: orders-api-reserves-stock }
              - { kind: subflow, id: pay, flow: take-payment }
              - { kind: end, id: placed, outcome: success }
          - condition: A book is missing
            steps:
              - { kind: end, id: rejected, outcome: failure }
```

Interaction and action steps can carry `retry` and `onFailure`, a wait step `onTimeout`;
interaction and action steps can mark an `asyncBoundary`, after which processing continues
asynchronously. Give every step an `id`: one without gets `step-1`, `step-2` and so on, which
changes when steps are added. Flows that several scenarios share, such as taking a payment,
become flows of their own and run as subflows. Flows derived from code describe supported
scenarios, not observed executions.

### Phases

Phases are the main stages of a flow's story, named so that a reader sees its outline before the
steps. They are optional; give them to a flow of more than about ten steps.

```yaml
flows:
  top-up:
    name: Add money from a card
    phases:
      - id: request
        name: Customer request
        description: The customer asks for the top-up; the gateway checks access.
        start: request-top-up
      - { id: risk, name: Risk check, start: assess-risk }
      - { id: payment, name: Payment initiation, start: store-pending }
```

A phase starts with the step that `start` names, at any depth of the flow, and lasts until the
next phase starts. Each step belongs to the last phase that starts at or before it in the order
the steps are written, branches and failure paths included; the steps of a subflow belong to the
phase of the subflow step. The first phase starts with the first step, and each phase starts
after the one before it. One way through a flow can pass only some of its phases: a rejected
top-up never reaches the payment.

Name the phases in business terms, three to seven per flow; they do not replace the descriptions
of the steps. A phase ID is unique within its flow. `duplicate-id`, `unknown-phase-step` and
`phase-order` report mistakes, and while one is found, the viewer shows no phases for that flow.

## Coverage and sources

Every component, external system and actor says how well it is known, with `coverage` and its
`level`:

- `covered`: its own code or configuration was analyzed;
- `partial`: it is described well enough, but from indirect sources, such as the code of its
  callers, its contracts or documents; outside systems and managed services are usually here;
- `uncovered`: it is known to exist, but nothing specific enough is known yet, such as a host
  name seen in a call.

The coverage `note` says what the coverage rests on or what is missing, in a sentence; it is also
the place for sources that disagree. `citations` name the sources the description rests on. The
views show no coverage of interactions, data stores and contracts: an interaction is as well
known as the better known of its two components, whose code shows it; a data store as its
component; a contract as the component it documents.

`sources` lists what was read: a repository at a `revision` (the commit), a `document`, or
anything else, such as a database export or a conversation, each with `capturedAt`, the date it
was read. The revision is what an update starts from: it tells which state of a repository the
model describes, so that only what changed since needs reading again. `version` says which
version that state is, as the project names it: the release tag at the commit, or the version in
its build file (`package.json`, `pom.xml`, `Chart.yaml`); for a document, its own version. The
viewer shows how long ago each source was read, its version and its commit, linked to the
repository where its host is GitHub, GitLab, Bitbucket or Azure DevOps.

A deployment can say which `version` runs there, as the deployment names it: an image tag or the
app version of a chart. The viewer shows it beside the versions the description was read at, so
that a reader sees when another version runs.

```yaml
components:
  orders-api:
    name: Orders API
    kind: service
    coverage: { level: covered }
    citations: [{ source: orders-repo-at-release }]
  stock-api:
    name: Stock API
    kind: service
    coverage:
      level: partial
      note: Known from the calls the orders API makes and its OpenAPI document.
  shipping-labels:
    name: Shipping labels
    kind: unknown
    coverage:
      level: uncovered
      note: Called as labels.example.invalid; nobody has identified it yet.
sources:
  orders-repo-at-release:
    kind: repository
    repository: orders-repo
    revision: 4f2a9c1
    version: 2.4.0
    capturedAt: 2026-10-01
  ops-conversation:
    kind: person
    description: Conversation with the operations team.
    capturedAt: 2026-09-12
```

## Modeling recipes

| Situation                                        | How to model it                                                                                                                                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A client calls a service through an API gateway  | Gateway as a component of kind `gateway`; one interaction from the client to the gateway and one from the gateway to the service per operation, both with the same `documentation`.                   |
| A topic with producers and consumers             | The topic as a `channel` with the broker as `parent`; producer to topic and topic to consumer, `pattern: publish-subscribe`.                                                                          |
| A work queue                                     | The queue as a `channel`; producer to queue and queue to worker, `pattern: point-to-point`.                                                                                                           |
| A webhook or callback from a third party         | The third party as an external system; the request from your side, then the callback from the third party to your endpoint with `pattern: callback` and `correlatesWith` naming the request.          |
| A nightly file export over SFTP                  | The job as a `job`; an interaction to the receiving system with `protocol: sftp` and `pattern: batch`.                                                                                                |
| A database shared by two services                | One data-store component and one data store; an interaction from each service with its own `dataAccess`. The data views then show both as readers or writers of each table.                           |
| A cache in front of a database                   | The cache as a component of kind `cache`, with interactions from its users; the database stays its own component.                                                                                     |
| A managed cloud service (queue, bucket, storage) | A component for what the system uses (`channel`, `data-store`) and a resource of the matching kind (`managed-queue`, `bucket`, `managed-database`) for where it runs.                                 |
| A dependency found only as a host name           | A component with coverage `uncovered` and the host pattern in its note.                                                                                                                               |
| A sandbox used only in staging                   | Two external systems, the real one and the sandbox, each with its `environments`, as are their interactions and the flow steps that use them.                                                         |
| A monolith with modules                          | The application as one component, its modules in `responsibilities`; interactions only where something outside calls it or it calls out.                                                              |
| A service owns its database                      | A relationship of type `owns` from the service to the data-store component.                                                                                                                           |
| An application deployed as several parts         | A system, with each part that runs on its own as a component naming it in `system`: the API, the workers, the database.                                                                               |
| A component replaced by a new one                | Both components, a relationship `replaces` from the new to the old one, the old one with `lifecycle: deprecated` while it still runs, and its interactions limited to the environments where it does. |
| A project shut down, its code mapped             | A component with `lifecycle: retired`, its interactions kept as they were.                                                                                                                            |
| An analytics, metrics or reporting tool          | A component with `peripheral: true`.                                                                                                                                                                  |
| The users of the system                          | Actors, each with an interaction to the client it uses.                                                                                                                                               |
| A fact from an old wiki page                     | A source of kind `document` with the date it was read as `capturedAt`, cited by the component; the viewer shows its age.                                                                              |
| Two sources disagree                             | The value you trust most on the entity, and the disagreement in a sentence in the coverage note.                                                                                                      |

## What the viewer shows from each part

| Part of the model                                       | Where it shows                                                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Components with `name`, `kind`, `summary`, technologies | Every diagram card, the inspector, the component page, and search (names, aliases, code names, infrastructure names, technology)                                                                       |
| Domains                                                 | The regions of the map, a domain's page and its summary, the scope beside the breadcrumbs, the domain filter, the traffic between domains                                                              |
| Systems and `system`                                    | A frame around the components of each system on the map, selectable as a whole; the system's page with its components and its interactions with the rest; the tree of pages and search                 |
| Interactions                                            | Every line and its label, the page of two components with where they meet in flows, the protocol filter                                                                                                |
| Documents and locators                                  | The contract pages (reference, graph, payloads, field index, text), who calls or receives each operation, search by operation, the operation card beside each flow step, the contract marks on the map |
| Data stores, tables, snapshots and `dataAccess`         | The data pages: diagram, matrix, focus, map and lists                                                                                                                                                  |
| Log sources                                             | The Logs section of each component's page: where to read its logs in the environment chosen, the filter for its lines and who else writes there                                                        |
| Resources and deployments                               | The deployment page (infrastructure, environment matrix, topology, hosting map), the deployment perspective of the C4 chart and the LikeC4 deployment views                                            |
| Flows and phases                                        | The flow pages: route on the map, swimlane, sequence diagram and lists, with the phases above them and the ways through each flow                                                                      |
| Terms and topics                                        | The glossary page and search                                                                                                                                                                           |
| Coverage and sources                                    | The coverage badges, the coverage filter, the inventory with its sources, and the details of each component                                                                                            |
| `lifecycle` and `peripheral`                            | Retired and peripheral components are off the map of the system and of a domain until the reader asks for them, and on their own page, in flows and in lists; a deprecated one is marked everywhere    |
| `environments` and `exceptEnvironments`                 | The environment chosen in the top bar leaves out, on every page, what does not exist there; what exists in some environments only is marked as such on cards, in lists and in the step details         |

## Checklist before sharing a model

- `npx domain-map validate` reports no errors, and every warning is understood.
- Names, summaries and descriptions follow [the conventions](#names-and-sentences).
- Every component has a `name`, a `summary`, a `kind` from the known list where one fits, and a
  domain, its own or its system's, unless [the domain rules](#domains) leave it out.
- Every interaction has a `name`, and `documentation` on every hop whose operation or message a
  document describes.
- Every covered component that others call has its contract in `documentation`, written from its
  routes when the repository has none, and the calls point at its operations; the validator warns
  with `missing-contract` otherwise.
- Every component takes part in an interaction, itself or through its parts, unless it truly
  talks to nothing.
- Flows of more than about ten steps have phases.
- Every component has its coverage, and the sources name their revision and the date they were
  read.
- IDs of entities that existed in the previous revision are unchanged, or listed in `formerIds`;
  `--previous` confirms it.
- The model's `revision` and `generatedAt` say which state of the system it describes.
- The model contains no secrets and nothing that must not leave the organization (see below).

## Extensions

Every object accepts extra members whose names start with `x-`, for example
`x-runbook: https://runbooks.example.com/ledger`. DomainMap keeps them and checks nothing inside
them; other tools can use them. Other unknown members are errors, which catches typos.

## Privacy

Models of real systems often contain internal names and details. Keep them out of public
repositories and issue trackers. DomainMap tools never send model content anywhere.

Never put secrets into a model: no passwords, tokens, keys, connection strings with credentials,
or personal data from databases. A snapshot describes the structure of a database, never its
rows. Contract documents copied from a running system sometimes carry example values or server
addresses; review them before embedding.
