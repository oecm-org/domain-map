# Iteration 1 tasks

These tasks are the hands-on part of iteration 1. Each task is done in the baseline viewer
and in every candidate of its area, in the order the launcher suggests.

## How to work through them

1. Start the viewers with `npm run eval:serve`, open the launcher at
   `http://127.0.0.1:4100` and open each viewer from there once. Keep their tabs.
2. Take the tasks from top to bottom and the viewers in the order the launcher shows. In a
   viewer, open the **Evaluation** panel in the bottom right corner, pick the task and
   press **Start task**. The viewer jumps to the starting point of the task.
3. Solve the task, then press **Done**, or **Give up** after about five minutes. Rate how
   easy it was and add a comment when something got in the way.
4. After the last task in a viewer, answer the **Questionnaire** and press **Export
   session**. Move the exported file to `eval-results/sessions/`.

The answers are in [tasks-1-answers.md](tasks-1-answers.md). Read them only after the
session.

## Graph tasks

### T1. Who sends work to the ledger?

Area: graph

Find every component that sends requests or messages to the ledger service, directly or
through a queue or topic, and the protocol each of them uses.

### T2. What depends on the risk service?

Area: graph

Find the components that call the risk service directly, and the components that call
those, up to two steps away.

### T3. Between the web wallet and the API gateway

Area: graph

Find out how many separate interactions the web wallet has with the API gateway and which
one asks for an exchange quote. Collapse them again when you are done.

### T4. The accounting domain

Area: graph

Find out which domain the reconciliation job belongs to and which other components belong
to the same domain.

### T5. From the cloud to the data center

Area: graph

Find out which components run in the on-premise data center and how work from the cloud
part reaches them. Name the protocol.

### T6. The index behind reconciliation

Area: graph

The nightly reconciliation matches settlement lines with journal entries by movement ID.
Starting from the reconciliation job, find the table it reads and the index that makes
this lookup fast.

## Contract tasks

### T7. Charging the card

Area: contracts
Start: #/flows?dataset=demo

In the flow "Add money from a card", open the operation used by the step that charges the
card. Which fields must the request contain? Then go back to the flow step.

### T8. A posting request

Area: contracts

Open the message that the transfer service sends to the ledger postings channel. What does
a single posting consist of, and which values can its side take?

### T9. Starting a transfer

Area: contracts
Start: #/component/web-wallet?dataset=demo

Open the public API operation that the web wallet uses to start a transfer. Which header
must the request carry, what happens when a request is repeated, and which error response
can come back?

### T10. A top-up inside the cloud

Area: contracts
Start: #/component/api-gateway?dataset=demo

Find the operation of the transfer service that the API gateway calls to start a top-up.
What does the transfer service answer when it accepts the request?
