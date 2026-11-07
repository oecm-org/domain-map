# ledger

The books of the wallet: the ledger service, which books every money movement as balanced
double-entry postings, and the nightly reconciliation job. Both run in the main data center.
The data model is described on the ledger team's data model page (version 1.4).

- `ledger-service/`: consumes posting requests, writes journal entries, books corrections
- `reconciliation-job/`: compares the provider's settlement file with the ledger every night
- `deploy/`: manifests for the core cluster, the broker topics and the batch VM
