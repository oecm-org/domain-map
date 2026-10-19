# Visual iteration H: the domain matrix

A system with a dozen domains that all talk to one another draws, on the map, a band between
almost every pair. Since 0.11.0 a crowded map draws those bands on demand, one domain at a time.
That answers what one domain depends on, but not the question across the whole system: which
domains depend on which, and where most of the traffic runs. A table answers it at a glance,
whatever the number of domains.

## What is tried

The `matrix` view of the components, on the architecture overview, chosen from the right-click
view menu:

- A row for each domain that calls, sends to or uses, a column for each domain on the other end,
  and the components without a domain as one more of each. A cell counts the interactions that
  way, shaded on a square-root scale relative to the busiest pair of different domains; a
  domain's traffic within itself is hatched apart. Totals close each row and column.
- A row opens into its components, with their own counts toward each domain, so that it shows
  which components of a domain reach the others.
- A cell opens below the table into the connections behind it, the busiest first, each opening
  into its interactions and leading to the pair's page.
- A domain's name selects it, and the inspector sums it up, as on the map.
- The open rows and the open cell are in the address, so a view of the matrix can be shared.

It draws the logical perspective of the overview only; component pages and the deployment
perspective keep their views, and say so.

## Decision

Parked on 2026-10-20: tried on the preview site, it did not prove useful yet next to the
crowded map's bands on demand. The pull request stays open as a draft, to take up again if the
need comes back.
