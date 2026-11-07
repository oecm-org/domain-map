// Calls to the wallet's public API, behind the API gateway (api/public-api.openapi.yaml in the
// wallet-platform repository).
const base = import.meta.env.VITE_API_BASE_URL;

let accessToken = '';

async function call<T>(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await response.json(); // problem+json with type and title
  return response.json() as Promise<T>;
}

export async function signIn(email: string, password: string) {
  const session = await call<{ accessToken: string; expiresAt: string }>('POST', '/sessions', {
    email,
    password,
  });
  accessToken = session.accessToken;
  return session;
}

export const listWallets = () => call<Wallet[]>('GET', '/wallets');

export const createQuote = (sell: Money, buyCurrency: string) =>
  call<Quote>('POST', '/quotes', { sell, buyCurrency });

/** The card token comes from the provider's card form; card numbers never reach the wallet. */
export const startTopUp = (walletId: string, amount: Money, cardToken: string) =>
  call<Movement>(
    'POST',
    '/top-ups',
    { walletId, amount, cardToken },
    { 'Idempotency-Key': crypto.randomUUID() },
  );

export const startTransfer = (
  fromWalletId: string,
  toWalletId: string,
  amount: Money,
  quoteId?: string,
) =>
  call<Movement>(
    'POST',
    '/transfers',
    { fromWalletId, toWalletId, amount, quoteId },
    { 'Idempotency-Key': crypto.randomUUID() },
  );

export interface Money {
  amount: string;
  currency: string;
}
export interface Wallet {
  walletId: string;
  available: Money;
  reserved: Money;
}
export interface Quote {
  quoteId: string;
  sell: Money;
  buy: Money;
  rate: string;
  expiresAt: string;
}
export interface Movement {
  movementId: string;
  kind: 'top-up' | 'transfer' | 'refund';
  status: 'pending' | 'completed' | 'rejected' | 'failed' | 'refunded';
  amount: Money;
}
