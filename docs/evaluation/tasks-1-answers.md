# Iteration 1 answers

The expected answers to the [iteration 1 tasks](tasks-1.md), all taken from the demo
dataset.

- **T1.** The reconciliation job, over HTTP (it books corrections), and the transfer
  service, over Kafka through the ledger postings channel.
- **T2.** Directly: the transfer service (gRPC). One step further: the API gateway, which
  passes top-ups and transfers to the transfer service.
- **T3.** Five interactions: sign in, read balances, request exchange quote, start top-up
  and start transfer. "Request exchange quote" asks for the quote.
- **T4.** Accounting, together with the ledger service and the ledger database.
- **T5.** The ledger service, the reconciliation job, the ledger database and the data
  center message broker. Work arrives through the ledger postings channel: the transfer
  service publishes posting requests over Kafka, and the ledger service consumes them.
- **T6.** The table `journal_entries` in the ledger database, with the index
  `entries_by_movement`.
- **T7.** `POST /charges` (`createCharge`): `cardToken`, `amount`, `currency` and
  `merchantReference`.
- **T8.** The message `postingRequested`. A posting has `account`, `side`, `amount` and
  `currency`; `side` is `debit` or `credit`.
- **T9.** `POST /transfers` (`startTransfer`) needs the `Idempotency-Key` header. Repeating
  a request with the same key returns the original result. The error response is `422`
  with a problem description (`type`, `title`, `detail`).
- **T10.** `POST /internal/top-ups` (`createTopUp`) answers `202`: the top-up stays pending
  until the payment provider reports the result.
