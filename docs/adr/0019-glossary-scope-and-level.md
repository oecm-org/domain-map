---
status: accepted
date: 2026-11-01
---

# Topics, scope and level of a glossary term (format 0.8)

## Context and problem statement

The glossary lists business terms with their definitions and what they relate to. A newcomer
reading a large glossary cannot tell the words they already know from the ones they must learn,
nor the words used everywhere from the organisation's own jargon, and cannot narrow it to the
part of the system they work on. Teams also want to learn the vocabulary with flashcards and
quizzes kept in spreadsheets.

## Decision drivers

- A reader narrows the glossary to a topic, a domain, a system or a component.
- A reader tells the organisation's own words from those used the same way everywhere.
- A reader learns from the easy terms to the hard ones.
- The agents that write datasets can classify a term from the material, the same way every time.

## Considered options

1. Free tags on a term, as components have.
2. Three fields with fixed meanings: `topics`, a `scope` of three values and a `level` of four.
3. A separate collection of topics with IDs, as domains are.

## Decision outcome

Chosen option: 2, as format 0.8.

- `topics`: the subject areas of a term, free names from a short list the glossary shares.
- `scope`: who uses the term with this meaning: `common` (everyone, everyday language),
  `industry` (the trade or profession, in any company of it) or `company` (this organisation
  only: its jargon, nicknames and abbreviations).
- `level`: how much prior knowledge it takes: `basic` (general knowledge), `intermediate`
  (anyone in business or IT), `advanced` (people in this field), `expert` (specialists).
- What a term concerns is derived, not written: the objects in `relatedIds` lead to components,
  which count for their system and domain.
- The viewer filters by all of them, keeps the filter in the address, sorts from basic to
  expert, and downloads the terms shown as a flashcard sheet and as a quiz sheet in
  comma-separated values.

Scope and level stay separate: a company nickname can be basic once explained, and an industry
term can take a specialist. Option 1 gives no order and no fixed meaning to filter or sort by;
option 3 adds a collection to maintain for what is a label.

### Consequences

- Good: a newcomer filters to the organisation's own words in their domain, from the basic
  ones up, and takes them away as flashcards or a quiz.
- Neutral: datasets are written in 0.8; older ones open with a note, and their terms have no
  topics, scope or level until they are written.
- Bad: topics are free names, so a misspelt topic makes a topic of its own; the guides ask for
  one shared spelling.
