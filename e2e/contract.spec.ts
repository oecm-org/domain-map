import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

// The renderer under test is the build's default, or the one named by DOMAINMAP_CONTRACTS.
const contracts = process.env['DOMAINMAP_CONTRACTS']
  ? `&contracts=${process.env['DOMAINMAP_CONTRACTS']}`
  : '';

/** Text the contract renderer shows without further clicks. */
function shown(page: Page, text: string) {
  return page.locator('[data-contract-renderer]').getByText(text).filter({ visible: true }).first();
}

async function expectShown(page: Page, texts: readonly string[]) {
  for (const text of texts) await expect(shown(page, text), text).toBeVisible();
}

test.describe('@contract journeys', () => {
  test('shows the fields an operation needs and its answer', async ({ page }) => {
    await page.goto(`/#/contract/provider-api?op=createCharge&dataset=demo${contracts}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('createCharge');
    await expectShown(page, ['cardToken', 'merchantReference', '202']);
  });

  test('shows referenced parameters and error responses', async ({ page }) => {
    await page.goto(`/#/contract/public-api-openapi?op=startTransfer&dataset=demo${contracts}`);
    await expectShown(page, ['Idempotency-Key', '422']);
  });

  test('shows the payload of an AsyncAPI message', async ({ page }) => {
    await page.goto(
      `/#/contract/ledger-postings-asyncapi?channel=ledgerPostings&message=postingRequested&dataset=demo${contracts}`,
    );
    await expectShown(page, ['idempotencyKey', 'postings']);
  });

  test('shows the channel and messages of an AsyncAPI operation', async ({ page }) => {
    await page.goto(
      `/#/contract/transfer-events-asyncapi?op=receiveTransferStatus&dataset=demo${contracts}`,
    );
    await expectShown(page, ['transfer-status-topic', 'occurredAt']);
  });

  test('shows the procedures of a protobuf contract', async ({ page }) => {
    await page.goto(`/#/contract/wallet-funds-grpc?dataset=demo${contracts}`);
    await expectShown(page, ['ReserveFunds', 'idempotency_key']);
  });
});
