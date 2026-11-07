package com.example.identity;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Signs a customer in and issues an access token that is valid for 15 minutes. */
@RestController
public class SessionController {
  private final Customers customers;
  private final Tokens tokens;

  public SessionController(Customers customers, Tokens tokens) {
    this.customers = customers;
    this.tokens = tokens;
  }

  public record Credentials(String email, String password) {}

  public record Session(String accessToken, Instant expiresAt) {}

  @PostMapping("/sessions")
  public Session signIn(@RequestBody Credentials credentials) {
    var customer = customers.authenticate(credentials.email(), credentials.password());
    var expiresAt = Instant.now().plus(15, ChronoUnit.MINUTES);
    return new Session(tokens.issue(customer.id(), expiresAt), expiresAt);
  }
}
