package com.example.ledger;

import java.math.BigDecimal;

public class UnbalancedEntryException extends RuntimeException {
  public UnbalancedEntryException(String currency, BigDecimal difference) {
    super("Entry does not balance in " + currency + " by " + difference);
  }
}
