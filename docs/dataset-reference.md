<!-- Generated from packages/schema/spec by packages/schema/scripts/build.ts. Do not edit; run `npm run build:schema`. -->

# Dataset reference

Every object and field of the DomainMap dataset format 0.9, as the
[schema](../packages/schema/spec/0.9/dataset.schema.yaml) defines them. The
[producer guide](producer-guide.md) explains how to use them, and the
[diagnostics](diagnostics.md) list the checks beyond the schema, such as references to
objects that do not exist.

Every object also accepts extension fields whose names start with `x-`, such as
`x-runbook: https://runbooks.example.com/ledger`. Any other field that is not listed is an
error.

## The dataset

A self-contained description of a software system: its components, where they run, how they interact, the business flows they support, their contract documents and data stores, how well each component is covered and the sources it rests on.

| Field                 | Type                                                | Required | Description                                                                                                                                                                                                                                 |
| --------------------- | --------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `specVersion`         | `0.9` (exactly)                                     | yes      | Version of the dataset format (MAJOR.MINOR).                                                                                                                                                                                                |
| `dataset`             | [Dataset information](#dataset-information)         | yes      |                                                                                                                                                                                                                                             |
| `glossary`            | list of [Glossary term](#glossary-term)             |          | Business terms with their definitions, linked to the objects they concern.                                                                                                                                                                  |
| `domains`             | list of [Domain](#domain)                           |          | Business domains that group components; nest them with parentId.                                                                                                                                                                            |
| `environments`        | list of [Environment](#environment)                 |          | The environments the system runs in, such as production and staging.                                                                                                                                                                        |
| `repositories`        | list of [Repository](#repository)                   |          | Source repositories; one repository can hold several components.                                                                                                                                                                            |
| `systems`             | list of [System](#system)                           |          | Groups of components that are built and run together to provide one capability, such as an application made of an API, a worker and their database. A system does not run on its own.                                                       |
| `components`          | list of [Component](#component)                     |          | Everything that can be addressed in the architecture: clients, services, functions, jobs, data stores, brokers, channels and external systems.                                                                                              |
| `deploymentResources` | list of [Deployment resource](#deployment-resource) |          | Where things run: accounts, regions, networks, clusters, namespaces, hosts and managed services.                                                                                                                                            |
| `deployments`         | list of [Deployment](#deployment)                   |          | Which component runs on which resource, in which environment.                                                                                                                                                                               |
| `logSources`          | list of [Log source](#log-source)                   |          | Where the logs of the components can be read: an index, a data stream, a data view or a log group of a log system, with the components that write to it and where it is in each environment. Metadata only: tools never query a log system. |
| `interactions`        | list of [Interaction](#interaction)                 |          | Communication between components, one per operation or message used.                                                                                                                                                                        |
| `relationships`       | list of [Relationship](#relationship)               |          | Relationships that are not communication, such as ownership or replacement.                                                                                                                                                                 |
| `flows`               | list of [Flow](#flow)                               |          | Business scenarios told as steps over the interactions.                                                                                                                                                                                     |
| `documents`           | list of [Document](#document)                       |          | Contract documents embedded as text: OpenAPI, AsyncAPI, JSON Schema, Avro, GraphQL, protobuf or Markdown.                                                                                                                                   |
| `dataStores`          | list of [Data store](#data-store)                   |          | The tables or collections of data-store components, and their structure as each source knows it.                                                                                                                                            |
| `sources`             | list of [Source](#source)                           |          | Where the facts come from: repositories at a commit, documents and anything else, each with the date it was read.                                                                                                                           |

## Dataset information

What the dataset is: its identity, revision and the tool that produced it.

Used in: top level `dataset`.

| Field         | Type                                     | Required | Description                                                                    |
| ------------- | ---------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| `id`          | ID                                       | yes      | Stable identifier of the dataset; viewers keep saved views per dataset ID.     |
| `name`        | string                                   | yes      | Human-readable name of the system, or of the part of it the dataset describes. |
| `description` | Markdown text                            |          | What the dataset covers and what it leaves out.                                |
| `revision`    | string                                   |          | Producer-defined revision label, for example a commit hash or a date.          |
| `generatedAt` | date or date-time                        |          | When the dataset was produced.                                                 |
| `generator`   | [object](#dataset-information-generator) |          | The tool that produced the dataset, if any.                                    |

### Dataset information generator

| Field     | Type   | Required | Description          |
| --------- | ------ | -------- | -------------------- |
| `name`    | string | yes      | Name of the tool.    |
| `version` | string |          | Version of the tool. |

## Glossary term

A business term, so that readers understand the words used in names and flows.

Used in: top level `glossary`.

| Field        | Type                                                 | Required | Description                                                                                                                                                                                                                              |
| ------------ | ---------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | ID                                                   | yes      |                                                                                                                                                                                                                                          |
| `term`       | string                                               | yes      | The term as people use it.                                                                                                                                                                                                               |
| `definition` | Markdown text                                        | yes      | What the term means in this business.                                                                                                                                                                                                    |
| `synonyms`   | list of strings                                      |          | Other words for the same thing, found by search.                                                                                                                                                                                         |
| `relatedIds` | list of IDs                                          |          | Objects this term is relevant to, such as components or flows.                                                                                                                                                                           |
| `topics`     | list of strings                                      |          | The subject areas the term belongs to, such as "Payments" or "Risk", in sentence case and spelled the same on every term, so that readers can list the terms of one topic.                                                               |
| `scope`      | one of `common`, `industry`, `company`               |          | Who uses the term with this meaning. common: everyone, in everyday language. industry: the trade or profession, the same in any company of it. company: this organisation only, such as its own jargon, product names and abbreviations. |
| `level`      | one of `basic`, `intermediate`, `advanced`, `expert` |          | How much prior knowledge the term takes. basic: general knowledge. intermediate: known to anyone who works in business or IT. advanced: known to people who work in this field. expert: narrow specialist knowledge.                     |
| `formerIds`  | list of IDs                                          |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                                                                                      |

## Domain

A business area that groups components, such as payments or customer accounts.

Used in: top level `domains`.

| Field         | Type            | Required | Description                                                                                                  |
| ------------- | --------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `id`          | ID              | yes      |                                                                                                              |
| `name`        | string          | yes      | The business capability, as a short noun phrase in sentence case, such as "Payments" or "Customer accounts". |
| `description` | Markdown text   |          | What the domain is about, in one or two sentences.                                                           |
| `parentId`    | ID              |          | The parent domain, for subdomains.                                                                           |
| `tags`        | list of strings |          | Free labels for grouping and for other tools; viewers do not use them yet.                                   |
| `formerIds`   | list of IDs     |          | Identifiers this object had before a rename, so links and saved views keep working.                          |

## Environment

An environment the system runs in.

Used in: top level `environments`.

| Field         | Type                                                           | Required | Description                                                                         |
| ------------- | -------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`          | ID                                                             | yes      |                                                                                     |
| `name`        | string                                                         | yes      | Human-readable name, such as Production.                                            |
| `kind`        | one of `production`, `staging`, `test`, `development`, `other` |          | What the environment is for.                                                        |
| `description` | Markdown text                                                  |          |                                                                                     |
| `formerIds`   | list of IDs                                                    |          | Identifiers this object had before a rename, so links and saved views keep working. |

## Repository

A source code repository.

Used in: top level `repositories`.

| Field           | Type            | Required | Description                                                                         |
| --------------- | --------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`            | ID              | yes      |                                                                                     |
| `name`          | string          | yes      | The name people know it by, for example its path.                                   |
| `url`           | URL             |          | Where people can open the repository.                                               |
| `defaultBranch` | string          |          | The branch facts are read from unless a source says otherwise.                      |
| `description`   | Markdown text   |          | What the repository contains.                                                       |
| `tags`          | list of strings |          | Free labels for grouping and for other tools; viewers do not use them yet.          |
| `formerIds`     | list of IDs     |          | Identifiers this object had before a rename, so links and saved views keep working. |

## System

A group of components that work together to provide one capability and are usually built and released together, such as an application made of an API, a worker and its database. A system does not run on its own: its components do, and their interactions are recorded on them. Viewers draw it as a frame around its components and count their interactions with the rest as its own.

Used in: top level `systems`.

| Field           | Type                  | Required | Description                                                                                                                                                           |
| --------------- | --------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | ID                    | yes      |                                                                                                                                                                       |
| `name`          | string                | yes      | The name people use for it, in sentence case, without technical prefixes or suffixes, such as "Order management" or "Ledger".                                         |
| `purpose`       | string                |          | One sentence about what the system is for, starting with a verb in the third person and ending with a full stop, such as "Takes orders and hands them to fulfilment." |
| `description`   | Markdown text         |          | More than the purpose, such as how its components share the work.                                                                                                     |
| `domainId`      | ID                    |          | The domain the system serves. Its components serve the same domain and name it too.                                                                                   |
| `repositoryIds` | list of IDs           |          | Repositories that hold the code of the system as a whole.                                                                                                             |
| `aliases`       | list of strings       |          | Other names people use for it, such as a project name, found by search.                                                                                               |
| `sourceIds`     | list of IDs           |          | The sources the system's description rests on.                                                                                                                        |
| `links`         | list of [Link](#link) |          | Links to further documentation, opened only when clicked.                                                                                                             |
| `tags`          | list of strings       |          | Free labels for grouping and for other tools; viewers do not use them yet.                                                                                            |
| `formerIds`     | list of IDs           |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                   |

## Link

A labeled link to further information.

Used in: [System](#system) `links`, [Component](#component) `links`, [Log source](#log-source) `links`.

| Field   | Type   | Required | Description          |
| ------- | ------ | -------- | -------------------- |
| `label` | string | yes      | What the link opens. |
| `url`   | URL    | yes      |                      |

## Component

Anything that runs or keeps data on its own and can be addressed in the architecture: a client, a service, a function, a job, a data store, a broker, a channel or an external system. Modules inside one process are not components of their own.

Used in: top level `components`.

| Field                  | Type                                                  | Required | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                   | ID                                                    | yes      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `name`                 | string                                                | yes      | The name people use for it, in sentence case, without technical prefixes or suffixes, environment or version, such as "Transfer service" or "Order database". The primary label everywhere.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `kind`                 | string                                                | yes      | What the component is. Known values: web-client and mobile-client (what users run), service (a long-running backend), function (serverless code run per event), job (runs on a schedule or by hand), gateway (routes calls from clients to services), data-store (a database or file store that keeps data), cache (keeps copies to answer faster), broker (a message broker itself), channel (a topic or queue in a broker), external-system (run by someone else), library (shared code not deployed on its own), unknown (known to exist, kind not identified). Other values are allowed and shown as given; prefer a known one. |
| `purpose`              | string                                                |          | One sentence about what the component is for, starting with a verb in the third person and ending with a full stop, such as "Keeps each customer's wallets and balances." Shown next to its name.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `description`          | Markdown text                                         |          | More than the purpose: what the component does, how and why.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `responsibilities`     | list of strings                                       |          | What the component is responsible for, one short item each.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `technology`           | [Technology](#technology)                             |          | What the component is built with or runs on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `domainId`             | ID                                                    |          | The domain whose business capability the component serves. Leave it out only for a broker or channel that several domains share, an external system, or a dependency not identified yet.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `systemId`             | ID                                                    |          | The system the component is part of, when it is one of several components built and run together, such as the API and the worker of one application.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `parentId`             | ID                                                    |          | The component this one lives in, such as the broker a channel belongs to. Parts of an application that run on their own belong to a system instead (systemId).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `repositoryIds`        | list of IDs                                           |          | Repositories that hold its code or configuration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `aliases`              | list of strings                                       |          | Other names people use for it, found by search.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `codenames`            | list of strings                                       |          | Internal code names, found by search.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `infrastructureIds`    | list of strings                                       |          | Identifiers used by infrastructure, such as resource or service account names.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `coverage`             | [Coverage](#coverage)                                 |          | How well a component is known. covered: its own code or configuration was analyzed. partial: it is described well enough, but from indirect sources such as its callers, its contracts or documents. uncovered: it is known to exist, but nothing specific enough is known yet. Its interactions, data stores and contracts take their coverage from it. One of `covered`, `partial`, `uncovered`.                                                                                                                                                                                                                                  |
| `coverageNote`         | Markdown text                                         |          | What the coverage rests on or what is missing, for example the host name a dependency was seen under, or two sources that disagree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `lifecycle`            | one of `active`, `deprecated`, `retired`              |          | Whether the component is in use. active, the default: it runs as part of the system. deprecated: it still runs but is being replaced or phased out. retired: it no longer runs and stays in the dataset for its history, such as a legacy project mapped after it was shut down. Viewers leave retired components off the map of the system unless asked.                                                                                                                                                                                                                                                                           |
| `peripheral`           | boolean                                               |          | True for a component that supports the system without being part of its architecture, such as a web analytics or a reporting tool. Viewers leave it off the map of the system unless asked, and show it wherever it takes part, such as in a flow. Default false.                                                                                                                                                                                                                                                                                                                                                                   |
| `environmentIds`       | [Present in](#present-in)                             |          |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `exceptEnvironmentIds` | [Absent from](#absent-from)                           |          |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `sourceIds`            | list of IDs                                           |          | The sources the component's description rests on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `documentation`        | list of [Documentation target](#documentation-target) |          | Contract documents, or parts of them, that describe what the component offers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `links`                | list of [Link](#link)                                 |          | Links to further documentation, opened only when clicked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `tags`                 | list of strings                                       |          | Free labels for grouping and for other tools; viewers do not use them yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `formerIds`            | list of IDs                                           |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Technology

What a component is built with or runs on. Viewers show the product, or the language with its runtime and framework.

Used in: [Component](#component) `technology`.

| Field       | Type   | Required | Description                                                              |
| ----------- | ------ | -------- | ------------------------------------------------------------------------ |
| `language`  | string |          | Programming language, for example Kotlin or Python.                      |
| `runtime`   | string |          | Runtime, for example JVM 21 or Node.js 22.                               |
| `framework` | string |          | Main framework, for example Spring Boot or FastAPI.                      |
| `product`   | string |          | A product or managed service, for example a database engine or a broker. |
| `version`   | string |          | Version of the product, or of the runtime when there is no product.      |

## Coverage

How well a component is known. covered: its own code or configuration was analyzed. partial: it is described well enough, but from indirect sources such as its callers, its contracts or documents. uncovered: it is known to exist, but nothing specific enough is known yet. Its interactions, data stores and contracts take their coverage from it.

Used in: [Component](#component) `coverage`.

## Present in

The environments it exists in, when it does not exist in all of them, such as a sandbox only in staging. Leave it out when it exists everywhere; not together with exceptEnvironmentIds.

Used in: [Component](#component) `environmentIds`, [Log name](#log-name) `environmentIds`, [Interaction](#interaction) `environmentIds`, [Interaction step](#interaction-step) `environmentIds`, [Action step](#action-step) `environmentIds`, [Choice step](#choice-step) `environmentIds`, [Parallel step](#parallel-step) `environmentIds`, [Wait step](#wait-step) `environmentIds`, [Subflow step](#subflow-step) `environmentIds`, [End step](#end-step) `environmentIds`, [Flow](#flow) `environmentIds`.

## Absent from

The environments it does not exist in, when it exists in all the others, such as a fraud check switched off in test. Environments mostly match, so this is usually the shorter way to say it; not together with environmentIds.

Used in: [Component](#component) `exceptEnvironmentIds`, [Log name](#log-name) `exceptEnvironmentIds`, [Interaction](#interaction) `exceptEnvironmentIds`, [Interaction step](#interaction-step) `exceptEnvironmentIds`, [Action step](#action-step) `exceptEnvironmentIds`, [Choice step](#choice-step) `exceptEnvironmentIds`, [Parallel step](#parallel-step) `exceptEnvironmentIds`, [Wait step](#wait-step) `exceptEnvironmentIds`, [Subflow step](#subflow-step) `exceptEnvironmentIds`, [End step](#end-step) `exceptEnvironmentIds`, [Flow](#flow) `exceptEnvironmentIds`.

## Documentation target

Points at a document, or at one operation, message or fragment inside it. Use at most one of: operationId, method with path, channel (optionally with message), pointer.

Used in: [Component](#component) `documentation`, [Interaction](#interaction) `targets`.

| Field         | Type                                                                                | Required | Description                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `documentId`  | ID                                                                                  | yes      | The document.                                                                                                                                                |
| `operationId` | string                                                                              |          | OpenAPI operationId, or AsyncAPI operation ID (3.x key, 2.x operationId).                                                                                    |
| `method`      | one of `get`, `put`, `post`, `delete`, `options`, `head`, `patch`, `trace`, `query` |          | OpenAPI HTTP method, together with path.                                                                                                                     |
| `path`        | string                                                                              |          | OpenAPI path template, together with method. Matches `^/`.                                                                                                   |
| `channel`     | string                                                                              |          | AsyncAPI channel (3.x channel key, 2.x channel name).                                                                                                        |
| `message`     | string                                                                              |          | AsyncAPI message key within the channel; requires channel.                                                                                                   |
| `pointer`     | string                                                                              |          | JSON Pointer into the document, for example /components/schemas/Order. Matches `^/`.                                                                         |
| `label`       | string                                                                              |          | A name for the target, shown to readers. In formats without the locators above, such as protobuf or Markdown, it names the place, for example a gRPC method. |

`method` needs `path`.
`path` needs `method`.
`message` needs `channel`.

## Deployment resource

Something components run on or in: an account, a region, a network, a cluster, a namespace, a host or a managed service.

Used in: top level `deploymentResources`.

| Field               | Type            | Required | Description                                                                                                                                                 |
| ------------------- | --------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                | ID              | yes      |                                                                                                                                                             |
| `name`              | string          | yes      | Human-readable name.                                                                                                                                        |
| `kind`              | string          | yes      | Known values: cloud-account, region, network, datacenter, cluster, namespace, workload, function, vm, host, managed-database, managed-queue, bucket, other. |
| `provider`          | string          |          | Who operates the resource, for example aws, azure, gcp or on-premise.                                                                                       |
| `parentId`          | ID              |          | The resource this one is nested in, for example the cluster of a namespace.                                                                                 |
| `environmentId`     | ID              |          | The environment the resource belongs to, when it serves only one.                                                                                           |
| `description`       | Markdown text   |          | What the resource is.                                                                                                                                       |
| `infrastructureIds` | list of strings |          | Identifiers used by infrastructure, such as account numbers or resource names.                                                                              |
| `tags`              | list of strings |          | Free labels for grouping and for other tools; viewers do not use them yet.                                                                                  |
| `formerIds`         | list of IDs     |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                         |

## Deployment

A component running on a resource, in one environment or in all of them.

Used in: top level `deployments`.

| Field           | Type          | Required | Description                                                                                                                                                                   |
| --------------- | ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | ID            | yes      |                                                                                                                                                                               |
| `componentId`   | ID            | yes      | The component that runs.                                                                                                                                                      |
| `resourceId`    | ID            | yes      | The resource it runs on, as deep as known: a namespace rather than its cluster.                                                                                               |
| `environmentId` | ID            |          | The environment of this deployment; missing means every environment.                                                                                                          |
| `version`       | string        |          | The version that runs there, as the deployment names it, such as an image tag or the app version of a chart. Viewers compare it with the version the description was read at. |
| `description`   | Markdown text |          | Details such as the number of instances or how it is started.                                                                                                                 |

## Log source

A place in a log system where components write their logs, such as an Elasticsearch data stream that several services share, told apart by a field.

Used in: top level `logSources`.

| Field         | Type                              | Required | Description                                                                                                                                                                 |
| ------------- | --------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | ID                                | yes      |                                                                                                                                                                             |
| `system`      | string                            | yes      | The log system. Known values: elasticsearch, opensearch, loki, cloudwatch, splunk, other.                                                                                   |
| `kind`        | string                            | yes      | What it is in that system. Known values: index, index-pattern, data-stream, data-view, log-group, stream, other.                                                            |
| `field`       | string                            |          | The field that tells the writers apart when they share the place, such as service.name; each writer gives its value. Leave it out when every writer has a place of its own. |
| `writers`     | list of [Log writer](#log-writer) | yes      | The components that write to it. At least 1 item.                                                                                                                           |
| `names`       | list of [Log name](#log-name)     | yes      | What it is called in each environment: one name without environments when it is called the same everywhere. At least 1 item.                                                |
| `description` | Markdown text                     |          | What it holds, such as which logs and for how long.                                                                                                                         |
| `links`       | list of [Link](#link)             |          | Further documentation, such as a runbook; opened only when clicked.                                                                                                         |
| `formerIds`   | list of IDs                       |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                         |

## Log writer

A component that writes to a log source, and how its lines are found there.

Used in: [Log source](#log-source) `writers`.

| Field         | Type   | Required | Description                                                                                   |
| ------------- | ------ | -------- | --------------------------------------------------------------------------------------------- |
| `componentId` | ID     | yes      | The component that writes.                                                                    |
| `value`       | string |          | What the log source's field says for this component, such as wallet-service for service.name. |

## Log name

The name of a log source in the environments it applies to: every environment when none is given.

Used in: [Log source](#log-source) `names`.

| Field                  | Type                        | Required | Description                                                                                          |
| ---------------------- | --------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `name`                 | string                      | yes      | What to pick or type in the log system, such as an index pattern, a data stream or a log group name. |
| `environmentIds`       | [Present in](#present-in)   |          |                                                                                                      |
| `exceptEnvironmentIds` | [Absent from](#absent-from) |          |                                                                                                      |
| `url`                  | URL                         |          | Where to read it, such as a Kibana Discover view; opened only when a user clicks it.                 |

## Interaction

One known use of one operation or message between two components. The arrow points the way the request or message travels: from the caller to the callee, from a producer to a channel, and from a channel to a consumer.

Used in: top level `interactions`.

| Field                  | Type                                                                                                                                | Required | Description                                                                                                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                   | ID                                                                                                                                  | yes      |                                                                                                                                                                                                                                                  |
| `sourceId`             | ID                                                                                                                                  | yes      | The component that sends the request or message.                                                                                                                                                                                                 |
| `targetId`             | ID                                                                                                                                  | yes      | The component that receives it.                                                                                                                                                                                                                  |
| `name`                 | string                                                                                                                              |          | A short label in sentence case: for a request, what it asks for as a verb phrase ("Reserve stock"); for a message, the event it carries ("Order placed"), the same on both sides of the channel. Not the operation ID, which belongs in targets. |
| `description`          | Markdown text                                                                                                                       |          | What the interaction is for, when the name does not say.                                                                                                                                                                                         |
| `protocol`             | string                                                                                                                              | yes      | Application protocol in lowercase, or unknown. Known values: http, grpc, websocket, amqp, kafka, mqtt, sql, smtp, sftp, file, unknown.                                                                                                           |
| `pattern`              | one of `request-response`, `one-way`, `publish-subscribe`, `point-to-point`, `streaming`, `batch`, `polling`, `callback`, `unknown` | yes      | How the communication works: a request with a response, a message without one, a message to a topic or to a queue, a stream, a batch transfer, polling, or a callback.                                                                           |
| `direction`            | one of `source-to-target`, `bidirectional`, `unknown`                                                                               |          | Whether data flows one way or both ways; the arrow always follows the request or message. Default `source-to-target`.                                                                                                                            |
| `targets`              | list of [Documentation target](#documentation-target)                                                                               |          | The operations or messages this interaction uses. Give them whenever a document describes them, on every hop: from a client and from a gateway, from a producer and to a consumer. Who calls or receives an operation is read from them.         |
| `environmentIds`       | [Present in](#present-in)                                                                                                           |          |                                                                                                                                                                                                                                                  |
| `exceptEnvironmentIds` | [Absent from](#absent-from)                                                                                                         |          |                                                                                                                                                                                                                                                  |
| `correlatesWith`       | ID                                                                                                                                  |          | The interaction this one answers, for example the request of a callback.                                                                                                                                                                         |
| `dataAccess`           | list of [Data access](#data-access)                                                                                                 |          | The tables or collections it reads or writes, for interactions with a data store.                                                                                                                                                                |
| `tags`                 | list of strings                                                                                                                     |          | Free labels for grouping and for other tools; viewers do not use them yet.                                                                                                                                                                       |
| `formerIds`            | list of IDs                                                                                                                         |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                                                                                              |

## Data access

One table or collection that an interaction reads or writes.

Used in: [Interaction](#interaction) `dataAccess`.

| Field         | Type                                 | Required | Description                                               |
| ------------- | ------------------------------------ | -------- | --------------------------------------------------------- |
| `entityId`    | ID                                   | yes      | A table, collection or other data entity of a data store. |
| `mode`        | one of `read`, `write`, `read-write` | yes      | Whether the interaction reads, writes, or both.           |
| `description` | Markdown text                        |          | What is read or written, when the names do not say.       |

## Relationship

A relationship that is not communication, such as ownership.

Used in: top level `relationships`.

| Field         | Type          | Required | Description                                                                         |
| ------------- | ------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`          | ID            | yes      |                                                                                     |
| `kind`        | string        | yes      | Known values: owns, depends-on, replaces, related-to.                               |
| `sourceId`    | ID            | yes      | The object the relationship starts at, for example the owner.                       |
| `targetId`    | ID            | yes      | The object it points to, for example what is owned.                                 |
| `description` | Markdown text |          | Details of the relationship.                                                        |
| `formerIds`   | list of IDs   |          | Identifiers this object had before a rename, so links and saved views keep working. |

## Flow

A named business scenario. Flows derived from code describe supported scenarios, not observed executions.

Used in: top level `flows`.

| Field                  | Type                        | Required | Description                                                                                                                                                                                                                                                     |
| ---------------------- | --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                   | ID                          | yes      |                                                                                                                                                                                                                                                                 |
| `name`                 | string                      | yes      | What happens, as a phrase in sentence case starting with a verb, such as "Add money from a card".                                                                                                                                                               |
| `description`          | Markdown text               |          |                                                                                                                                                                                                                                                                 |
| `trigger`              | string                      |          | What starts the flow, in one sentence.                                                                                                                                                                                                                          |
| `environmentIds`       | [Present in](#present-in)   |          |                                                                                                                                                                                                                                                                 |
| `exceptEnvironmentIds` | [Absent from](#absent-from) |          |                                                                                                                                                                                                                                                                 |
| `steps`                | list of [Step](#step)       | yes      | The steps, in order. At least 1 item.                                                                                                                                                                                                                           |
| `phases`               | list of [Phase](#phase)     |          | The main stages of the flow's story, in order, for an outline before the steps. Each starts with a step and lasts until the next one starts; the first starts with the first step. Optional; worth giving a flow of more than about ten steps. At least 1 item. |
| `tags`                 | list of strings             |          | Free labels for grouping and for other tools; viewers do not use them yet.                                                                                                                                                                                      |
| `formerIds`            | list of IDs                 |          | Identifiers this object had before a rename, so links and saved views keep working.                                                                                                                                                                             |

## Step

Used in: [Failure path](#failure-path) `steps`, [Choice step](#choice-step) `branches.steps`, [Parallel step](#parallel-step) `branches.steps`, [Flow](#flow) `steps`.

One of the following, told apart by `type`: [Interaction step](#interaction-step), [Action step](#action-step), [Choice step](#choice-step), [Parallel step](#parallel-step), [Wait step](#wait-step), [Subflow step](#subflow-step), [End step](#end-step).

## Interaction step

A step that uses a recorded interaction.

Used in: [Step](#step) ``.

| Field                  | Type                          | Required | Description                                                                                                                                     |
| ---------------------- | ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                 | `interaction` (exactly)       | yes      |                                                                                                                                                 |
| `id`                   | ID                            | yes      |                                                                                                                                                 |
| `environmentIds`       | [Present in](#present-in)     |          |                                                                                                                                                 |
| `exceptEnvironmentIds` | [Absent from](#absent-from)   |          |                                                                                                                                                 |
| `interactionId`        | ID                            | yes      |                                                                                                                                                 |
| `leg`                  | one of `request`, `response`  |          | Which leg of a request-response interaction the step shows.                                                                                     |
| `description`          | Markdown text                 |          | What happens in this step, in one sentence in business terms and the present tense, such as "The web wallet sends the amount and a card token." |
| `asyncBoundary`        | boolean                       |          | Processing continues asynchronously after this step.                                                                                            |
| `retry`                | [Retry policy](#retry-policy) |          | How the step is tried again.                                                                                                                    |
| `onFailure`            | [Failure path](#failure-path) |          | What happens when the step fails for good.                                                                                                      |

## Retry policy

How a step is tried again after a failure.

Used in: [Interaction step](#interaction-step) `retry`, [Action step](#action-step) `retry`.

| Field         | Type          | Required | Description                                                     |
| ------------- | ------------- | -------- | --------------------------------------------------------------- |
| `maxAttempts` | integer       |          | How many attempts in total, the first one included. At least 1. |
| `backoff`     | string        |          | For example "exponential, starting at 1 second".                |
| `description` | Markdown text |          | Anything else about the retries.                                |

## Failure path

What happens when a step fails for good: steps of their own, often ending in failure.

Used in: [Interaction step](#interaction-step) `onFailure`, [Action step](#action-step) `onFailure`, [Wait step](#wait-step) `onFailure`.

| Field         | Type                  | Required | Description                                     |
| ------------- | --------------------- | -------- | ----------------------------------------------- |
| `description` | Markdown text         |          | When this path is taken.                        |
| `steps`       | list of [Step](#step) | yes      | The steps of the failure path. At least 1 item. |

## Action step

Work done inside one component, without communication.

Used in: [Step](#step) ``.

| Field                  | Type                          | Required | Description                                                                                                             |
| ---------------------- | ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `type`                 | `action` (exactly)            | yes      |                                                                                                                         |
| `id`                   | ID                            | yes      |                                                                                                                         |
| `environmentIds`       | [Present in](#present-in)     |          |                                                                                                                         |
| `exceptEnvironmentIds` | [Absent from](#absent-from)   |          |                                                                                                                         |
| `componentId`          | ID                            | yes      | The component that does the work.                                                                                       |
| `description`          | Markdown text                 | yes      | What the component does, in one sentence in business terms and the present tense, such as "Marks the top-up as failed." |
| `asyncBoundary`        | boolean                       |          | Processing continues asynchronously after this step.                                                                    |
| `retry`                | [Retry policy](#retry-policy) |          | How the step is tried again.                                                                                            |
| `onFailure`            | [Failure path](#failure-path) |          | What happens when the step fails for good.                                                                              |

## Choice step

Exactly one branch runs, depending on its condition.

Used in: [Step](#step) ``.

| Field                  | Type                                    | Required | Description                                                                      |
| ---------------------- | --------------------------------------- | -------- | -------------------------------------------------------------------------------- |
| `type`                 | `choice` (exactly)                      | yes      |                                                                                  |
| `id`                   | ID                                      | yes      |                                                                                  |
| `environmentIds`       | [Present in](#present-in)               |          |                                                                                  |
| `exceptEnvironmentIds` | [Absent from](#absent-from)             |          |                                                                                  |
| `description`          | Markdown text                           |          | What is decided, as a question or a sentence, such as "Is the payment approved?" |
| `branches`             | list of [object](#choice-step-branches) | yes      | The branches, each with its condition. At least 1 item.                          |

### Choice step branches

| Field       | Type                  | Required | Description                                                                                                                                                        |
| ----------- | --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `condition` | string                | yes      | When this branch runs, as a short statement such as "Approved" or "Rejected by risk rules". A business decision; a technical failure is the onFailure of its step. |
| `steps`     | list of [Step](#step) | yes      | The steps of the branch.                                                                                                                                           |

## Parallel step

All branches run at the same time; the flow continues when all are done.

Used in: [Step](#step) ``.

| Field                  | Type                                      | Required | Description                                               |
| ---------------------- | ----------------------------------------- | -------- | --------------------------------------------------------- |
| `type`                 | `parallel` (exactly)                      | yes      |                                                           |
| `id`                   | ID                                        | yes      |                                                           |
| `environmentIds`       | [Present in](#present-in)                 |          |                                                           |
| `exceptEnvironmentIds` | [Absent from](#absent-from)               |          |                                                           |
| `description`          | Markdown text                             |          | What runs at the same time.                               |
| `branches`             | list of [object](#parallel-step-branches) | yes      | The branches that run at the same time. At least 2 items. |

### Parallel step branches

| Field   | Type                  | Required | Description                               |
| ------- | --------------------- | -------- | ----------------------------------------- |
| `name`  | string                |          | A name for the branch.                    |
| `steps` | list of [Step](#step) | yes      | The steps of the branch. At least 1 item. |

## Wait step

The flow waits for an event, for example a delayed callback.

Used in: [Step](#step) ``.

| Field                  | Type                          | Required | Description                           |
| ---------------------- | ----------------------------- | -------- | ------------------------------------- |
| `type`                 | `wait` (exactly)              | yes      |                                       |
| `id`                   | ID                            | yes      |                                       |
| `environmentIds`       | [Present in](#present-in)     |          |                                       |
| `exceptEnvironmentIds` | [Absent from](#absent-from)   |          |                                       |
| `description`          | Markdown text                 | yes      | What the flow waits for.              |
| `timeout`              | string                        |          | For example "15 minutes".             |
| `onFailure`            | [Failure path](#failure-path) |          | What happens when the wait times out. |

## Subflow step

Runs another flow at this point.

Used in: [Step](#step) ``.

| Field                  | Type                        | Required | Description                |
| ---------------------- | --------------------------- | -------- | -------------------------- |
| `type`                 | `subflow` (exactly)         | yes      |                            |
| `id`                   | ID                          | yes      |                            |
| `environmentIds`       | [Present in](#present-in)   |          |                            |
| `exceptEnvironmentIds` | [Absent from](#absent-from) |          |                            |
| `flowId`               | ID                          | yes      | The flow that runs.        |
| `description`          | Markdown text               |          | Why the subflow runs here. |

## End step

The flow ends here.

Used in: [Step](#step) ``.

| Field                  | Type                                     | Required | Description                  |
| ---------------------- | ---------------------------------------- | -------- | ---------------------------- |
| `type`                 | `end` (exactly)                          | yes      |                              |
| `id`                   | ID                                       | yes      |                              |
| `environmentIds`       | [Present in](#present-in)                |          |                              |
| `exceptEnvironmentIds` | [Absent from](#absent-from)              |          |                              |
| `outcome`              | one of `success`, `failure`, `cancelled` | yes      | How the flow ends.           |
| `description`          | Markdown text                            |          | What the outcome means here. |

## Phase

A main stage of a flow. A step belongs to the last phase that starts at or before it in the order the steps are written, branches and failure paths included; the steps of a subflow belong to the phase of the subflow step.

Used in: [Flow](#flow) `phases`.

| Field         | Type          | Required | Description                                                                                                |
| ------------- | ------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `id`          | ID            | yes      | Unique within the flow.                                                                                    |
| `name`        | string        | yes      | A few words in business terms, such as "Payment initiation".                                               |
| `description` | Markdown text |          | What the stage achieves, in one or two sentences.                                                          |
| `startStepId` | ID            | yes      | The step the phase starts with, at any depth of the flow. Phases start in the order the steps are written. |

## Document

A contract document embedded as text, such as an OpenAPI or AsyncAPI document.

Used in: top level `documents`.

| Field             | Type                                                                                            | Required | Description                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | ID                                                                                              | yes      |                                                                                                                                         |
| `name`            | string                                                                                          | yes      | Human-readable name.                                                                                                                    |
| `format`          | one of `openapi`, `asyncapi`, `json-schema`, `avro`, `graphql`, `protobuf`, `markdown`, `other` | yes      | The format of the content.                                                                                                              |
| `formatVersion`   | string                                                                                          |          | Version of the format, for example 3.1.0 for OpenAPI.                                                                                   |
| `documentVersion` | string                                                                                          |          | Version of the document itself, for example its info.version.                                                                           |
| `mediaType`       | one of `application/json`, `application/yaml`, `text/markdown`, `text/plain`                    |          | How the content is written.                                                                                                             |
| `content`         | string                                                                                          | yes      | The document, unchanged, in its own format. Only internal references (#/...) are resolved; anything else is reported and never fetched. |
| `sourceId`        | ID                                                                                              |          | The source the document was taken from.                                                                                                 |
| `description`     | Markdown text                                                                                   |          | What the document covers.                                                                                                               |
| `formerIds`       | list of IDs                                                                                     |          | Identifiers this object had before a rename, so links and saved views keep working.                                                     |

## Data store

The data of one data-store component: its entities, and their structure as each source knows it.

Used in: top level `dataStores`.

| Field           | Type                                    | Required | Description                                                                         |
| --------------- | --------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`            | ID                                      | yes      |                                                                                     |
| `componentId`   | ID                                      | yes      | The component (usually of kind data-store) that this metadata describes.            |
| `engine`        | string                                  | yes      | For example postgresql, mysql, dynamodb or mongodb.                                 |
| `engineVersion` | string                                  |          | Version of the engine, for example 16.                                              |
| `description`   | Markdown text                           |          | What the store holds.                                                               |
| `entities`      | list of [Data entity](#data-entity)     | yes      | Its tables, collections or other entities.                                          |
| `snapshots`     | list of [Data snapshot](#data-snapshot) |          | Its structure as each source knows it; viewers show where they differ.              |
| `formerIds`     | list of IDs                             |          | Identifiers this object had before a rename, so links and saved views keep working. |

## Data entity

A table, view, collection or other unit of data in a data store.

Used in: [Data store](#data-store) `entities`.

| Field         | Type          | Required | Description                                                                         |
| ------------- | ------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`          | ID            | yes      |                                                                                     |
| `name`        | string        | yes      | The name the store uses, without the namespace.                                     |
| `kind`        | string        |          | Known values: table, view, collection, key-space, topic, file.                      |
| `namespace`   | string        |          | Schema, database or keyspace that contains the entity.                              |
| `description` | Markdown text |          | The business meaning of the data.                                                   |
| `formerIds`   | list of IDs   |          | Identifiers this object had before a rename, so links and saved views keep working. |

## Data snapshot

The structure of a data store as known from one source: the expected state from migrations, the captured state of an environment from an export, documentation, or inference.

Used in: [Data store](#data-store) `snapshots`.

| Field           | Type                                                       | Required | Description                                                                                                                                     |
| --------------- | ---------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | ID                                                         | yes      |                                                                                                                                                 |
| `origin`        | one of `migrations`, `export`, `documentation`, `inferred` | yes      | Where the structure comes from: migrations (the expected state), an export (the captured state of an environment), documentation, or inference. |
| `environmentId` | ID                                                         |          | The environment an export was captured from.                                                                                                    |
| `capturedAt`    | date or date-time                                          |          | When an export was captured.                                                                                                                    |
| `sourceId`      | ID                                                         |          | The source of the snapshot.                                                                                                                     |
| `description`   | Markdown text                                              |          | Details such as the migration version.                                                                                                          |
| `structures`    | list of [Entity structure](#entity-structure)              | yes      | The structure of each entity the source describes.                                                                                              |

## Entity structure

The structure of one data entity in one snapshot. Leave out fields when the source does not list them; viewers then show them as unknown, not as missing.

Used in: [Data snapshot](#data-snapshot) `structures`.

| Field       | Type                          | Required | Description                                   |
| ----------- | ----------------------------- | -------- | --------------------------------------------- |
| `entityId`  | ID                            | yes      | The entity described.                         |
| `fields`    | list of [Field](#field)       |          | Its fields, in the order of the store.        |
| `keys`      | list of [Key](#key)           |          | Its primary, unique and foreign keys.         |
| `indexes`   | list of [Index](#index)       |          | Its indexes.                                  |
| `relations` | list of [Relation](#relation) |          | Links to other entities that no key enforces. |

## Field

A field, column or attribute of a data entity.

Used in: [Entity structure](#entity-structure) `fields`.

| Field         | Type            | Required | Description                                                                                                                                  |
| ------------- | --------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | string          | yes      | The name the store uses.                                                                                                                     |
| `type`        | string          | yes      | The type as the store states it, for example uuid or numeric(19,4).                                                                          |
| `nullable`    | boolean         |          | Whether the field can be empty. Viewers treat a missing value as "can be empty".                                                             |
| `default`     | string          |          | The default value, as the store states it.                                                                                                   |
| `description` | Markdown text   |          | The business meaning of the field.                                                                                                           |
| `basis`       | [Basis](#basis) |          | How this field is known, when it differs from the rest of its snapshot. One of `documented`, `declared`, `observed`, `inferred`, `asserted`. |

## Key

A primary, unique or foreign key of a data entity.

Used in: [Entity structure](#entity-structure) `keys`.

| Field         | Type                                  | Required | Description                                         |
| ------------- | ------------------------------------- | -------- | --------------------------------------------------- |
| `name`        | string                                |          | The name of the key or constraint in the store.     |
| `kind`        | one of `primary`, `unique`, `foreign` | yes      | What kind of key.                                   |
| `fields`      | list of string                        | yes      | The fields of the key, in order. At least 1 item.   |
| `references`  | [Entity reference](#entity-reference) |          | The referenced entity and fields, for foreign keys. |
| `description` | Markdown text                         |          | Why the key exists.                                 |

## Entity reference

The fields of another data entity that a key or a relation points to.

Used in: [Key](#key) `references`, [Relation](#relation) `references`.

| Field      | Type           | Required | Description                                                       |
| ---------- | -------------- | -------- | ----------------------------------------------------------------- |
| `entityId` | ID             | yes      | The entity pointed to.                                            |
| `fields`   | list of string | yes      | Its fields, in the order of the pointing fields. At least 1 item. |

## Index

An index of a data entity.

Used in: [Entity structure](#entity-structure) `indexes`.

| Field         | Type           | Required | Description                                    |
| ------------- | -------------- | -------- | ---------------------------------------------- |
| `name`        | string         | yes      | The name of the index in the store.            |
| `fields`      | list of string | yes      | The indexed fields, in order. At least 1 item. |
| `unique`      | boolean        |          | Whether the index enforces uniqueness.         |
| `method`      | string         |          | Index method, for example btree, hash or gin.  |
| `description` | Markdown text  |          | Why the index exists.                          |

## Relation

A relationship between entities that is not necessarily enforced by a key.

Used in: [Entity structure](#entity-structure) `relations`.

| Field         | Type                                                              | Required | Description                                                                                                                      |
| ------------- | ----------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | string                                                            |          | A name for the relation.                                                                                                         |
| `fields`      | list of string                                                    | yes      | The fields that point. At least 1 item.                                                                                          |
| `references`  | [Entity reference](#entity-reference)                             | yes      | The entity and fields pointed to.                                                                                                |
| `cardinality` | one of `one-to-one`, `one-to-many`, `many-to-one`, `many-to-many` |          | How many rows on each side.                                                                                                      |
| `basis`       | [Basis](#basis)                                                   |          | How the relation is known, for example inferred from names. One of `documented`, `declared`, `observed`, `inferred`, `asserted`. |
| `description` | Markdown text                                                     |          | Details of the relation.                                                                                                         |

## Source

Where facts come from, with the date it was read and, for a repository, the commit. URLs are informational and never fetched.

Used in: top level `sources`.

| Field          | Type                                     | Required | Description                                                                                                                                                            |
| -------------- | ---------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | ID                                       | yes      |                                                                                                                                                                        |
| `kind`         | one of `repository`, `document`, `other` | yes      | repository: code or configuration at a commit. document: documentation or a contract. other: anything else, such as a database export or a conversation.               |
| `repositoryId` | ID                                       |          | The repository, for code and configuration.                                                                                                                            |
| `commit`       | string                                   |          | The commit the facts were read at, so that an update can tell what changed.                                                                                            |
| `version`      | string                                   |          | The version of what was read, as its project names it: the release tag at the commit or the version in its build file, such as 2.4.0; for a document, its own version. |
| `path`         | string                                   |          | A file or folder within the repository.                                                                                                                                |
| `documentId`   | ID                                       |          | The embedded document, for a document source.                                                                                                                          |
| `url`          | URL                                      |          | Where people can see the source.                                                                                                                                       |
| `capturedAt`   | date or date-time                        |          | When the source was read.                                                                                                                                              |
| `description`  | Markdown text                            |          | What the source is.                                                                                                                                                    |

## Value types

| Type              | Meaning                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                | Stable identifier: lowercase ASCII letters and digits separated by single hyphens. Unique across the whole dataset (flow step IDs are unique within their flow), never changed and never reused. Matches `^[a-z0-9]+(-[a-z0-9]+)*$`. At most 100 characters.                                                                  |
| list of IDs       | -                                                                                                                                                                                                                                                                                                                             |
| Markdown text     | Markdown (CommonMark). Rendered without raw HTML; remote images are not loaded.                                                                                                                                                                                                                                               |
| date or date-time | A date (YYYY-MM-DD) or an RFC 3339 date-time with a time zone. Matches `^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z                                                                                                                                                                                                    | [+-]\d{2}:\d{2}))?$`. |
| URL               | Absolute http(s) or mailto URL. Opened only when a user clicks it; never fetched. Matches `^(https?://                                                                                                                                                                                                                        | mailto:)`.            |
| list of strings   | -                                                                                                                                                                                                                                                                                                                             |
| basis             | How a fact is known. documented: stated in documentation. declared: stated in code or configuration. observed: seen in a running system or an export. inferred: deduced, for example by analysis. asserted: stated by a person without further evidence. One of `documented`, `declared`, `observed`, `inferred`, `asserted`. |
| former IDs        | Identifiers this object had before a rename, so links and saved views keep working.                                                                                                                                                                                                                                           |
