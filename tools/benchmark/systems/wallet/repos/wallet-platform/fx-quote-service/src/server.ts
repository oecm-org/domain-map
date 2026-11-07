import { createServer } from 'node:http';
import { confirmQuote, issueQuote } from './quotes.ts';
import { currentRate } from './rates.ts';

const log = (message: string, fields: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ 'service.name': 'fx-quote-service', message, ...fields }));

createServer(async (req, res) => {
  const send = (status: number, body?: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body === undefined ? undefined : JSON.stringify(body));
  };

  if (req.method === 'POST' && req.url === '/quotes') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const { sellCurrency, buyCurrency, sellAmount } = JSON.parse(raw);
    return send(
      201,
      issueQuote(
        sellCurrency,
        buyCurrency,
        sellAmount,
        await currentRate(sellCurrency, buyCurrency),
      ),
    );
  }

  const confirmation = req.url?.match(/^\/quotes\/([^/]+)\/confirmation$/);
  if (req.method === 'POST' && confirmation) {
    const quote = confirmQuote(confirmation[1]!);
    if (!quote) {
      log('quote expired or used', { quoteId: confirmation[1] });
      return send(409, { type: 'quote-expired', title: 'The quote expired or was already used.' });
    }
    return send(200, quote);
  }

  send(404);
}).listen(8080);
