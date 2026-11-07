import { useState } from 'react';
import { startTopUp, type Movement } from '../api/client.ts';
import { CardForm } from '../components/CardForm.tsx';

/** Adds money from a card. The result is shown as pending until the provider confirms it. */
export function TopUp({ walletId, currency }: { walletId: string; currency: string }) {
  const [amount, setAmount] = useState('');
  const [movement, setMovement] = useState<Movement>();
  const [error, setError] = useState<string>();

  const submit = async (cardToken: string) => {
    try {
      setMovement(await startTopUp(walletId, { amount, currency }, cardToken));
    } catch (problem) {
      setError((problem as { title: string }).title);
    }
  };

  if (movement)
    return (
      <p>
        Your top-up of {amount} {currency} is {movement.status}.
      </p>
    );
  return (
    <form>
      <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
      <CardForm onToken={submit} />
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
