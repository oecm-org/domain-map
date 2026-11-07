package com.example.ledger;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;

/**
 * Consumes postingRequested messages from the transfer service. Kafka can redeliver a message;
 * the journal writer books each idempotency key only once.
 */
@Component
public class PostingRequestListener {
  private final BalanceCheck balanceCheck;
  private final JournalWriter journal;
  private final TaxReporter tax;

  public PostingRequestListener(BalanceCheck balanceCheck, JournalWriter journal, TaxReporter tax) {
    this.balanceCheck = balanceCheck;
    this.journal = journal;
    this.tax = tax;
  }

  @KafkaListener(topics = "ledger.postings.v1")
  public void onPostingRequested(PostingRequest request, Acknowledgment ack) {
    balanceCheck.requireBalanced(request.postings());
    if (journal.book(request)) {
      tax.reportIfTaxable(request);
    }
    ack.acknowledge();
  }
}
