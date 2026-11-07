CREATE SCHEMA IF NOT EXISTS payments;

CREATE TABLE payments.transfers (
  movement_id       uuid           NOT NULL PRIMARY KEY,
  kind              text           NOT NULL, -- top-up, transfer or refund
  status            text           NOT NULL,
  from_wallet_id    uuid           REFERENCES wallet.wallets (wallet_id),
  to_wallet_id      uuid           REFERENCES wallet.wallets (wallet_id),
  amount            numeric(19, 4) NOT NULL,
  currency          char(3)        NOT NULL,
  quote_id          text,
  idempotency_key   text           NOT NULL UNIQUE,
  provider_event_id text,
  created_at        timestamptz    NOT NULL DEFAULT now()
);

CREATE INDEX transfers_by_status ON payments.transfers USING btree (status, created_at);
