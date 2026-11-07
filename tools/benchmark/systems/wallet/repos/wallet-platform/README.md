# wallet-platform

The services that keep the wallets and move money. They are built and released together; the
version is in `VERSION`.

| Folder              | Language         |
| ------------------- | ---------------- |
| `wallet-service/`   | Kotlin, Spring   |
| `transfer-service/` | Go               |
| `risk-service/`     | Python, FastAPI  |
| `fx-quote-service/` | TypeScript, Node |

API documents are in `api/` and `proto/`, database migrations in `db/migrations/`, Kubernetes
manifests in `deploy/`.
