import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The phases of a flow, from the trial extension x-phases: its main stages above the drawing,
// each leading to its first step on the way the route shows.

const address = (path: string, extra = '') => `/#${path}?dataset=demo&flows=route${extra}`;
const phases = (page: Page) => page.getByRole('navigation', { name: 'Phases' });
const currentPhase = (page: Page) => phases(page).locator('[aria-current="step"]');

test('a phase leads to its first step and the walkthrough names it', async ({ page }) => {
  await page.goto(address('/flow/top-up'));
  await expect(phases(page).getByRole('listitem')).toHaveCount(6);
  await expect(currentPhase(page)).toHaveCount(0);

  await phases(page)
    .getByRole('link', { name: /Payment initiation/ })
    .click();
  await expect(page).toHaveURL(/\/step\/store-pending/);
  await expect(currentPhase(page)).toContainText('Payment initiation');
  await expect(page.getByRole('navigation', { name: 'Walkthrough' })).toContainText('Phase 3 of 6');
  await expect(phases(page)).toContainText('stored as pending');

  // Stepping on stays in the phase until the next one starts.
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page).toHaveURL(/\/step\/charge-sandbox/);
  await expect(currentPhase(page)).toContainText('Payment initiation');
});

test('a phase the shown way does not reach leads to a way that does', async ({ page }) => {
  await page.goto(address('/flow/top-up/step/reject-top-up'));
  await expect(currentPhase(page)).toContainText('Risk check');
  const callback = phases(page).getByRole('link', { name: /Provider callback/ });
  await expect(callback).toHaveAttribute('title', /Not on the way shown/);

  await callback.click();
  await expect(page).toHaveURL(/\/step\/await-payment-result/);
  await expect(currentPhase(page)).toContainText('Provider callback');
  await expect(phases(page).getByRole('link', { name: /Provider callback/ })).not.toHaveAttribute(
    'title',
    /Not on the way shown/,
  );
});

test('a contract opened from a step leads back to the same phase and way', async ({ page }) => {
  // The way on which the provider stays unreachable ends in the payment phase.
  await page.goto(address('/flow/top-up/step/charge-card', '&route.way=charge-card.1'));
  await expect(currentPhase(page)).toContainText('Payment initiation');
  await page.locator('.route-side').getByRole('link', { name: 'createCharge' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'POST /charges (createCharge)' }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Back to the flow step' }).click();
  await expect(page).toHaveURL(/\/step\/charge-card.*route\.way=charge-card\.1/);
  await expect(currentPhase(page)).toContainText('Payment initiation');
  await expect(phases(page).getByRole('link', { name: /Completion/ })).toHaveAttribute(
    'title',
    /Not on the way shown/,
  );
});

test('a flow without phases shows none', async ({ page }) => {
  await page.goto(address('/flow/refund/step/receive-refund-request'));
  await expect(page.getByRole('navigation', { name: 'Walkthrough' })).toContainText('Step 1 of');
  await expect(phases(page)).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Walkthrough' })).not.toContainText('Phase');
});

test('the other flow views show the phases too', async ({ page }) => {
  await page.goto('/#/flow/top-up/step/charge-card?dataset=demo&flows=list');
  await expect(
    page.locator('[data-flow-renderer="list"]').getByText('Phase 3: Payment initiation'),
  ).toBeVisible();
  await expect(currentPhase(page)).toContainText('Payment initiation');

  // The swimlane and the sequence fade the steps of the other phases.
  for (const view of ['swimlane', 'sequence']) {
    await page.goto(`/#/flow/top-up/step/charge-card?dataset=demo&flows=${view}`);
    const drawing = page.locator(`[data-flow-renderer="${view}"]`);
    await expect(drawing.locator('[data-step-key="charge-card"]').first()).not.toHaveClass(
      /out-of-phase/,
    );
    await expect(drawing.locator('[data-step-key="request-top-up"]').first()).toHaveClass(
      /out-of-phase/,
    );
  }
});
