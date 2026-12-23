---
status: superseded by 0022
date: 2026-10-11
---

# Dataset format fundamentals (format 0.1)

## Context and problem statement

Several modeling questions decide whether two producers would write compatible datasets and
whether viewers can stay simple: what an edge's direction means, how messaging is modeled,
how fine-grained an interaction is, how identifiers behave, how contract documents are
stored, and how uncertainty is represented. Format 0.1 needs clear answers before viewers are
built on it. Prior art that informed the answers: the C4 model, FINOS CALM, the Backstage
catalog, OpenTelemetry semantic conventions, the OpenAPI Arazzo specification, CycloneDX and
W3C PROV.

## Decision outcome

1. **One self-contained file.** A dataset is a single JSON or YAML file and viewers never
   fetch anything it references. Large datasets are authored as sources whose documents use
   `contentFile`, and a bundler produces the dataset.
2. **Identifiers.** IDs are lowercase kebab-case, unique across the whole dataset (flow
   steps: within their flow), and never change. Renames keep the old value in `formerIds`.
   References are typed fields (`componentId`, `sourceId`, ...) rather than prefixed strings,
   so changing an object's kind does not change its ID.
3. **Interactions.** An interaction is one use of one operation or message. Its arrow points
   the way the request or message travels. Queues and topics are components of kind
   `channel`; producer-to-consumer connections are derived by viewers and marked as derived,
   never stored. `protocol`, `pattern` and `direction` are always present and may be
   `unknown`. Communication, deployment and other relationships are separate collections.
4. **Documents.** Contract documents are embedded unchanged as text. Only internal
   references resolve; anything else is reported. Documentation targets name exactly one
   operation, channel, message or JSON Pointer, and the validator checks that it exists.
5. **Evidence** (replaced by a coverage per component in format 0.2, see
   [ADR 0011](0011-coverage-per-component.md)). Evidence records are separate objects that
   point at a subject and optionally one attribute. Confidence is stored; freshness is computed
   from `observedAt` and the dataset's staleness threshold. Contradictions keep a primary value
   on the object and list every claim.
6. **Unresolved versus malformed.** A dependency that exists but is not identified is a
   declared component with `resolution: unresolved` (`coverage: uncovered` since format 0.2). A
   reference to an undeclared ID is an error.
7. **Closed objects, open vocabularies.** Unknown properties are errors except extensions
   named `x-*`. Growing vocabularies (component kinds, protocols, resource kinds) are open
   strings with documented known values; enumerations are closed only where semantics are
   fixed.
8. **Data stores.** Entities have stable IDs; their structure is recorded per snapshot
   (migrations, export, documentation, inferred), so expected and captured states can be
   compared instead of merged.
9. **Versioning.** `specVersion` is MAJOR.MINOR. Below 1.0 each minor version is a separate
   format. From 1.0 on, minor versions only add optional things, readers load newer minor
   versions with warnings, migrate older major versions and refuse newer ones.
10. **Validation order.** Structure is validated first with a precompiled validator, then
    semantic rules run on structurally valid data. Every diagnostic has a stable code.

### Consequences

- Good, because datasets from different producers line up, and viewers can derive every view
  from recorded facts without guessing.
- Good, because unknown facts are stated explicitly and visible to readers.
- Bad, because fine-grained interactions make datasets larger; viewers must group them.
- Bad, because embedding documents as text means they are parsed again by each tool; the
  cost is acceptable for the expected dataset sizes and keeps documents byte-for-byte intact.
