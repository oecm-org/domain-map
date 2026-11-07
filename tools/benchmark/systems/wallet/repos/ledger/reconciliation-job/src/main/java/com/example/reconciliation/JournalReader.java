package com.example.reconciliation;

import java.time.LocalDate;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;

/** Reads journal entries and their postings; the job's database user can only read. */
public class JournalReader {
  private final JdbcTemplate jdbc;

  public JournalReader(DataSource dataSource) {
    this.jdbc = new JdbcTemplate(dataSource);
  }

  /** Entries of the day and the three days before, as settlement lines can arrive late. */
  public List<JournalLine> entriesAround(LocalDate day) {
    return jdbc.query(
        "SELECT e.movement_id, p.side, p.amount, p.currency"
            + " FROM ledger.journal_entries e JOIN ledger.postings p ON p.entry_id = e.entry_id"
            + " WHERE e.booked_at >= ?::date - 3 AND e.booked_at < ?::date + 1",
        (rs, i) -> new JournalLine(rs.getString(1), rs.getString(2), rs.getBigDecimal(3), rs.getString(4)),
        day, day);
  }
}
