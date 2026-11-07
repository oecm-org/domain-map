import { randomUUID } from 'node:crypto';

/** How long a quote can be confirmed after it was issued. */
export const QUOTE_TTL_SECONDS = 30;

export interface Quote {
  quoteId: string;
  sellCurrency: string;
  buyCurrency: string;
  sellAmount: string;
  buy: { amount: string; currency: string };
  rate: string;
  expiresAt: string;
  used: boolean;
}

const quotes = new Map<string, Quote>();

export function issueQuote(
  sellCurrency: string,
  buyCurrency: string,
  sellAmount: string,
  rate: number,
): Quote {
  const quote: Quote = {
    quoteId: randomUUID(),
    sellCurrency,
    buyCurrency,
    sellAmount,
    buy: { amount: (Number(sellAmount) * rate).toFixed(2), currency: buyCurrency },
    rate: rate.toFixed(6),
    expiresAt: new Date(Date.now() + QUOTE_TTL_SECONDS * 1000).toISOString(),
    used: false,
  };
  quotes.set(quote.quoteId, quote);
  return quote;
}

/** Uses a quote once; undefined when it is unknown, expired or already used (answered with 409). */
export function confirmQuote(quoteId: string, now = Date.now()): Quote | undefined {
  const quote = quotes.get(quoteId);
  if (!quote || quote.used || Date.parse(quote.expiresAt) < now) return undefined;
  quote.used = true;
  return quote;
}
