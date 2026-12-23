# Generating a model with an AI agent

A coding agent that can read a system's repositories can write its model and keep it up to
date. DomainMap reads models of the
[Open Enterprise Context Model](https://github.com/apostx/open-enterprise-context-model)
(OECM). This page is the agent's working method: what to read, what it becomes, how to mark what
is uncertain, how to check the result, and how to update a model from the commits that changed
since the last run. Give it to the agent together with the [producer guide](producer-guide.md),
the [model reference](model-reference.md) and the
[schemas](../packages/schema/spec/oecm-1.0/model.schema.json) of the version of the model. The
producer guide and the schemas are the authority on the model; this page is about the process.
[A prompt](#a-prompt-to-start-with) at the end starts a run.

## Before the run

The person who starts the agent prepares the ground:

- **Check out the repositories** of the system side by side, each at the commit the model
  should describe, for example under `work/<repository>/`.
- **Choose where the model lives:** a private folder or repository of its own, with one file,
  `<system>.oecm.yaml`, and the contract files it embeds beside it if you want to keep them
  apart. Keep it out of public repositories.
- **Give the agent read access** to the checkouts and write access to the model folder only. It
  needs no network access and no credentials. For the structure of a running database, export
  its catalog yourself and put the export beside the model; never give the agent a connection.
- **Have the command-line tool at hand:** a checkout of DomainMap after `npm ci`. Inside the
  checkout, `npx domain-map` runs it on files anywhere. From any other folder, call it as
  `node <checkout>/packages/cli/src/main.ts`; there `npx domain-map` would look for a package of
  that name in the npm registry instead. The commands below are written as `domain-map`.

## Rules for the agent

1. **Record only what the material shows.** Never invent a component, an interaction, an
   operation or a table. What the material suggests but does not prove goes into the
   component's coverage `note` in a sentence. A dependency that exists but cannot be identified,
   such as a host name in a configuration file, is a component with coverage `uncovered` and
   what is known in its note.
2. **Keep IDs stable.** Derive them from natural keys: the service, the repository, the topic,
   the schema and table name. Never from the order of a run or from random values. In an update,
   keep every ID of the previous revision; a renamed entity keeps its old ID in `formerIds`.
3. **Say how well each component is known, and from where.** Give every component its
   `coverage` level: `covered` when its own repository was read, `partial` when it is described
   from elsewhere (the code of its callers, its contracts, documents; outside systems and managed
   services are usually here), `uncovered` when it is only known to exist. Record one source per
   repository and commit (`kind: repository`, `repository`, `revision`, `capturedAt`, and the
   `version`: the tag at the commit from `git describe --tags`, or the version in the build
   file), and one per document or other material you used (`kind: document` or another kind,
   with `capturedAt`), and cite them in each component's `citations`. When sources disagree,
   keep the value the code gives and say so in the coverage note.
4. **Say what is no longer, or not quite, part of the system.** Give a component
   `lifecycle: deprecated` when the material says it is being replaced or phased out, and
   `lifecycle: retired` when it no longer runs, such as an archived repository or a note that it
   was shut down; keep its interactions as they were. Give `peripheral: true` to a tool that only
   watches or reports, such as web analytics or a metrics job. Leave both out when the material
   says nothing.
5. **Describe the technical system.** No people, groups or owners: DomainMap shows none of them,
   and they are personal data. A component that owns another, such as a service and its
   database, gets a relationship of type `owns`. Every call or message you find is an
   interaction between components, even when you also record a relationship: a relationship or
   a description lists connections the map never draws. Never name a system as the end of an
   interaction; name its component.
6. **Copy no secrets.** No passwords, tokens, keys, connection strings with credentials or
   personal data, and never rows of a database. Contract documents from a repository may carry
   example values and server addresses; remove what must not leave the organization before
   embedding them.
7. **Write it the same way every time.** Follow
   [the conventions](producer-guide.md#writing-it-the-same-way-every-time) for names, sentences,
   kinds, domains, interactions and flows. An update follows them too, and keeps the model's
   existing style where it already does.
8. **Give every API its contract, and every call its operation.** A component whose code you
   read (coverage `covered`) and that others call over HTTP, gRPC or the like offers an API.
   - Embed its OpenAPI, AsyncAPI, GraphQL or protobuf file as a document, with the file's text as
     `content`, and name it in the component's `documentation`.
   - When the repository has no such file, write an OpenAPI 3.1 document from its routes and
     controllers: every path and method, its parameters, and the request and response bodies as
     far as the code shows them. Embed that, and say in the document's description that it was
     written from the code.
   - Point each interaction that calls the API at the operation it uses: `documentation` with
     the `document` and the `operationId`, or the `method` and `path`; for gRPC and GraphQL the
     procedure or field as the `label`. Name the interaction after
     the operation, such as "Create order"; never "HTTP call" or the protocol.
   - An interaction without `documentation` shows as a call without a contract, and the
     operation as unused. The validator warns with `missing-contract` and `missing-targets`
     where this is missing; fix them before you report.
9. **Explain the words a newcomer would not know.** Add a glossary term for each business word
   in names, flows and documents, and for the organisation's own jargon: nicknames of systems,
   internal abbreviations, words used with a meaning of their own. Give each one `topics` from a
   short shared list, a `scope` (`common`, `industry` or `company`) and a `level` (`basic` to
   `expert`), as the [glossary rules](producer-guide.md#glossary) say, and name what it is about
   in `about`. Mark a term `company` only when the material shows the organisation using it so,
   such as a README, a code name or a comment.

## What to read, and what it becomes

| In the repository                                                                   | In the model                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build files and entry points (`package.json`, `pom.xml`, `go.mod`, a `Dockerfile`)  | One component per deployable unit, with `kind`, `technologies` (language, runtime, framework, with a version) and `repositories`; several deployable units of one project together form a system (`system`), and modules inside one process are not components |
| README, the documentation folder, decision records                                  | `summary`, `description` and `responsibilities`; glossary terms; a `document` source for what only the documents say                                                                                                                                           |
| HTTP and gRPC clients, generated clients, base URLs in configuration                | Interactions from the caller to the callee, with `protocol`, `pattern: request-response` and `documentation` when the operation is known                                                                                                                       |
| Routes and controllers, OpenAPI, AsyncAPI, GraphQL and protobuf files               | Documents with their `content`, `documentation` on the component that offers them, the operations that interactions point at                                                                                                                                   |
| Message producers and consumers, topic and queue names in configuration             | Channels with the broker as `parent`; an interaction from each producer to the channel and from the channel to each consumer, each with `documentation`                                                                                                        |
| Database migrations, ORM entities, repositories or DAOs                             | A data-store component, a data store with it as `provider`, its `tables` and an `expected` snapshot; `dataAccess` on each database interaction                                                                                                                 |
| Kubernetes manifests, Helm charts, Terraform, serverless configuration, deploy jobs | Resources (account, region, cluster, namespace, function) and one deployment per component and environment, with the `version` (image tag, chart app version) where it says                                                                                    |
| Configuration per environment (`application-prod.yaml`, `.env.example`)             | Environments, and `environments` or `exceptEnvironments` on what exists in some environments only, flow steps included; never secret values                                                                                                                    |
| Logging configuration (OpenTelemetry `service.name`, Filebeat, Fluent Bit, Logback) | Log sources: the index, data stream or log group each component writes to, its name in each environment, and the field and value that pick the component's lines ([logs](producer-guide.md#logs))                                                              |
| Schedulers and cron definitions                                                     | Components of kind `job`, with `pattern: batch` on what they send                                                                                                                                                                                              |
| Calls to outside services (payment providers, e-mail, partners)                     | Systems with `external: true`                                                                                                                                                                                                                                  |
| Orchestration code (sagas, process managers, step functions), documented scenarios  | Flows, only when asked for: every step uses a recorded interaction or is an action inside one component                                                                                                                                                        |

The [modeling recipes](producer-guide.md#modeling-recipes) cover gateways, callbacks, shared
databases, caches, monoliths with modules, applications deployed as several parts and other
common cases.

Give a flow of more than about ten steps its main stages as `phases`
([phases](producer-guide.md#phases)): three to seven, named in business terms, each starting with
a step of the flow, in the order the steps are written.

## The loop

1. **Set the frame.** Write the model's own members (`oecm: '1.0'`, `id`, `name`,
   `description`, `revision`, `generatedAt`, and the agent as `generator`), the `domains` and
   the `environments`.
2. **Describe each repository** in turn: its components, the interactions they start, the
   contracts they offer, their data stores, deployments and the source for the commit you read.
   Validate after each one and fix every error:

   ```sh
   domain-map validate <system>.oecm.yaml --format json
   ```

3. **Check the whole** and fix every error; read every warning and fix it or say why it stays.
   Look at `missing-contract`, `missing-targets`, `isolated-component`, `system-interaction` and
   `system-candidate` first: they mark what the viewer cannot draw or connect.
4. **Compare with the previous revision**, when there is one. Every ID that disappeared must be
   gone for real or listed in `formerIds`:

   ```sh
   domain-map validate <system>.oecm.yaml --previous <previous>.oecm.yaml
   ```

5. **Publish** it, when the team reads it from a site; this checks it once more and replaces the
   site written before:

   ```sh
   domain-map site <system>.oecm.yaml --output <site directory>
   ```

6. **Report** what was added, changed and removed, the components that are only partially
   covered or uncovered, and what was not analyzed and why.

The [diagnostics reference](diagnostics.md) explains every code the validator reports.

## Updating a model

The revisions recorded in the sources say which state of each repository the model describes, so
an update does not need to read everything again:

1. For each repository, compare the `revision` of its source with the commit now checked out. Use
   `git log <revision>..HEAD` and `git diff --stat <revision>..HEAD` to see what changed.
2. Read the changed files again, and what depends on them: a changed client means its
   interactions, a new migration means the snapshot, a changed manifest means the deployments.
3. Update the facts, keep every ID, and record renames in `formerIds`.
4. Set the source's `revision`, `version` and `capturedAt` to the new commit, its version and
   today, and raise the coverage of what the new reading covers.
5. Run the loop from step 3 and compare with the previous revision.

A repository without changes keeps what the model says about it.

## A prompt to start with

Fill in the angle brackets and give the agent this text:

```text
You are documenting a software system as an OECM 1.0 model that DomainMap shows.

Read docs/agent-guide.md, docs/producer-guide.md and docs/model-reference.md in
<path to a DomainMap checkout>. The schemas in packages/schema/spec/oecm-1.0 are the authority
on the model (those in oecm-1.1 for a model that states 1.1).

The repositories are checked out under <folder>: <repository names>. The model is
<model folder>/<system>.oecm.yaml; write only in <model folder>. Run the command-line tool as
`node <path to a DomainMap checkout>/packages/cli/src/main.ts`, never as `npx domain-map`
outside that checkout.

Model ID: <id>. Name: <name>. Domains: <list, or "propose them from the code">.
Environments: <list>.
This run: <a first run | an update since the revisions recorded in the sources>.
Flows: <none for now | the scenarios to describe>. Phases: <none | for the long flows>.

Follow the rules, the loop and, for an update, the update steps of the agent guide. Give every
API you read its contract and point every call at its operation (rule 8). Stop when the model
validates without errors and without missing-contract or missing-targets warnings you could
fix; report what you added and changed, what you could not identify, and what you did not
analyze.
```

Open the model in the viewer (`npm run viewer:build` once, then `npm run viewer`, and **Open
another**) to see the result; gaps are easier to spot in a drawing than in a file.

## Handing a model to an agent

An agent that answers questions about a system, rather than writing its model, reads the model
file itself: one YAML file with the contract documents inside. Give it the YAML, not the model
converted to indented JSON, which costs about 40 percent more tokens. A model of a few hundred
components fits in an agent's context; the [agent benchmark](evaluation/benchmark.md) has the
measured sizes, and measures whether the model helps.
