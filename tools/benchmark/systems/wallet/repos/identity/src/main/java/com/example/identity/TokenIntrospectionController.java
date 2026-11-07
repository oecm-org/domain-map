package com.example.identity;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Called by the API gateway for every client request, to check its access token. */
@RestController
public class TokenIntrospectionController {
  private final Tokens tokens;

  public TokenIntrospectionController(Tokens tokens) {
    this.tokens = tokens;
  }

  public record Introspection(String token) {}

  public record Result(boolean active, String customerId) {}

  @PostMapping("/tokens/introspection")
  public Result checkToken(@RequestBody Introspection request) {
    return tokens.verify(request.token())
        .map(customerId -> new Result(true, customerId))
        .orElse(new Result(false, null));
  }
}
