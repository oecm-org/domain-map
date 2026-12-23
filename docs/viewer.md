# The viewer

The viewer is a read-only web application. It opens one dataset at a time, an
[OECM](model-reference.md) model from a file or one of the bundled demos, and validates it in
the browser before showing it. Start it as described
in the [README](../README.md#running-the-viewer).

## Views and their addresses

Every view has an address in the URL fragment, so it can be bookmarked, saved and shared
with others who have the same dataset. The address format is a public interface: it only
changes in a way that keeps old links working, or with a major version.

| Address                                  | View                                                         |
| ---------------------------------------- | ------------------------------------------------------------ |
| `#/home`                                 | The home page: everything the dataset records, at a look     |
| `#/`                                     | Architecture, by domain or (`view=deployment`) where it runs |
| `#/component/<id>`                       | Component details and its neighborhood (`depth=1..3`)        |
| `#/system/<id>`                          | A system: its components and how it talks with the rest      |
| `#/pair/<first>/<second>`                | Everything known between two components                      |
| `#/flows`, `#/flow/<id>/step/<step>`     | Flows and the walkthrough of one flow                        |
| `#/contracts`                            | Every contract document, and the calls without one           |
| `#/contract/<document>?op=<operationId>` | One operation, message or schema of a contract document      |
| `#/data`, `#/data/<store>/<entity>`      | Data stores, tables and who reads and writes them            |
| `#/deployment`                           | Where the components run in each environment                 |
| `#/inventory`                            | Every component in one table, to filter and sort             |
| `#/glossary`                             | Business terms, with what they relate to                     |
| `#/diagnostics`                          | The validation report                                        |

A step inside a subflow that a flow view shows inline is addressed through the subflow step,
with a dot: `#/flow/top-up/step/book-entry.write-entry`. Flow views that show subflows as one
step select the subflow step instead.

On the data pages, `component=<id>` selects a component that reads or writes data, and the
path keeps the store or the table the page is about.

Contract addresses also accept `method` with `path`, `channel` with `message`, or
`pointer`; `label` for a place that only has a name, such as a gRPC method or a GraphQL field; and `from` to
link back to where they were opened. On the contract pages, `component=<id>` selects a
component, with what it offers and uses, and `gap=<interaction>` an interaction no document
describes.

On the deployment page, `component=<id>`, `resource=<id>` or `call=<interaction>` selects a
component, a deployment resource or a call.

These parameters work on every view and are kept when moving between views:

| Parameter    | Meaning                                                          |
| ------------ | ---------------------------------------------------------------- |
| `dataset`    | A bundled demo: `library`, `grocery` or `demo` (the wallet)      |
| `env`        | The environment shown: only what exists there                    |
| `domain`     | Only components of this domain                                   |
| `kind`       | Only components of this kind                                     |
| `tech`       | Only components using this technology                            |
| `protocol`   | Only interactions with this protocol                             |
| `coverage`   | Only components that are `covered`, `partial` or `uncovered`     |
| `graph`      | The graph renderer to use, when the build has more than one      |
| `contracts`  | The contract renderer to use, when the build has more than one   |
| `flows`      | The flow renderer to use, when the build has more than one       |
| `data`       | The data renderer to use, when the build has more than one       |
| `deployment` | The deployment renderer to use, when the build has more than one |

The environment is chosen in the top bar; the next five are filters, and **Clear filters**
resets them and keeps the environment and the renderer choices. A
renderer that is not the default is written into the address, so links and saved views open
in it; an unknown value falls back to the default. When the chosen renderer cannot draw a
page, the default draws it with a note, and the address keeps the choice for the pages the
chosen renderer can draw.

### Renderer parameters

A renderer may keep its own state in the address, such as a level of detail or a chosen way
through a flow. Such parameters are named `<renderer>.<name>`, so they never clash with the
parameters above, none of which contains a dot. They are kept while the renderer stays on
the same view and dropped when moving to another view or switching renderers. Unknown or
unreadable values fall back to the renderer's defaults.

## Moving around

Every page, the home page too, sits in a frame (ADR 0009):

- **The home page** (`#/home`) is the map of the system with the inspector beside it (see
  [map pages](#map-pages)). A dataset opened without an address, and the demo from the start
  screen, start here; the brand in the top bar leads back.
- **The tree of pages** on the left holds every page, from the five sections down to the
  components of a domain, the tables of a store and the resources inside a resource, with the
  branch of the current page open. Flows, Data, Contracts and Deployment say how many they hold,
  in the domain the filter names or in the whole system; with other filters set the counts are
  left out, as the pages would count otherwise. Arrow keys move between rows, Right and Left
  open and close a branch. **Hide pages**, at its top, folds it away, which this browser
  remembers, and **Show pages** beside the breadcrumbs brings it back. The links to the
  sections, with their counts, stand in the top bar only when the tree is folded away.
- **The breadcrumbs** above a page lead from the home page down to it. While the filter names a
  domain, which every page keeps, a chip beside them says so ("In Payments", with × for the
  whole system).
- **The environment**, while the dataset has more than one, is chosen in the top bar (ADR 0016):
  **Environment** shows all of them, or one (`env`). One environment is a point of view rather
  than a filter: every page leaves out the components, interactions, flows and steps that do not
  exist there, and the choice is highlighted in the bar. Whatever exists in some environments
  only says so wherever it is shown, as "only in Production" or "not in Staging": on the cards of
  the map, in the lists of interactions, on a component's page, in the inventory and in the
  details of a flow step.
- **The filters** fold away behind **Filters** in the top bar, which shows how
  many are set; they stay open while one is set, so that a filtered page shows what filters it.
- **The theme** follows the system's light or dark setting. The **Auto** button in the top bar
  steps through Auto, Light and Dark; this browser remembers a pick.
- **The search** is one palette: the top bar shows it as a search field, and Ctrl+K (Cmd+K)
  opens it on every page. It searches every page by name, alias, codename or identifier, and the
  operations of the contracts by name, method and path, channel or message (`createCharge`,
  `POST /charges`), each leading straight to its place in the contract with a way back. A result
  says where it belongs: a component its domain, an operation its document, an interaction its
  two ends. With nothing typed it lists the pages the current one leads to: a component's
  domain, what it calls and what calls it, its flows, data, contracts and where it runs.

A domain's page is the architecture with that domain in the filter (`#/?domain=<id>`), and a
deployment resource's page the deployment with the resource selected
(`#/deployment?resource=<id>`).

### Labels and hints

The pages carry labels of a word or two and the counts, and leave the room to the drawing. What
a label means, what a count leaves out or why something is not drawn stands behind the **i**
beside it: resting the pointer on it, focusing it from the keyboard or tapping it on a phone
opens the explanation, and Escape, or a tap elsewhere, closes it. A level of coverage explains
itself the same way. The names and descriptions of the dataset are shown as they are written.

### Map pages

The home page, the architecture and a domain's page are one map page: the map of the system, or
of one domain, with an **inspector** beside it in the same place on every map page. A click on
the map selects and does not leave the page: a domain (its box zoomed out, or its name zoomed
in), a component or a line between two. Selecting a domain leaves the map where it is; a double
click on its box, or **Zoom to** in the inspector, zooms to its components, also when the domains
level is kept. The inspector previews the selection, with the link that opens it:
**Focus →** for a domain, **Open →** for a component or a system, **Interactions →** for a line. The
selection is kept in the address (`select=domain:<id>`, `select=system:<id>`,
`select=component:<id>`, `select=pair:<id>:<id>`), so Back from the page it opened finds the map
as it was. What is
selected stays lit wherever the pointer goes; pointing at another component or domain previews
its lines lightly, without labels, and the inspector stays with the selection. A click on an
empty part of the map, or Escape, clears the selection; a drag that moves the map does not. Each
level shows the selection at its own grain. Zoomed out to the domains, a selected component is
its domain, which names it, and its own lines rolled up into bands toward the other domains;
they run along the bands of all the traffic, which step back. A selected domain draws its bands
zoomed out only: zoomed in it keeps its ring, and the lines are those of the component selected
or pointed at, so that a large domain's lines do not cover its cards. The map keeps
its camera too, for each address without the selection, in this browser tab: Back, or a link to
the same address, finds it where it was left. A pane of another size by then starts on the usual
view, as does a browser that keeps no session data.

A system stands as a frame around its components, inside their domain, with its name at the
top. The name selects the system: its frame stands out, and like a domain zoomed in it draws no
lines of its own, so that its components' many lines do not cover the map; the lines are those of
the component selected or pointed at. The inspector previews it with its components and whom it
talks with, each counted once, and a double click on its name, or **Open** in the inspector, opens its page:
`#/system/<id>`. The page draws the system's neighborhood as a component's page draws its own,
its components in its frame, with the inspector beside it. It draws the lines of one component
at a time, the one selected or pointed at, out to the hops chosen; with nothing selected it draws
none, since the lines of all its components at once would cover it. Below are its components, the
interactions with the rest grouped by the component at the other end and each naming the
component of the system it belongs to, the interactions between its own components, and its
flows, data stores and contracts. The route of a flow and a component's neighborhood draw the
frames too, around the components of a system they show. The tree of pages puts a system
between its domain and its components, and search finds it by name, ID and alias.

A component's page draws only its neighborhood: its callers, the component and what it calls,
from left to right, by domain, with the component's lines out to the hops chosen. It works the
same way: a click on a neighbor or a line selects it, and a double click on a card opens its page,
here as on the map of the system. A neighbor selected takes the lines over: the page draws its
lines out to the hops chosen instead of the component's, one component at a time. Opened afresh, the
page arrives from a little further out, so that opening it from the map is a move rather than a
jump. With nothing selected the inspector sums up the component itself: whom it talks
with and how many of them are outside its domain, the flows it takes part in with how many of
their steps are its own, and the contracts it offers. Below the neighborhood, **Logs** says
where the component's logs can be read, when the dataset records log sources
([ADR 0021](adr/0021-log-sources.md)): each log source it writes to, with its system and kind, its
name in the environment chosen in the top bar (or in every environment, each with where it
applies), the filter for the component's own lines (such as `service.name: wallet-service`), the
other components that write there, and a link to the log tool when one is given, opened only
when clicked. The page of two components ends with
**Flows**: the flow steps that use their interactions, with the phase of each and a
link to the step.

The map of the system, and of a domain, leaves retired and peripheral components out, with the
lines to them, and the count above it says how many: a reader learning the system sees what it
is made of today. **Retired and peripheral** beside Logical and Deployment draws them
(`background=shown`), dashed and marked on the card, last in their domain so that the map
without them has no gaps. Their own pages, the flows they take part in and the lists show them
anyway. A deprecated component is always drawn, its card and its badges say so.

With nothing selected, the inspector sums up the scope: the whole system with its domains, or a
domain's page with its components, what it depends on and who uses it (grouped by the other
domain, with the protocols and the number of interactions), the flows it takes part in, its data
stores and contracts, and how well its components are known. A domain's page takes the domain's
name and description. A domain stays a technical grouping; the dataset has no separate notion of
a product.

### Your view: the map narrowed by hand

**Pick components** above the map narrows it to some domains, systems and components: a
newcomer sees only the few systems they work with, and a reader can mark what they already know
and see how it connects. The picker lists the domains with their systems and components, with a
search; checking a domain or a system takes all of its components. **With neighbors** adds the components one interaction away, drawn dashed around them. The map lays out only
what it shows, so that it stays compact, and the line above it says what it holds, with
**Edit** and **Show all**. With nothing selected the inspector lists what is picked,
each with **remove**; with a domain, system or component selected it offers **Show only** it, or
to add it to the view or take it out.

The address keeps the view: `show=<id>,<id>` lists the domains, systems and components picked,
by their IDs, and `around=1` adds what they talk with. It stays from page to page, so the map is
the same when the reader comes back to it, and a link or a saved view shows it to someone else.
The view narrows only the map; the other pages show everything the filters keep.

### Versions

The coverage chip of a component, on its page and in the inspector, leads to its row in the
inventory (`#/inventory?q=<id>`). Resting on it, or focusing it, opens what its description
rests on, a fact a line: each source with its version, its commit and when it was read, and the
version that runs in each environment, a version that no source was read at in another color.
The version and the commit link to the repository where its host is known; with such links the
details stay open while the pointer moves onto them, and without they close as it leaves the
chip. Escape closes them. A component's
page lists the version that runs with each deployment.

### Inventory

The inventory (`#/inventory`, in the tree below the sections) lists every component in one table:
its domain, kind and technology, how well it is known and what that rests on, whether it is
deprecated, retired or peripheral, the environments it exists in and the places it runs in, the
protocols of its interactions, and the contract documents that describe it, with how many
interactions reach it without one. Above the table it counts the
components covered, partially covered and uncovered, each count choosing that level in the
filter; below it, the sources the dataset rests on, with the version each was read at, its
commit and how long ago it was read. The version and the commit link to the repository where its
host is GitHub, GitLab, Bitbucket or Azure DevOps, the version as a tag of that name. The coverage
page's old address (`#/coverage`) leads here, sorted by coverage. The filters of the top bar
stand open there; they narrow it as they narrow every page, and **On the map** takes them to the map. A search by name, identifier, alias or technology (`q`), the lifecycle
(`lifecycle`), the contracts (`contract=documented`, `missing` or `none`) and, with more than one
environment, the components missing from some of them (`presence=partial`) narrow the table
only. A column's header sorts by it, and again the other way (`sort=<column>` or `-<column>`).

### Glossary

The glossary (`#/glossary`, in the tree below the sections) lists the business terms with their
definitions, other names and what they relate to. Each term shows who uses it with its meaning
(Common, Industry, or Company for the organisation's own words, which stand out), how much
prior knowledge it takes on a scale of four (Basic to Expert), and its topics. Above the list, a
search (`q`), the topics (`topic=<topic>,<topic>`, any of them), who uses it (`scope`), the level
(`level`) and what it concerns (`of=<id>`: a domain, a system or a component, counting the terms
of its components and systems too) narrow it, and it sorts by name or from basic to expert
(`sort=level`). A component's page leads to its terms. The terms shown download as two sheets
of comma-separated values to import into a spreadsheet: **Download as flashcards**, a header
and a card per term with the term on the front, its other names below it in small print, and
the definition on the back, then sound and repetition columns left empty and the scope, level and
topics as label and description pairs; and **Download as a quiz**, a question per term without a
header: "Which term means this?" in small print on a line of its own above the definition, a
note with its scope, level and topics, the right answer as 1, then the term and three other
terms of the glossary, those of the same topics first, each with its other names below it in
small print and its own definition as the hint, the right answer too. Cells are written as the
HTML the flashcard and quiz apps show: `<`, `>` and `&` are escaped and line breaks become
`<br>`.

Next to the downloads, **Open in** hands the terms shown to a learning app, such as a flashcard
or a quiz app, without a file ([ADR 0020](adr/0020-learning-apps-for-the-glossary.md)). It
opens the app's page in a new tab and passes it the same sheet inside the browser; the app
keeps it and lists it under the dataset's name and the filter in use, so it can be opened again
later without the viewer. The line under the filters says whether the app took the terms, or
why not. The apps come from `integrations.json` next to the viewer's page:

```json
{
  "integrations": [
    {
      "title": "Example Cards",
      "url": "https://cards.example.com/?receive",
      "format": "flashcards"
    },
    { "title": "Example Quiz", "url": "https://quiz.example.com/receive", "format": "quiz" }
  ]
}
```

`format` is the sheet the app takes (`flashcards` or `quiz`) and `url` the app's page that
receives it. The viewer's build lists two apps by default; a
[site](#a-site-with-your-model) can list others, or none with an empty list. An app takes
part by implementing the export protocol of ADR 0020: its page tells its opener that it is
ready, receives the export with `postMessage`, and answers whether it took it.

## How components and flows are drawn

The overview and component pages draw components with the renderer named by `graph`; flow
pages draw a flow with the one named by `flows` (ADR 0004): Map, C4 chart, Radial and List, and
on a flow page Route, Swimlane, Sequence and List. Every renderer shows the same facts; only the
drawing and the way around it differ.

The views are kept for trying them on real data, so the pages show no switch between them. A
right click on a drawing opens a menu of its views, on every page that draws one (components,
flows, data, contracts and deployment); the context menu key opens it from the keyboard. With
Shift held, on a link, in a field or on selected text, the browser's own menu opens instead. A view other than the default says so above the drawing, with the way back.

Components (`graph`):

- `map`, the default: one stable map by domain with semantic zoom: the domains and the
  traffic between them, then the components, then what each offers and the data it uses. A
  component page draws its neighborhood only, laid out like a flow's route. The map
  does not draw the deployment perspective; the C4 chart draws it instead, without a note. An
  arc bends further, always the same way, when that keeps it from
  passing under other cards, and a small dot marks where it starts, so that a line coming out
  from under a card does not seem to start there. The domains stand further apart, and the label
  of a band shorter than itself goes beside the band, so that the arrow stays in sight. Labels
  follow one switch, **Line labels** (`map.labels=off` turns it off): on, every line and
  band drawn has its label, at every level; off, none has. A closed label says, on every line and
  band alike, what runs there as the legend names it: how many calls, messages and data accesses,
  such as "3 calls, 1 message"; where one band's label has no room, every band of the view says
  only how many interactions. Its list names each interaction with its protocol and links it to
  its operation or, in red, to the gap where no contract describes it. A line's open label lists
  its first five interactions and below them leads to the **details** of the pair, saying how
  many more they hold; a long list scrolls, and the map pans to show an open label whole. One label is
  open at a time, with its interactions, until it is closed or another opens. The map has no Expand all
  and Collapse all; the other views keep them. Zooming out, a level gives way a little further
  out than where it appeared, so zooming out to see more components keeps them. The level
  buttons start with **Auto**, which follows the zoom and marks the level shown lightly; a level
  chosen is kept whatever the zoom, until Auto is chosen again. Choosing a level leaves the camera
  where it is, as it is chosen to see more of what is in view; only cards too small to read there
  bring the camera in to the level's own zoom, around the same point. The choice lasts in the browser
  tab, for each kind of map (architecture, data, hosting).
  **Full screen** shows the map, with the inspector beside it, on the whole screen; Escape or
  **Exit full screen** gives it back.
  A tag in the corner of a card says where the component runs, as its deployments record it:
  its cloud provider (**AWS**, **Azure**, **Google Cloud**, or **Cloud** when the dataset names
  none) or **On-premise**, in the environment chosen in the top bar or, with every
  environment shown, both when its environments differ, which the tag names on hover. Outside
  systems and components without a recorded place have none. The legend shows both tags.
  Each domain arranges its cards mixed by default: the cards that call one another inside it in
  layers, the caller above, and the others in a grid by kind and name. The view menu offers
  **In layers** and **In a grid** too, on trial (`map.layout=layered` or `grid`); the flow's
  route and the data map stay mixed. A map of more than 400 components uses a grid.
  Between two domains, one band stands for both directions, with an arrowhead at each end
  when the traffic goes both ways; its count and its list cover both.
  A crowded map, with more than 150 lines between components (or more than 400 components),
  draws its lines on demand, as drawn whole they would hide one another and the domains. At the
  domains level it draws no bands while nothing is selected or pointed at; pointing at a domain
  previews all of its bands without labels, and selecting it draws them lit, with their labels
  toward the other domains. Between components it draws the lines of
  the component selected, with their labels, of the one pointed at, without, and of the neighborhood on a component page. **Lines on selection** above the map says so.
- `c4`: C4-style boxes inside their domains, or where they run in the deployment perspective.
  A component page shows its context: callers above, what it calls below, data and channels to
  the right, outside systems to the left. `c4.level=landscape` shows each domain as one box.
- `radial`: rings around one component, its callers on the left and what it calls on the
  right; on component pages only.
- `list`: nested lists with every edge as an entry that expands into its interactions.

Flows (`flows`):

- `route`, the default: one way through the flow played on the component map, subflows
  inline, with a choice at each decision. `route.way` names the choices that differ from the
  usual way, as `<step>.<option>` joined by `_`, for example `duplicate-check.1`. A link to a
  step that the way does not reach gets the way that leads there, in place of the old address.
  **Play** moves through the steps by itself within one history entry: started from no step or
  from the last one, it adds the first step once, and the steps after it replace each other. Any
  other move stops it. **Follow** keeps the current step in view: the view frames both
  ends of the step, zooming out as far as two distant components need. The route starts with the
  components level kept, so that they and the arrow between them stay drawn at any zoom; **Auto**
  among the level buttons lets the level follow the zoom instead. **Full screen** shows the route
  and the step's details on the whole screen. The route draws only the components the flow
  reaches, on every way through it: its domains in the order the flow first reaches them, in
  rows, each with its components in that order, far enough apart for the arrow of a step to show
  beside its number. Those off the way shown step back, so that the picture stays the same from
  way to way. **On the whole map** in the view menu (`route.scope=map`) plays the flow on the map
  of every component instead.
- `swimlane`: a flowchart from left to right with a lane per component, or per domain with
  `swimlane.lanes=domain`.
- `sequence`: a sequence diagram, the components that take part across the top and time
  running down. A request is a solid arrow, a message sent on an open one, an answer a dashed
  one. A choice is an alt fragment, parallel branches a par fragment, a retry a loop, a failure
  path a break, and a subflow a ref box that opens the subflow on a double click. The arrow keys,
  Home and End walk through the steps; the size buttons scale the drawing.
- `list`: the steps as nested lists.

Phases: a flow with phases (see the [producer guide](producer-guide.md#phases)) lists them
above the drawing in every flow
view, the current step's phase filled and its description below. A phase leads to its first step
in the walkthrough; one that the way of the route does not reach is dashed and leads to a way
that does. The walkthrough names the phase ("Phase 3 of 6"). The route, the swimlane and the sequence
fade the steps of the other phases, and the list names each phase over its first step.

The details of the selected step are the same in every flow view and go from the meaning to the
detail: what happens, who talks to whom and how, where it happens when that is not in every
environment, and how well that is known when the step rests on components that are only
partially covered or uncovered; then what can go wrong, the documented operations and what goes
over the wire.

Environments: with every environment shown, a flow shows all its steps, and a step that happens
in some environments only says so ("only in Staging"). With one environment chosen in the top
bar, a flow shows only the steps that happen there, in its subflows too: the walkthrough, the
ways through it and the components the route draws follow. The list of flows leaves out those
that do not exist in the environment; a flow opened there anyway is shown as it runs where it
does, with a note.

The lists draw every page and stay available as the accessible views. The map does not draw
the deployment perspective yet, and the radial graph needs a component; on those pages the
C4 chart draws instead and says so. Diagram code loads only when a diagram is shown.

## How the data is drawn

The data pages draw the stores, their tables and who uses them with the renderer named by
`data` (ADR 0006): Diagram, Matrix, Focus, Map and List. All of them show the same details
beside the drawing: a table's fields, keys and links, who writes and reads it in which flows,
each component with the project it is built from and each list with how many projects it spans,
and what each snapshot of its store says differently; a store with its tables; or a component
with the tables it uses. A search finds tables and fields by name.

The filters narrow the data pages too. A read or a write counts when its interaction fits the
`env` and `protocol` filters and the component or the store fits the `domain`, `kind`, `tech`
and `coverage` filters, so `domain=accounting` shows the accounting databases with everyone
who uses them and whatever the accounting components read or write elsewhere. The pages list
the stores with such a read or write, and also the stores whose own component fits when no
interaction filter is set; a line under the title says how many stores the filters leave. A
store or table opened directly is shown even when the filters hide it, with the reads and writes
that count.

- `er`, the default: an entity-relationship diagram. Each table with its fields sits inside a
  frame for its database, crow's foot lines run from field to field, solid for a foreign key
  and dashed for a relation nothing enforces, and the readers and writers stand beside the
  databases. Each database switches between its snapshots, which marks what the chosen one
  lacks or describes differently. `er.fields=keys` shows only the fields that identify or
  point; `er.users=hidden` leaves out the readers and writers.
- `matrix`: tables down the side, the components (or, with `matrix.columns=flows`, the flows)
  across the top, and R, W or RW where they meet, with a check for tables nobody writes or
  reads. `matrix.reach=on` adds who may reach a table through another component, hatched: it
  is derived from the calls, not recorded. `matrix.grid=fields` lines up every field, key and
  index against the snapshots of its store, `matrix.differences=only` only what differs.
- `focus`: one table in the middle with every field and a mark per snapshot on each row, the
  tables it points to on the left and those pointing to it on the right, its writers and
  readers above. A table at the side moves to the middle. It draws table pages only.
- `map`: the component map with a data layer. A data store's card holds its tables, zoomed in
  their fields, and every read and write runs from a component to one table.
  `map.traffic=hidden` leaves out the other calls and messages.
- `list`: the stores, a store with its tables, a table with its fields, keys and indexes in one
  snapshot at a time (`snapshot=<id>`) and how the snapshots differ.

On large datasets the diagram shows every store up to 120 tables and the matrix up to 30,000
cells; beyond that they show the store a page is about and otherwise offer the list of stores.

## How the contracts are drawn

The contract pages draw the documents of the dataset with the renderer named by `contracts`
(ADR 0007): Reference, Graph, Payloads, Field index and Plain text. Beside the drawing, the
details show the same facts in each: an operation with who serves and who uses it, its
parameters, payloads and answers; a document; a component with what it offers and uses; or an
interaction that no document describes, with the reason the dataset gives.

The filters narrow the contract pages the same way: a use of an operation, and a call without a
contract, counts when its interaction fits the `env` and `protocol` filters and the user or the
provider fits the `domain`, `kind`, `tech` and `coverage` filters. The pages list the documents
with such a use, and also those offered by a fitting component when no interaction filter is
set; an operation without a use that counts is listed as unused. A line under the title says
how many documents the filters leave, and a document opened directly is shown whatever the
filters, with the uses that count. The operation cards beside flow steps are not filtered.

- `reference`, the default: API documentation. The page of every contract is an overview: how
  many documents, operations, unused operations and calls without a contract there are, then the
  documents, who serves each and how many components use it (resting on the number lists them),
  and the calls without a contract, each with why in a word. A document's page lists its
  operations with their callers, parameters, payloads and answers, and a request and response
  example made from the schema; a long description shows its first lines until it is opened. The
  panel of what is selected stands beside the page only while something is selected. The side
  list goes by document or, with **Paths** at its top (`reference.nav=paths`), by place across
  every document: trees of HTTP paths, GraphQL fields, gRPC methods and channels, a segment a row, a chain of
  segments that holds nothing else joined into one, the branches in alphabetical order. A path's
  name lists everything under it on the page (`reference.path`), from every document that has
  it, with who serves each operation and how many components use it; an operation opens in its
  document.
- `graph`: each document as a box with its operations, between the components that use them on
  the left and the one that offers it on the right; interactions without a contract are red
  dashed lines, unused operations amber rows. `graph.family` shows one kind of document
  (`http`, `graphql`, `grpc`, `events` or `files`), `graph.gaps=only` lights up only what is missing.
- `payloads`: the payloads by operation. A chosen payload (`payloads.payload`, its position in
  the operation) or definition (`payloads.definition`) shows field by field with type, limits
  and description, and how often each field occurs elsewhere; a chosen field
  (`payloads.field`) lists every place it is used and whether its type agrees.
- `fields`: the payloads by contract, as a tree of fields under each document, with a search
  over field names whatever their spelling, the fields that travel through many contracts, and
  the names used with different types. `fields.item` keeps the chosen entry, `fields.name` the
  chosen field name.
- `raw`: the exact fragment an address names, every definition it needs, and the whole document
  as text. It draws every page and stays the accessible view.

Two other views use the contracts. The route flow view shows beside the map what the current
step sends and gets back, as a card per operation with the request's main fields and the
possible answers, or says that no document describes the step. On the component map, the label
of every line says how many documented operations it uses, and marks in red the interactions
that have no contract; its list links each one to its operation or to the gap.

On large datasets the graph draws everything up to 40 documents and 400 lines; beyond that it
draws the document, or the component, that is selected, with what is around it, and otherwise
offers the list of documents.

## How the deployment is drawn

The deployment page draws where the components run with the renderer named by `deployment`
(ADR 0008): Infrastructure, Matrix, Topology and Hosting map. Each shows one environment, the
one chosen in the `env` filter or else the first, and switches it with the same filter; the
other filters narrow down the components. Beside the drawing, the details show the same facts
in each view: a component with where it runs in every environment and the calls it makes or
receives across a boundary; a resource with what holds it, what it holds and what runs on it;
or a call with its two ends and the environments it exists in.

- `infrastructure`, the default: the resources of the environment as boxes inside boxes, the
  components inside the resource they run on, and beside them the outside systems, the
  components with no recorded place and those that do not run in the environment. A selected
  component lights up what it talks to.
- `matrix`: every component against every environment, with the resource it runs on, its
  place, and what differs between the environments; then the calls that exist in some
  environments only. `matrix.differences=only` leaves out the components that run the same
  way everywhere. It is a table and stays the accessible view.
- `topology`: the outside systems, the cloud and on-premise side by side, with the links
  between them, such as a VPN, and the components with no recorded place in between. The calls
  that cross from one place to another are drawn thick and listed by boundary below.
  `topology.calls=across` leaves out the calls inside one place.
- `hosting`: the component map, each card colored by how the component is hosted: a cluster or
  container platform, a managed service, a virtual machine or host, outside, or no recorded
  place.

The views read the deployment from the dataset as follows; nothing that is not recorded is
guessed:

- A component runs where its deployment for the environment places it, or else where its
  deployment without an environment does. A component without any deployment, such as a
  channel or an outside system, takes part in an environment when a placed component calls it
  or is called by it there.
- Its place is on-premise when the outermost resource above it has the provider
  `on-premise`, and the cloud for any other provider. Outside systems are outside; a component
  without a deployment in the environment has no recorded place.
- How it is hosted follows the kind of its resource: `bucket`, `managed-gateway`, `function`,
  `managed-database` and `managed-queue` are managed services, `vm` and `host` machines, and
  every other kind a cluster or container platform.
- A resource belongs to the environment it or its nearest parent names, and to every
  environment when none does. A `network` with nothing deployed to it and nothing inside it is
  a link between places.

On large datasets the topology puts the components of one domain in one place into one box
above 150 components, and draws the calls between two places as one band; a box narrows the
view to its domain.

## Saved views

**Saved views** in the top bar stores the current address under a name. Saved views are
kept apart from the dataset: the browser keeps them per dataset ID, and they can be
exported to and imported from a file such as `wallet-demo.views.json`:

```json
{
  "overlayVersion": 1,
  "datasetId": "wallet-demo",
  "views": [
    {
      "id": "view-mg1x2k3",
      "name": "Ledger in production",
      "hash": "#/component/ledger-service?env=production",
      "createdAt": "2026-10-11T10:00:00.000Z"
    }
  ]
}
```

Only addresses inside the viewer (starting with `#/`) are accepted. When a dataset no
longer contains an object that a saved view refers to, the view is marked instead of
removed, because stable IDs (and `formerIds`) usually make such links work again.

## LikeC4

A LikeC4 page of the dataset can be built and served next to the viewer, under `/likec4/`; see
[LikeC4](likec4.md). When the server has one for the open dataset, component pages, flow pages
and the overview offer **Open in LikeC4**, which opens the matching LikeC4 view in a new tab: the
landscape, the domain when one domain is chosen, the environment in the deployment perspective,
or the dynamic view of the flow's usual way.

## A site with your model

The viewer usually starts with a choice: a dataset file from the disk, or one of the demos. A
team that describes its own system gives its readers a site instead, which opens that system's
dataset at once:

```sh
npm run viewer:build
npx domain-map site my-system.oecm.yaml --output site
```

- The site holds the built viewer, the model as `dataset.json` and nothing else: no demos, no
  start page and no **Open another**. The top bar shows the dataset's name.
- The model is checked first, like `domain-map validate`; a model with errors writes no site.
  It must be one resolved document, with its contract documents embedded.
- Every address of the site shows the same dataset, so links can be shared as they are. An
  address with a `dataset` parameter, such as a link to a demo, also shows it.
- Run the command again to update the site. It writes only into an empty directory or over a
  site it wrote before; entries starting with a dot, such as `.git`, stay. Replacing
  `dataset.json` by hand works as well: the viewer asks the server for it on every load.
- `--likec4 <directory>` adds a [LikeC4](likec4.md) page of the dataset under `likec4/`, and
  `--viewer <directory>` takes the viewer from elsewhere than `packages/viewer/dist`.
- `--integrations <file>` writes the [learning apps](#glossary) the glossary offers its terms
  to as the site's `integrations.json`, instead of the viewer's list; a file with
  `{"integrations": []}` offers none. Each entry is checked, and one that cannot be used stops
  the command. Replacing `integrations.json` by hand works as well.

Serve the directory with any web server: `npm run viewer -- --dir site` on this computer, or an
internal web server for a team. Opened from the disk, the page cannot read its dataset. On
another server, send the headers of the local one (`packages/viewer/serve.ts`), above all the
Content Security Policy in `packages/viewer/security.ts`; without it, the viewer works but the
browser no longer enforces that it stays offline.

How the viewer finds the dataset is in [ADR 0014](adr/0014-a-site-with-its-dataset.md).

## Privacy and offline use

- The viewer makes no network requests except to the local server it was loaded from:
  no telemetry, no remote fonts, scripts or images, and no automatic requests to URLs in a
  dataset. External links open only when clicked. To offer LikeC4 links, the viewer reads
  `likec4/views.json` from the server it was loaded from, once per page load, and a
  [site](#a-site-with-your-model) reads its dataset from there too. The glossary reads
  `integrations.json` from there in the same way.
- **Open in** in the glossary opens a learning app's page, which is on another site, only when
  clicked, and hands that page the terms shown inside the browser. The app keeps them in the
  browser; whatever else it does with them is up to the app, so a site lists only the apps it
  trusts, or none.
- A Content Security Policy enforces this in the browser, and the browser tests fail on
  any request outside the viewer.
- Dataset text is shown as text; no markup or scripts from a dataset are executed.
- The local server only listens on `127.0.0.1` and answers requests addressed to it.
