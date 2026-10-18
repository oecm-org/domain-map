---
status: accepted
date: 2026-10-19
---

# A site with its own dataset

## Context and problem statement

The viewer opened with a start page: a reader chose a dataset file from the disk or one of the
demos. That suits the public demo, but not a team that describes its own system. Its readers
should land on that system right away, from a link, and should not see demos or be asked for a
file they do not have. Links between readers also only work when everyone has the same dataset.

## Decision drivers

- A team serves the viewer with its dataset from any web server, without building the viewer
  again and without a server of DomainMap's own.
- The public demo keeps its start page, its demos and the choice of a file.
- Nothing new to load on the start page: the first-load budget is nearly used up, and a
  request that fails on every load of the demo would be noise.
- A new revision of the dataset shows on the next load, without a new build.

## Considered options

1. A configuration file next to the viewer, which the viewer asks for on every load.
2. A meta tag in the viewer's page that names the dataset, empty in the build and filled for a
   site.
3. The dataset built into the viewer's code.

## Decision outcome

Chosen option: 2.

- The built page carries `<meta name="domainmap-dataset" content="">`. When it names a URL,
  relative to the page, the viewer reads the dataset from there at once, with the browser asking
  the server again each time. It then offers no start page, no demos, no **Open another** and
  ignores the `dataset` parameter of an address; the top bar shows the dataset's own name. When
  the dataset cannot be read, the page says why and offers **Try again**.
- `domain-map site <source> --output <directory>` writes such a site: the built viewer without
  the demo datasets, the dataset assembled from the source and checked as `dataset.json`, and
  the page naming it. It writes only into an empty directory or over a site it wrote before,
  keeping hidden entries such as `.git`, and replaces that site only when the new dataset passed
  its checks. `--likec4` adds a LikeC4 page under `likec4/`.

### Consequences

- Good: a site is a plain directory; replacing `dataset.json` updates it.
- Good: the demo is unchanged, and it makes no extra request.
- Neutral: a page opened from the disk cannot read the dataset; a site needs a web server.
- Neutral: the headers of the Content Security Policy come from the server that serves the
  site; the local server sends them, another server has to be set up to.
