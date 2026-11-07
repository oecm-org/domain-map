-- Optimistic locking for concurrent balance changes.
ALTER TABLE wallet.balances ADD COLUMN version bigint NOT NULL DEFAULT 0;
