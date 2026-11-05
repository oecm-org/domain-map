---
status: accepted
date: 2026-11-05
---

# Log sources (format 0.9)

## Context and problem statement

When a reader tracks down a problem, the dataset does not say where the logs of a component can
be read. Contracts are recorded per component, logs are not, so finding the right Elasticsearch
index, data stream or Kibana data view, and the filter for one service's lines in it, is left to
the reader. Several products often write to one index and are told apart by a field such as
`service.name`, and the same logs are called differently in each environment.

## Decision drivers

- A reader finds, from a component's page, where its logs are and how to pick its own lines.
- One place that several components share is written once, not once per component.
- One place called differently per environment is written once, not once per environment.
- Not tied to one log system: Elasticsearch today, Loki or CloudWatch elsewhere.
- Metadata only: the viewer stays offline and never queries a log system.

## Considered options

1. A list of log places on each component.
2. A top-level collection of log sources, each with its writers and its names per environment.
3. One log source per environment, as deployments are written.

## Decision outcome

Chosen option: 2, as format 0.9.

- `logSources` is a top-level collection. A log source has a `system` (known values:
  elasticsearch, opensearch, loki, cloudwatch, splunk, other) and a `kind` (index,
  index-pattern, data-stream, data-view, log-group, stream, other), both free text with known
  values like a deployment resource's kind.
- `writers` lists the components that write to it. When they share it, `field` names the field
  that tells them apart and each writer gives its `value`, so that the viewer can say
  `service.name: wallet-service`.
- `names` says what it is called and where: a name without environments applies to every
  environment, `environmentIds` and `exceptEnvironmentIds` work as elsewhere in the format, so a
  name for several environments is one entry. A name may link with `url` to where it is read,
  opened only when clicked.
- Validation checks that writers and environments exist, that a writer is named once, and that a
  name does not give both environment lists.
- The component page shows a **Logs** section when the dataset records log sources: each source
  the component writes to, with its name in the environment chosen in the top bar, the filter for
  the component's lines and the other components that write there.

Option 1 repeats a shared index under every component and cannot say who else writes there.
Option 3 repeats the writers and the field for every environment, and an index shared by several
environments has no natural single entry.

### Consequences

- Good: the reader goes from a component to the place and filter of its logs in one step, in the
  environment they look at.
- Good: an agent records it from the logging configuration it already reads.
- Neutral: datasets are written in 0.9; older ones open with the note migrated-spec-version and
  have no log sources until they are written.
- Neutral: a page listing every log source is left for later; the component page is where a
  reader starts.
- Bad: index and data stream names tell an outsider about the organization's infrastructure; they
  belong in private datasets only, as the producer guide says.
