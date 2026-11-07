CREATE TABLE wallet.balances (
  wallet_id  uuid           NOT NULL PRIMARY KEY REFERENCES wallet.wallets (wallet_id),
  available  numeric(19, 4) NOT NULL,
  reserved   numeric(19, 4) NOT NULL,
  updated_at timestamptz    NOT NULL
);
