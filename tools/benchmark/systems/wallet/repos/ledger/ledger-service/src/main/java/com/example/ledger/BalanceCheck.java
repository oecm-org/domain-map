package com.example.ledger;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import org.springframework.stereotype.Component;

/** Debits must equal credits in every currency of a journal entry. */
@Component
public class BalanceCheck {
  public void requireBalanced(List<PostingRequest.Posting> postings) {
    var sums = new HashMap<String, BigDecimal>();
    for (var p : postings) {
      var signed = "debit".equals(p.side()) ? p.amount() : p.amount().negate();
      sums.merge(p.currency(), signed, BigDecimal::add);
    }
    sums.forEach((currency, sum) -> {
      if (sum.signum() != 0) {
        throw new UnbalancedEntryException(currency, sum);
      }
    });
  }
}
