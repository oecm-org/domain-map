CREATE TABLE payments.top_ups (
  movement_id        uuid           NOT NULL PRIMARY KEY,
  wallet_id          uuid           NOT NULL REFERENCES wallet.wallets (wallet_id),
  provider_reference text,
  amount             numeric(19, 4) NOT NULL,
  currency           char(3)        NOT NULL
);
