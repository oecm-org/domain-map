---
status: accepted
date: 2026-10-22
---

# Where things exist, per environment (format 0.5)

## Context and problem statement

A system is rarely the same in every environment. Staging calls a payment sandbox where
production calls the real provider; a vendor that only counts visits is left out of test; a
nightly job reconciles files that only the real provider sends. Format 0.4 could say this of an
interaction only (`environmentIds`), and the viewer offered it as one filter among the others,
hidden behind **Filters**. A component, a flow or a step of a flow could not say it, so a
reader looking at staging still saw the real provider, and a flow walked through both the
sandbox and the card in a row.

## Decision drivers

- A reader can look at one environment and see that environment only, on every page, flows
  included.
- What exists everywhere, which is most of a system, needs nothing written.
- An agent writes what it reads from configuration per environment, without having to know
  every other environment.
- The dataset holds together in each environment, and the validator says where it does not.
- Datasets of earlier formats keep opening.

## Considered options

1. Keep `environmentIds` on interactions only, and leave the rest to deployments.
2. A dataset per environment.
3. Where each element exists, on components, interactions, flows and every kind of step, as
   either the environments it exists in or those it does not; the environment chosen in the
   top bar as the point of view of every page.

## Decision outcome

Chosen option: 3, as format 0.5.

- Components, interactions, flows and steps take `environmentIds` (exists only in these) or
  `exceptEnvironmentIds` (exists in all but these); missing both means every environment.
  Giving both is the error `conflicting-environments`. Two forms rather than one keep each list
  short, and let a new environment get what all but staging have without another edit.
- An interaction needs both its components where it exists; a step needs its interaction, or
  the component of an action, where it happens, and happens only where the steps around it and
  its flow do; a deployment needs its component in its environment. Anything else is the warning
  `environment-mismatch`. The validator warns rather than guesses, as everywhere else in the
  format.
- The environment is chosen in the top bar, not among the filters, and is kept in the address
  as before (`env`). One environment leaves out what does not exist there on every page; a flow
  in it is the flow without the steps that do not happen there, and a phase whose first step
  does not happen there starts with its next step that does. With every environment shown,
  whatever exists in some of them only is marked as such.
- A dataset of format 0.1 to 0.4 is read as 0.5 without changes, with the note
  `migrated-spec-version`; its `environmentIds` on interactions mean what they meant.

Option 1 cannot tell a sandbox that has no deployment from the real provider, and leaves flows
the same everywhere. Option 2 repeats the whole system for each environment, and the
differences, which are what a reader wants to see, are in none of the files.

### Consequences

- Good: a reader switches the whole viewer to staging, and the map, the lists, the inventory and
  the flows show staging; a flow says how it runs there.
- Good: the validator finds steps and interactions that claim an environment where what they
  rest on does not exist. On the demos it found seven such steps.
- Neutral: datasets are written in 0.5; older ones open with a note.
- Bad: a step that runs differently in two environments is written twice, once for each, and
  with every environment shown both stand in the flow, each marked.
