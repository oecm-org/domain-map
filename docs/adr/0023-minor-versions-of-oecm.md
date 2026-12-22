---
status: accepted
date: 2026-12-22
---

# Minor versions of OECM

## Context and problem statement

DomainMap read models of OECM 1.0 only ([ADR 0022](0022-oecm-as-the-input-format.md)). OECM 1.1 adds
a module and some members, and models move to it. A minor version of OECM only adds: a model of 1.0
is also a model of 1.1, with the same meaning.

How does DomainMap read more than one minor version, and what does it do with what a new one adds?

## Decision drivers

- A model shows the same when only its version changes.
- DomainMap and the OECM tools agree on whether a model is valid. They refuse a model of 1.0 that
  uses what 1.1 adds, since other tools for 1.0 cannot read it.
- The compiled validator is the largest part of reading a model, about 66 kB compressed.

## Considered options

1. A validator for each version.
2. One validator, from the schemas of the latest version, for every version.
3. As option 2, with a check for what the latest version adds in a model of an earlier one.

## Decision outcome

Chosen option: 3.

- **Versions.** DomainMap reads the versions in `OECM_VERSIONS`, now 1.0 and 1.1, and refuses others
  as `unsupported-version`.
- **Schemas.** The schemas of both versions are copied into `packages/schema/spec`. The build
  generates the validator and the shape map from the latest, and compares them with the earlier one:
  the shape map names the members that the latest adds. In a model of 1.0 each of them is a
  `schema-violation` that says which version to state.
- **Reader and views.** They do not depend on the version. What 1.1 adds has no place in the views
  yet; it is checked and left out, as [the model reference](../model-reference.md) says.

### Consequences

- Good: the validator grows by 3 kB, instead of doubling.
- Good: the build finds what a version adds; nobody lists it by hand.
- Bad: the check knows new members, not new values or loosened rules. Outside the views and the
  format blocks, which DomainMap does not check, 1.1 has one such rule: an endpoint may have a
  command instead of a URL. It has a message of its own.
- Bad: the shape map compares two versions. A third needs it to say which version added a member.
- Neutral: the copy was made before OECM 1.1.0 was released; the release did not change the schemas.
