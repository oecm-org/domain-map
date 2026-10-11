# Producer guide

This guide explains how to write a DomainMap dataset, by hand or with a tool. The
authoritative definition is the JSON Schema in
[packages/schema/spec/0.1/dataset.schema.yaml](../packages/schema/spec/0.1/dataset.schema.yaml);
the [feature tour](../examples/feature-tour/src/feature-tour.source.yaml) shows every part of
the format in one place.

## The dataset file

A dataset is one JSON or YAML file. It must be self-contained: viewers never fetch anything
that a dataset points to. The smallest useful dataset looks like this:

```yaml
specVersion: '0.1'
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

Quote the version in YAML: `specVersion: 0.1` would be read as a number.

Check a dataset with the command-line tool:

```sh
npx domain-map validate my-system.dataset.yaml
```

## Identifiers

Every object in the top-level collections has an `id`, and so do data entities and data
snapshots. IDs:

- use lowercase ASCII letters and digits separated by single hyphens (`orders-api`);
- are unique across the whole dataset, whatever the kind of object;
- never change once published, because links, saved views and comparisons rely on them.

Flow step IDs only need to be unique within their flow.

When something really must be renamed, keep the old ID in `formerIds` of the renamed object.
`domain-map validate new.yaml --previous old.yaml` warns about IDs that disappeared without
such an entry. Tools that generate datasets should derive IDs from stable natural keys (for
example repository, path and name), never from random values per run.

References are always explicit fields such as `componentId` or `sourceId`, and the validator
checks that each one points at an existing object of the right kind.

## Sections

| Section               | Contains                                                                |
| --------------------- | ----------------------------------------------------------------------- |
| `dataset`             | ID, name, revision, generation time, generator, staleness threshold     |
| `glossary`            | Business terms and the objects they relate to                           |
| `domains`             | Business domains, optionally nested with `parentId`                     |
| `environments`        | Production, staging and other environments                              |
| `repositories`        | Source repositories; one repository can hold several components         |
| `components`          | Services, clients, functions, jobs, data stores, brokers, channels, ... |
| `deploymentResources` | Where things run: accounts, regions, clusters, namespaces, VMs, ...     |
| `deployments`         | Which component runs on which resource in which environment             |
| `interactions`        | Communication: one use of one operation or message                      |
| `relationships`       | Everything that is not communication, such as ownership                 |
| `flows`               | Business scenarios as steps                                             |
| `documents`           | Embedded contract documents: OpenAPI, AsyncAPI, JSON Schema, ...        |
| `dataStores`          | Tables or collections, and their structure as known from each source    |
| `sources`             | Where facts come from: repositories and commits, exports, interviews    |
| `discoveryRuns`       | Discovery activities and what they covered                              |
| `evidence`            | Which source supports which fact, how confidently, and when it was seen |
| `contradictions`      | Facts that sources disagree about                                       |

All sections except `specVersion` and `dataset` are optional.

## Components

A component is anything that can be addressed in an architecture: a web client, a service, a
serverless function, a scheduled job, a database, a broker, a queue or topic, an external
system. Viewers label components with four things, so fill them in carefully:

- `name`: a human-readable name, not a code name;
- `purpose`: one sentence about what the component is for;
- `kind`: known values are `web-client`, `mobile-client`, `service`, `function`, `job`,
  `gateway`, `data-store`, `cache`, `broker`, `channel`, `external-system`, `library` and
  `unknown`; other values are allowed;
- `technology`: `language`, `runtime`, `framework`, `product` and `version`. A database shows
  its engine as `product`; a function shows its `language` and `runtime`.

Keep other names in their own searchable fields: `aliases`, `codenames`, `repositoryIds` and
`infrastructureIds`.

A dependency that is known to exist but could not be identified is still a component, marked
with `resolution: unresolved` and a `resolutionHint`. This is different from a reference to
an ID that does not exist, which is an error.

## Deployment

Deployment resources nest with `parentId`, so a cloud account can contain regions, a region
can contain clusters, and a cluster can contain namespaces; a data center can contain hosts
and VMs. `provider` says who operates a resource (for example `aws` or `on-premise`). A
deployment connects a component, a resource and optionally an environment:

```yaml
deploymentResources:
  - { id: shop-cluster, name: Shop cluster, kind: cluster, provider: aws }
  - { id: shop-namespace, name: shop, kind: namespace, provider: aws, parentId: shop-cluster }
deployments:
  - id: orders-api-in-production
    componentId: orders-api
    resourceId: shop-namespace
    environmentId: production
```

## Interactions

An interaction records one known use of one operation or message between two components. A
client that calls five endpoints of an API has five interactions; viewers group them.

The arrow always points the way the request or message travels:

- request-response: from the caller to the callee;
- messaging: from the producer to the channel, and from the channel to the consumer. Model
  queues and topics as components of kind `channel`, optionally with the broker as their
  `parentId`. Viewers can then show a producer-to-consumer connection "via" the channel,
  derived from the two recorded interactions.

Every interaction states `protocol` and `pattern`. Use `unknown` rather than leaving facts
out:

- `protocol`: lowercase application protocol such as `http`, `grpc`, `websocket`, `amqp`,
  `kafka`, `mqtt`, `sql`, `smtp`, `sftp`, `file` or `unknown`; product names belong in the
  component's technology, not here;
- `pattern`: `request-response`, `one-way`, `publish-subscribe`, `point-to-point`,
  `streaming`, `batch`, `polling`, `callback` or `unknown`;
- `direction`: `source-to-target` (the default), `bidirectional` or `unknown`.

Further fields:

- `targets` points at the operations or messages used (see
  [documentation targets](#documentation-targets));
- `environmentIds` limits an interaction to some environments; missing means all;
- `correlatesWith` links a callback or reply to the interaction it answers;
- `dataAccess` lists the tables or collections read or written.

Where a component runs and who owns which data are not interactions; record them as
`deployments` and `relationships`.

## Flows

A flow is a business scenario told as steps. Steps either use a recorded interaction or
describe an explicit action inside one component; they never invent connections.

| Step type     | Purpose                                                     |
| ------------- | ----------------------------------------------------------- |
| `interaction` | Uses an interaction; `leg` can pick its request or response |
| `action`      | Work inside one component                                   |
| `choice`      | Exactly one of several branches runs                        |
| `parallel`    | All branches run at the same time                           |
| `wait`        | Waits for an event, optionally with a `timeout`             |
| `subflow`     | Runs another flow                                           |
| `end`         | Ends the flow with an `outcome`                             |

Interaction, action and wait steps can carry `retry` and `onFailure`; interaction and action
steps can mark an `asyncBoundary`, after which processing continues asynchronously. Flows
derived from code describe supported scenarios, not observed executions.

## Documents

Contract documents are embedded unchanged, as text, in `content`. Supported formats are
`openapi`, `asyncapi`, `json-schema`, `avro`, `graphql`, `protobuf`, `markdown` and `other`.
Only references inside the same document (`#/...`) are resolved; external references are
reported and never fetched, so bundle them into the document when you produce the dataset.

For large datasets, write a source file whose documents use `contentFile` with a path
relative to the source, and let the bundler produce the self-contained dataset:

```sh
npx domain-map bundle my-system.source.yaml --output my-system.dataset.yaml
```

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
collections, ...) have stable IDs, a business `description`, and are what interactions refer
to in `dataAccess`. The structure lives in `snapshots`, one per source:

- `migrations`: the state the repository's migrations are expected to produce;
- `export`: the state of an environment at `capturedAt`;
- `documentation` and `inferred` for other sources.

Each snapshot lists `structures` with `fields`, `keys`, `indexes` and `relations`. Fields and
relations can state their own `basis` (`documented`, `declared`, `observed`, `inferred`,
`asserted`). Snapshots are not merged: viewers show their differences.

## Evidence and uncertainty

- `sources` say where facts come from: a repository and commit, a document version, a
  database export, an interview.
- `discoveryRuns` say how facts were collected (`manual`, `static-analysis`, `ai-assisted`,
  `log-correlation`, ...) and which objects were analyzed or excluded. Datasets describe the
  interactions that are known, not a guaranteed complete inventory.
- `evidence` links a subject (and optionally one `field`, as a JSON Pointer) to a source, with
  a `basis`, a `confidence` and the `observedAt` date. Confidence and freshness are kept
  apart: evidence older than `dataset.staleAfterDays` (180 by default) is shown as outdated,
  however confident it was.
- `contradictions` record attributes that sources disagree about. Keep your best value on the
  object itself and list every claim with its evidence; viewers show all of them.

## Extensions

Every object accepts extra properties whose names start with `x-`, for example
`x-team: payments`. Other unknown properties are errors, which catches typos.

## Versions and compatibility

`specVersion` names the format as MAJOR.MINOR. While the format is below 1.0, every minor
version is a separate format: tools either migrate a dataset or refuse it with a clear
message. From 1.0 on, newer minor versions only add optional things and load with warnings,
older major versions are migrated, and newer major versions are refused.

## Privacy

Datasets about real systems often contain internal names and details. Keep them out of
public repositories and issue trackers. DomainMap tools never send dataset content anywhere.
