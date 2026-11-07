package com.example.ledger;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Reports taxable events. Nobody has said who runs the receiving endpoint. */
@Component
public class TaxReporter {
  private final RestClient http;

  public TaxReporter(@Value("${tax.report-url}") String url) {
    this.http = RestClient.create(url);
  }

  public void reportIfTaxable(PostingRequest request) {
    if (request.postings().stream().anyMatch(p -> p.account().startsWith("fx:"))) {
      http.post().body(request).retrieve().toBodilessEntity();
    }
  }
}
