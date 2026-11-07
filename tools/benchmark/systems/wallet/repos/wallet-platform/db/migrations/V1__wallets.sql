CREATE SCHEMA IF NOT EXISTS wallet;

CREATE TABLE wallet.wallets (
  wallet_id   uuid        NOT NULL PRIMARY KEY,
  customer_id uuid        NOT NULL,
  currency    char(3)     NOT NULL, -- ISO 4217
  status      text        NOT NULL, -- open or closed
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT one_wallet_per_currency UNIQUE (customer_id, currency)
);

CREATE INDEX wallets_by_customer ON wallet.wallets USING btree (customer_id);
