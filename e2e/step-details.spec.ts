import { expect, test } from './guard.ts';

// The details of a step say how well it is known when its interaction rests on indirect sources.
test('a step that is not fully covered says so, a covered one stays quiet', async ({ page }) => {
  const details = page.getByRole('region', { name: 'Step' });
  await page.goto('/#/flow/top-up/step/receive-callback?dataset=demo');
  await expect(details).toContainText('partially covered');
  await expect(details).toContainText('Described from indirect sources');

  await page.goto('/#/flow/top-up/step/charge-card?dataset=demo');
  await expect(details).toContainText('Charge card');
  await expect(details).not.toContainText('covered');
});
