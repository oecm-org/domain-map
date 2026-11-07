/** Rates are refreshed every minute from the treasury rate file mounted at /etc/fx/rates.json. */
import { readFile } from 'node:fs/promises';

export async function currentRate(sell: string, buy: string): Promise<number> {
  const rates: Record<string, number> = JSON.parse(await readFile('/etc/fx/rates.json', 'utf8'));
  const rate = rates[`${sell}/${buy}`];
  if (rate === undefined) throw new Error(`no rate for ${sell}/${buy}`);
  return rate;
}
