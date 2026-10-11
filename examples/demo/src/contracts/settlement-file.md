# Settlement file format (fictional)

The payment provider publishes one file per day on its SFTP server, named
`settlement-YYYY-MM-DD.csv`. Each line is one charge or refund that the provider settled.

| Column               | Meaning                                           |
| -------------------- | ------------------------------------------------- |
| `provider_reference` | The provider's ID of the charge or refund         |
| `merchant_reference` | The wallet's movement ID, as sent with the charge |
| `type`               | `charge` or `refund`                              |
| `amount`             | Decimal amount                                    |
| `currency`           | ISO 4217 currency code                            |
| `settled_at`         | Date and time of settlement, in UTC               |

A line can appear one day after the payment itself, so the reconciliation job keeps
unmatched journal entries open for three days before it reports them.
