---
status: accepted
date: 2026-11-03
---

# Learning apps for the glossary

## Context and problem statement

The glossary downloads the terms shown as a flashcard sheet and as a quiz sheet (ADR 0019).
To learn from them, a reader imports the file into a spreadsheet, publishes it and opens it in
a flashcard or quiz app that reads published spreadsheets. That is several steps, and a
company's own vocabulary should not have to go through a public spreadsheet at all. The viewer
should hand the terms shown to such an app in one click, without becoming tied to one app and
without giving up that it runs offline and sends nothing on its own.

## Decision drivers

- One click from the glossary to learning, and the app keeps what it received.
- The apps are other people's software: which ones the glossary offers is configured, not
  written into the viewer, and the viewer can offer none.
- Nothing leaves the browser: no server receives the terms, and no address carries them.
- The start page loads nothing new (ADR 0014), and the downloads stay for spreadsheets.

## Considered options

1. The terms in the address of the app, compressed.
2. Storage that the viewer and the apps share.
3. The app's page opened in a new tab, which receives the terms with `postMessage`.
4. The apps built into the viewer.

## Decision outcome

Chosen option: 3.

- A file next to the viewer's page, `integrations.json`, lists the apps:
  `{"integrations": [{"title", "url", "format"}]}`, where `format` is the sheet the app takes,
  `flashcards` or `quiz`, and `url` its page that receives an export, over http or https. The
  viewer reads it from its own server when the glossary is shown, once per page load. Without
  the file, or with an empty list, the glossary offers no app. The viewer's build lists two apps
  by default; `domain-map site --integrations <file>` writes a site's own list, and replacing
  the file by hand works as well.
- The glossary offers **Open in** each app next to the downloads. A click opens the app's page
  in a new tab, as its opener, and the export protocol (version 1) runs:
  - the page tells its opener `{ type: 'domain-map:ready', version: 1 }`;
  - the viewer answers that tab only, on the host of the listed address, with
    `{ type: 'domain-map:export', version: 1, format, dataset: { id, name }, title, csv }`,
    where `csv` is the sheet the glossary downloads and `title` names the filter in use;
  - the page answers `{ type: 'domain-map:received', version: 1 }` or
    `{ type: 'domain-map:failed', version: 1, reason }`, and the glossary says which.
- The local server sends `Cross-Origin-Opener-Policy: same-origin-allow-popups` instead of
  `same-origin`, so that the viewer can still reach a tab it opened. Pages of other sites still
  cannot reach the viewer's window.

Option 1 puts the terms into the browser's history, which may be synchronised to an account,
and long glossaries make addresses too long to share. Option 2 is not possible: the viewer and
the apps are on different sites, and browsers keep storage apart by site. Option 4 would bring
the apps' code and their licences into the viewer's bundle and tie the viewer to them.

### Consequences

- Good: the apps keep the terms in the browser and list them; a learner opens them again
  without the viewer, and sending the same dataset and filter again replaces them.
- Good: any app can take part by implementing the protocol; a site lists the ones it trusts.
- Neutral: an app's page is a page of another site and needs the network, while the rest of the
  viewer stays offline. The viewer still sends no request of its own: the tab opens on a click,
  and the terms pass from one window to the other inside the browser.
- Neutral: another web server that serves a site has to send the same opener policy; with
  `same-origin`, the app does not answer and the glossary suggests downloading instead.
- Bad: the cells are HTML for the apps that show them so, and the app's page sees the terms
  shown; a site that does not trust an app leaves it out of its list.
