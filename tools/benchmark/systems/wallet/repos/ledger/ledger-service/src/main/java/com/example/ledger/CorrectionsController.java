package com.example.ledger;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Books corrections found by the nightly reconciliation; they must balance like any entry. */
@RestController
public class CorrectionsController {
  private final BalanceCheck balanceCheck;
  private final JournalWriter journal;

  public CorrectionsController(BalanceCheck balanceCheck, JournalWriter journal) {
    this.balanceCheck = balanceCheck;
    this.journal = journal;
  }

  @PostMapping("/corrections")
  public ResponseEntity<Void> bookCorrection(@RequestBody PostingRequest correction) {
    try {
      balanceCheck.requireBalanced(correction.postings());
    } catch (UnbalancedEntryException e) {
      return ResponseEntity.unprocessableEntity().build();
    }
    journal.book(correction);
    return ResponseEntity.status(201).build();
  }
}
