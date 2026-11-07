package com.example.ledger;

import java.math.BigDecimal;
import java.util.List;

/** A postingRequested message of api/ledger-postings.asyncapi.yaml. */
public record PostingRequest(String entryId, String idempotencyKey, String movementId, List<Posting> postings) {
  public record Posting(String account, String side, BigDecimal amount, String currency) {}
}
