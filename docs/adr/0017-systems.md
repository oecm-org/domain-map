---
status: accepted
date: 2026-10-23
---

# Systems: components built and run together (format 0.6)

## Context and problem statement

An application is often made of several parts that run on their own: an API, a worker and their
database, built from one repository and released together. Format 0.5 could only write this
with `parentId`: the application as a component, its parts as components inside it. The parts
carry the interactions, so the application stood on the map as a card without a single line,
its page said it talks with nobody, and recording the calls on it as well would have drawn each
of them twice. The same `parentId` also wrote modules inside one process, which are not separate
parts of a network at all, and the channels of a broker.

## Decision drivers

- Every connection is drawn once, on the component that makes it.
- A reader can take an application in as a whole: see it, select it and read how it talks with
  the rest.
- The model follows a common standard, so that the agents that write datasets and the people
  who read them know what a group means.
- Datasets of 0.5 keep opening, and there is a written way to convert them.

## Considered options

1. Keep `parentId`, and draw a component with parts as a frame that collects their lines.
2. Systems as a collection of their own, with `systemId` on the components, as the software
   system of the C4 model and the system of Backstage's catalog.
3. No grouping: the parts as components only, and the application as a name in their
   descriptions.

## Decision outcome

Chosen option: 2, as format 0.6.

- A component is what runs or keeps data on its own. Modules inside one process are not
  components; they go into `responsibilities`.
- `systems` holds the groups: an ID, a name, a purpose and a description, a domain, the
  repositories of the whole, aliases, sources and links. A system has no interactions,
  deployments or technology of its own; its components do. A component names its system in
  `systemId`; systems do not nest.
- A system and its components serve one domain: `system-domain-mismatch` warns otherwise, and
  `empty-system` about a system no component names.
- `parentId` stays for a component that lives in another, such as a channel in its broker.
- The viewer draws a system as a frame around its components inside their domain, with its
  name at the top, which selects it. Selected, its components and their lines stay lit, and the
  inspector previews it. Its page lists its components, its interactions with the rest grouped
  by the component at the other end, each naming its part, the interactions between its own
  components, and its flows, data stores and contracts. The tree of pages and search know it.
- A dataset of 0.5 opens as it is, with the note `migrated-spec-version`. A component that
  takes part in no interaction while its parts do gets the note `system-candidate`, and the
  producer guide describes the conversion step by step.

Option 1 keeps a single field for three different meanings: an application, the module of a
process and the channel of a broker, and the viewer would have to guess which. Option 3 loses
what the reader most often looks for first, the application by the name everyone uses.

### Consequences

- Good: an application made of parts is one frame on the map and one page, and each of its
  lines is drawn once.
- Good: the format follows C4 and Backstage, which most readers and agents know.
- Neutral: datasets are written in 0.6; one of 0.5 needs converting by hand to show its
  applications as systems, and the note says where.
- Neutral: selecting a system draws no lines, as its components' lines together were too many
  to read on real data; its page draws its neighbourhood instead. A system on its own zoom
  level, collapsed into one card with its lines rolled up, is left for later.
