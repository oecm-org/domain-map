package com.example.ledger;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** Writes a journal entry and its postings in one transaction. */
@Repository
public class JournalWriter {
  private final JdbcTemplate jdbc;

  public JournalWriter(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** Returns false when the idempotency key was booked before (a redelivered request). */
  @Transactional
  public boolean book(PostingRequest request) {
    try {
      jdbc.update(
          "INSERT INTO ledger.journal_entries (entry_id, idempotency_key, movement_id, booked_at)"
              + " VALUES (?, ?, ?, now())",
          request.entryId(), request.idempotencyKey(), request.movementId());
    } catch (DuplicateKeyException alreadyBooked) {
      return false;
    }
    int line = 1;
    for (var posting : request.postings()) {
      var accountId = jdbc.queryForObject(
          "SELECT account_id FROM ledger.accounts WHERE account_id = ? AND currency = ?",
          String.class, posting.account(), posting.currency());
      jdbc.update(
          "INSERT INTO ledger.postings (entry_id, line_no, account_id, side, amount, currency)"
              + " VALUES (?, ?, ?, ?, ?, ?)",
          request.entryId(), line++, accountId, posting.side(), posting.amount(), posting.currency());
    }
    return true;
  }
}
