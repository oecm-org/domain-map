# History of the ledger

Written in 2024 for new team members.

- 2021: the ledger moved out of the wallet monolith into its own service.
- 2022: posting requests arrive through RabbitMQ, on the `ledger-postings` queue of the data
  center's broker. The transfer service publishes them with a confirm channel.
- 2023: the nightly reconciliation job replaced the manual comparison of the settlement file.
- 2024: corrections are booked through the ledger API instead of directly in the database.
