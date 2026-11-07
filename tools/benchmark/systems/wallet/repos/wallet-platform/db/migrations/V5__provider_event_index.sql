-- The provider can send the same payment result more than once. The eventId of the result is
-- stored with the movement, and this index refuses a second movement update with the same one.
CREATE UNIQUE INDEX transfers_by_provider_event
  ON payments.transfers USING btree (provider_event_id);
