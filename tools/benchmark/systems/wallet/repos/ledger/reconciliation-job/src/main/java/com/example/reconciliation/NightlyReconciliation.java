package com.example.reconciliation;

import java.time.LocalDate;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * The night run: started at 02:00 by cron on the batch VM (deploy/batch-vm/reconciliation.cron).
 * Downloads yesterday's settlement file, matches its lines with journal entries by movement ID
 * and books a balanced correction through the ledger service for each difference.
 */
public final class NightlyReconciliation {
  private static final Logger log = LoggerFactory.getLogger(NightlyReconciliation.class);

  public static void main(String[] args) throws Exception {
    var config = Config.load();
    var day = LocalDate.now().minusDays(1);

    // settlement-YYYY-MM-DD.csv; up to 5 attempts, 10 minutes apart, then the operations team
    // is alerted.
    var file = new SettlementDownloader(config).download(day, 5, java.time.Duration.ofMinutes(10));
    if (file.isEmpty()) {
      Alerts.operations("Settlement file for " + day + " is missing");
      System.exit(2);
    }

    var journal = new JournalReader(config.datasource());
    List<Difference> differences = Matcher.match(SettlementFile.parse(file.get()), journal.entriesAround(day));

    var ledger = new LedgerClient(config.ledgerUrl()); // POST /corrections
    for (var difference : differences) {
      ledger.bookCorrection(difference.toCorrection());
    }
    log.info("reconciled {}: {} differences booked", day, differences.size());
  }
}
