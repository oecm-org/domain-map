# Generating a dataset with an AI agent

A coding agent that can read a system's repositories can write its DomainMap dataset and keep it
up to date. This page is the agent's working method: what to read, what it becomes, how to mark
what is uncertain, how to check the result, and how to update a dataset from the commits that
changed since the last run. Give it to the agent together with the
[producer guide](producer-guide.md), the [dataset reference](dataset-reference.md) and the
[schema](../packages/schema/spec/0.9/dataset.schema.json). The producer guide and the schema are
the authority on the format; this page is about the process. [A prompt](#a-prompt-to-start-with)
at the end starts a run.

## Before the run

The person who starts the agent prepares the ground:

- **Check out the repositories** of the system side by side, each at the commit the dataset
  should describe, for example under `work/<repository>/`.
- **Choose where the dataset lives and how it is split:** a private folder or repository of its
  own, with one file, or a main source (`<system>.source.yaml`) and parts under `parts/`, one per
  repository or grouped otherwise. A part can also live in its project's repository as
  `domainmap.yaml`, and what several parts use can be in the main source or with the repository
  that declares it ([ways to split a dataset](producer-guide.md#ways-to-split-a-dataset)). Keep it
  out of public repositories.
- **Give the agent read access** to the checkouts and write access to the dataset folder only. It
  needs no network access and no credentials. For the structure of a running database, export
  its catalog yourself and put the export beside the dataset; never give the agent a connection.
- **Have the command-line tool at hand:** a checkout of DomainMap after `npm ci`. Inside the
  checkout, `npx domain-map` runs it on files anywhere. From any other folder, call it as
  `node <checkout>/packages/cli/src/main.ts`; there `npx domain-map` would look for a package of
  that name in the npm registry instead. The commands below are written as `domain-map`.

## Rules for the agent

1. **Record only what the material shows.** Never invent a component, an interaction, an
   operation or a table. What the material suggests but does not prove goes into the
   component's `coverageNote` in a sentence. A dependency that exists but cannot be identified,
   such as a host name in a configuration file, is a component with `coverage: uncovered` and
   what is known in `coverageNote`.
2. **Keep IDs stable.** Derive them from natural keys: the service, the repository, the topic,
   the schema and table name. Never from the order of a run or from random values. In an update,
   keep every ID of the previous revision; a renamed object keeps its old ID in `formerIds`.
3. **Say how well each component is known, and from where.** Give every component its
   `coverage`: `covered` when its own repository was read, `partial` when it is described from
   elsewhere (the code of its callers, its contracts, documents; outside systems and managed
   services are usually here), `uncovered` when it is only known to exist. Record one `source`
   per repository and commit (`kind: repository`, `repositoryId`, `commit`, `capturedAt`, and
   the `version`: the tag at the commit from `git describe --tags`, or the version in the build
   file), and
   one per document or other material you used (`kind: document` or `other`, with
   `capturedAt`), and name them in each component's `sourceIds`. When sources disagree, keep the
   value the code gives and say so in `coverageNote`.
4. **Say what is no longer, or not quite, part of the system.** Give a component
   `lifecycle: deprecated` when the material says it is being replaced or phased out, and
   `lifecycle: retired` when it no longer runs, such as an archived repository or a note that it
   was shut down; keep its interactions as they were. Give `peripheral: true` to a tool that only
   watches or reports, such as web analytics or a metrics job. Leave both out when the material
   says nothing.
5. **Describe the technical system only.** No teams, people or owners. A component that owns
   another, such as a service and its database, gets a relationship `owns`. Every call or
   message you find is an interaction, even when you also record a relationship: a
   relationship or a description lists connections the map never draws.
6. **Copy no secrets.** No passwords, tokens, keys, connection strings with credentials or
   personal data, and never rows of a database. Contract documents from a repository may carry
   example values and server addresses; remove what must not leave the organization before
   embedding them.
7. **Write it the same way every time.** Follow
   [the conventions](producer-guide.md#writing-it-the-same-way-every-time) for names, sentences,
   kinds, domains, interactions and flows. An update follows them too, and keeps the dataset's
   existing style where it already does.
8. **Follow the layout you were given.** The prompt says how the dataset is split: one file, or
   parts per repository or grouped otherwise, and where what several parts use goes, such as a
   broker, a topic or an outside system
   ([ways to split a dataset](producer-guide.md#ways-to-split-a-dataset)). Without a layout, write
   one part per repository: each holds its own components, the interactions they start, the
   contracts they offer, their data stores, deployments and sources, and the main source holds
   domains, environments, shared deployment resources, flows that cross repositories, shared
   sources and what several repositories use. Describe each object once and refer to it elsewhere
   by ID; IDs are unique across all parts.
9. **Give every API its contract, and every call its operation.** A component whose code you
   read (`coverage: covered`) and that others call over HTTP, gRPC or the like offers an API.
   - Embed its OpenAPI, AsyncAPI or protobuf file as a document (`contentFile`, the path relative
     to the part) and name it in the component's `documentation`.
   - When the repository has no such file, write an OpenAPI 3.1 document from its routes and
     controllers: every path and method, its parameters, and the request and response bodies as
     far as the code shows them. Embed that, and say in the document's description that it was
     written from the code.
   - Point each interaction that calls the API at the operation it uses: `targets` with the
     `documentId` and the `operationId`, or the `method` and `path`. Name the interaction after
     the operation, such as "Create order"; never "HTTP call" or the protocol.
   - An interaction without `targets` shows as a call without a contract, and the operation as
     unused. The validator warns with `missing-contract` and `missing-targets` where this is
     missing; fix them before you report.
10. **Explain the words a newcomer would not know.** Add a glossary term for each business word
    in names, flows and documents, and for the organisation's own jargon: nicknames of systems,
    internal abbreviations, words used with a meaning of their own. Give each one `topics` from
    a short shared list, a `scope` (`common`, `industry` or `company`) and a `level` (`basic` to
    `expert`), as the [glossary rules](producer-guide.md#glossary) say, and name what it is
    about in `relatedIds`. Mark a term `company` only when the material shows the organisation
    using it so, such as a README, a code name or a comment.

## What to read, and what it becomes

| In the repository                                                                   | In the dataset                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build files and entry points (`package.json`, `pom.xml`, `go.mod`, a `Dockerfile`)  | One component per deployable unit, with `kind`, `technology` (language, runtime, framework, version) and `repositoryIds`; several deployable units of one project together form a system (`systemId`), and modules inside one process are not components |
| README, the documentation folder, decision records                                  | `purpose`, `description` and `responsibilities`; glossary terms; a `document` source for what only the documents say                                                                                                                                     |
| HTTP and gRPC clients, generated clients, base URLs in configuration                | Interactions from the caller to the callee, with `protocol`, `pattern: request-response` and `targets` when the operation is known                                                                                                                       |
| Routes and controllers, OpenAPI, AsyncAPI and protobuf files                        | Documents with `contentFile`, `documentation` on the component that offers them, the operations that `targets` point at                                                                                                                                  |
| Message producers and consumers, topic and queue names in configuration             | Channels with the broker as `parentId`; an interaction from each producer to the channel and from the channel to each consumer, each with `targets`                                                                                                      |
| Database migrations, ORM entities, repositories or DAOs                             | A data-store component and a data store with its entities and a `migrations` snapshot; `dataAccess` on each database interaction                                                                                                                         |
| Kubernetes manifests, Helm charts, Terraform, serverless configuration, deploy jobs | Deployment resources (account, region, cluster, namespace, function) and one deployment per component and environment, with the `version` (image tag, chart app version) where it says                                                                   |
| Configuration per environment (`application-prod.yaml`, `.env.example`)             | Environments, and `environmentIds` or `exceptEnvironmentIds` on what exists in some environments only, flow steps included; never secret values                                                                                                          |
| Logging configuration (OpenTelemetry `service.name`, Filebeat, Fluent Bit, Logback) | Log sources: the index, data stream or log group each component writes to, the name it has in each environment, and the field and value that pick the component's lines ([logs](producer-guide.md#logs))                                                 |
| Schedulers and cron definitions                                                     | Components of kind `job`, with `pattern: batch` on what they send                                                                                                                                                                                        |
| Calls to outside services (payment providers, e-mail, partners)                     | Components of kind `external-system`                                                                                                                                                                                                                     |
| Orchestration code (sagas, process managers, step functions), documented scenarios  | Flows, only when asked for: every step uses a recorded interaction or is an action inside one component                                                                                                                                                  |

The [modeling recipes](producer-guide.md#modeling-recipes) cover gateways, callbacks, shared
databases, caches, monoliths with modules, applications deployed as several parts and other
common cases.

Give a flow of more than about ten steps its main stages as `phases`
([phases](producer-guide.md#phases)): three to seven, named in business terms, each starting
with a step of the flow, in the order the steps are written.

## The loop

1. **Set the frame.** Write the main source: the `dataset` header (`id`, `name`, `description`,
   `revision`, `generatedAt`, and the agent as `generator`), the `domains`, the `environments`
   and the list of `parts`.
2. **Describe each repository** in its part, with a `part` header naming the repository and the
   described commit as `revision`. Validate the part on its own and fix every error; warnings of
   the code `reference-in-other-part` are expected for references to the main source or other
   parts:

   ```sh
   domain-map validate parts/<repository>.yaml --format json
   ```

   In a dataset of one file, describe the repositories one after another and check the file after
   each.

3. **Check the whole** and fix every error; read every warning and fix it or say why it stays.
   Look at `missing-contract`, `missing-targets`, `isolated-component` and `system-candidate`
   first: they mark what the viewer cannot draw or connect:

   ```sh
   domain-map validate <system>.source.yaml --format json
   ```

4. **Bundle** the dataset that the viewer opens:

   ```sh
   domain-map bundle <system>.source.yaml --output <system>.dataset.yaml
   ```

5. **Compare with the previous bundle**, when there is one. Every ID that disappeared must be
   gone for real or listed in `formerIds`:

   ```sh
   domain-map validate <system>.dataset.yaml --previous <previous>.dataset.yaml
   ```

6. **Publish** it, when the team reads it from a site; this checks it once more and replaces
   the site written before:

   ```sh
   domain-map site <system>.source.yaml --output <site directory>
   ```

7. **Report** what was added, changed and removed, the components that are only partially
   covered or uncovered, and what was not analyzed and why.

The [diagnostics reference](diagnostics.md) explains every code the validator reports.

## Updating a dataset

The commits recorded in the parts and the sources say which state of each repository the
dataset describes, so an update does not need to read everything again:

1. For each repository, compare the part's `revision` with the commit now checked out. Use
   `git log <revision>..HEAD` and `git diff --stat <revision>..HEAD` to see what changed.
2. Read the changed files again, and what depends on them: a changed client means its
   interactions, a new migration means the snapshot, a changed manifest means the deployments.
3. Update the facts, keep every ID, and record renames in `formerIds`.
4. Set the part's `revision` and the source's `commit`, `version` and `capturedAt` to the new
   commit, its version and today, and raise the coverage of what the new reading covers.
5. Run the loop from step 2 and compare with the previous bundle.

A repository without changes keeps its part as it is.

## A prompt to start with

Fill in the angle brackets and give the agent this text:

```text
You are documenting a software system as a DomainMap dataset.

Read docs/agent-guide.md, docs/producer-guide.md and docs/dataset-reference.md in
<path to a DomainMap checkout>. The schema in packages/schema/spec/0.9/dataset.schema.json
is the authority on the format.

The repositories are checked out under <folder>: <repository names>. The dataset lives in
<dataset folder>; write only there. Run the command-line tool as
`node <path to a DomainMap checkout>/packages/cli/src/main.ts`, never as `npx domain-map`
outside that checkout.

Dataset ID: <id>. Name: <name>. Domains: <list, or "propose them from the code">.
Environments: <list>.
Layout: <one file | one part per repository | parts grouped by ...>; what several parts use,
such as brokers and topics: <in the main source | with the repository that declares it>.
This run: <a first run | an update since the revisions recorded in the parts>.
Flows: <none for now | the scenarios to describe>. Phases: <none | for the long flows>.

Follow the rules, the loop and, for an update, the update steps of the agent guide. Give every
API you read its contract and point every call at its operation (rule 9). Stop when the whole
dataset validates without errors and without missing-contract or missing-targets warnings you
could fix, and is bundled; report what you added and changed, what you could not identify, and
what you did not analyze.
```

Open the bundled dataset in the viewer (`npm run viewer:build` once, then `npm run viewer`, and
**Open another**) to see the result; gaps are easier to spot in a drawing than in a file.

## Handing a dataset to an agent

An agent that answers questions about a system, rather than writing its dataset, reads the
bundle: `domain-map bundle` turns the parts into one self-contained YAML file, with the contract
documents inside. Give it that file, not the parts, and not the bundle converted to indented
JSON, which costs about 40 percent more tokens. A dataset of a few hundred components fits in an
agent's context; the [agent benchmark](evaluation/benchmark.md) has the measured sizes, and
measures whether the dataset helps.
