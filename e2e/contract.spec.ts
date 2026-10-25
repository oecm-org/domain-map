import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';
import { CONTRACT_RENDERERS_UNDER_TEST, contractRenderersUnderTest } from './renderers.ts';
import { switchView } from './views.ts';

interface Item {
  type: 'operation' | 'document' | 'gap' | 'component';
  id: string;
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ContractTestApi {
  renderer: string;
  items(): Item[];
  reveal(item: string): void;
}

const DEFAULT = CONTRACT_RENDERERS_UNDER_TEST[0]?.id ?? 'raw';

/** The documents of the demo, in dataset order. */
const DOCUMENTS = [
  'public-api-openapi',
  'identity-api',
  'transfer-api',
  'wallet-api',
  'wallet-funds-grpc',
  'fx-api',
  'provider-api',
  'ledger-api',
  'transfer-events-asyncapi',
  'ledger-postings-asyncapi',
  'settlement-file',
];

function drawn(page: Page): Promise<{ renderer: string; items: Item[] } | undefined> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapContractTest?: ContractTestApi })
      .__domainMapContractTest;
    return api ? { renderer: api.renderer, items: api.items() } : undefined;
  });
}

/** Waits until the given renderer drew the page, so that no journey passes on a fallback. */
async function drawnBy(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-contract-renderer="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await drawn(page))?.renderer).toBe(id);
}

/** Clicks the middle of a drawn item, after bringing it into view. */
async function clickItem(page: Page, item: string): Promise<void> {
  const split = item.indexOf(':');
  const type = item.slice(0, split);
  const id = item.slice(split + 1);
  const find = async () =>
    (await drawn(page))?.items.find((entry) => entry.type === type && entry.id === id);
  await expect.poll(async () => (await find()) !== undefined).toBe(true);
  await page.evaluate((target) => {
    (
      window as unknown as { __domainMapContractTest?: ContractTestApi }
    ).__domainMapContractTest?.reveal(target);
  }, item);
  let box = await find();
  await expect
    .poll(async () => {
      const before = box;
      box = await find();
      return before !== undefined && box !== undefined && before.x === box.x && before.y === box.y;
    })
    .toBe(true);
  if (!box) throw new Error(`${item} is not drawn`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Text the contract renderer shows without further clicks. */
function shown(page: Page, text: string) {
  return page.locator('[data-contract-renderer]').getByText(text).filter({ visible: true }).first();
}

async function expectShown(page: Page, texts: readonly string[]) {
  for (const text of texts) await expect(shown(page, text), text).toBeVisible();
}

for (const renderer of contractRenderersUnderTest()) {
  const { id } = renderer;
  const address = (path: string, extra = '') => `/#${path}?dataset=demo&contracts=${id}${extra}`;

  test.describe(`@contract journeys [${id}]`, () => {
    test('shows every contract document', async ({ page }) => {
      await page.goto(address('/contracts'));
      await drawnBy(page, id);
      await expect
        .poll(async () =>
          [
            ...new Set(
              (await drawn(page))?.items
                .filter((item) => item.type === 'document')
                .map((item) => item.id),
            ),
          ].sort(),
        )
        .toEqual([...DOCUMENTS].sort());
    });

    test('shows only the documents the filters leave', async ({ page }) => {
      await page.goto(address('/contracts', '&protocol=kafka'));
      await drawnBy(page, id);
      await expect(page.getByText(`Filtered: 1 of ${DOCUMENTS.length} documents`)).toBeVisible();
      await expect
        .poll(async () => [
          ...new Set(
            (await drawn(page))?.items
              .filter((item) => item.type === 'document')
              .map((item) => item.id),
          ),
        ])
        .toEqual(['ledger-postings-asyncapi']);
    });

    if (renderer.operations) {
      test('opens an operation when it is clicked', async ({ page }) => {
        await page.goto(address('/contract/provider-api'));
        await drawnBy(page, id);
        await clickItem(page, 'operation:provider-api/createCharge');
        await expect(page).toHaveURL(/op=createCharge/);
        await expect(page.getByRole('heading', { level: 1 })).toContainText('createCharge');
        await drawnBy(page, id);
      });
    }

    if (renderer.panel) {
      test('shows what a component offers and uses', async ({ page }) => {
        await page.goto(address('/contracts', '&component=transfer-service'));
        await drawnBy(page, id);
        const panel = page.getByRole('complementary', { name: 'Details' });
        await expect(panel.getByRole('heading', { name: 'Transfer service' })).toBeVisible();
        await expect(panel.getByRole('region', { name: 'Uses' })).toContainText('Charge a card');
      });

      test('says why a call has no contract', async ({ page }) => {
        await page.goto(address('/contracts', '&gap=transfer-asks-risk'));
        await drawnBy(page, id);
        await expect(page.getByRole('complementary', { name: 'Details' })).toContainText(
          'No document in the dataset describes this interaction.',
        );
      });
    }

    test('keeps the document when switching the view and back', async ({ page }) => {
      await page.goto(address('/contract/wallet-funds-grpc'));
      await drawnBy(page, id);
      const other = id === 'raw' ? DEFAULT : 'raw';
      await switchView(page, 'contracts', other === 'raw' ? 'Plain text' : 'Reference');
      await drawnBy(page, other);
      await expect(page).toHaveURL(/\/contract\/wallet-funds-grpc/);
      await page.goBack();
      await drawnBy(page, id);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Wallet funds');
    });

    if (renderer.payloads) {
      test('shows the fields an operation needs and its answer', async ({ page }) => {
        await page.goto(address('/contract/provider-api', '&op=createCharge'));
        await drawnBy(page, id);
        await expect(page.getByRole('heading', { level: 1 })).toContainText('createCharge');
        await expectShown(page, ['cardToken', 'merchantReference', '202']);
      });

      test('shows referenced parameters and error responses', async ({ page }) => {
        await page.goto(address('/contract/public-api-openapi', '&op=startTransfer'));
        await drawnBy(page, id);
        await expectShown(page, ['Idempotency-Key', '422']);
      });

      test('shows the payload of an AsyncAPI message', async ({ page }) => {
        await page.goto(
          address(
            '/contract/ledger-postings-asyncapi',
            '&channel=ledgerPostings&message=postingRequested',
          ),
        );
        await drawnBy(page, id);
        await expectShown(page, ['idempotencyKey', 'postings']);
      });

      test('shows the channel and messages of an AsyncAPI operation', async ({ page }) => {
        await page.goto(address('/contract/transfer-events-asyncapi', '&op=receiveTransferStatus'));
        await drawnBy(page, id);
        await expectShown(page, ['transfer-status-topic', 'occurredAt']);
      });

      test('shows the procedures of a protobuf contract', async ({ page }) => {
        await page.goto(address('/contract/wallet-funds-grpc'));
        await drawnBy(page, id);
        await expectShown(page, ['ReserveFunds', 'idempotency_key']);
      });
    }
  });
}

test.describe('@contract journeys', () => {
  test('falls back to the default contract view for an unknown one', async ({ page }) => {
    await page.goto('/#/contracts?dataset=demo&contracts=nonsense');
    await drawnBy(page, DEFAULT);
  });

  test('shows what a step of a flow sends, beside the route', async ({ page }) => {
    await page.goto('/#/flow/top-up/step/charge-card?dataset=demo&flows=route');
    const card = page.getByRole('group', { name: 'What goes over the wire' });
    await expect(card).toContainText('cardToken');
    await card.getByRole('link', { name: 'Charge a card' }).click();
    await expect(page).toHaveURL(/\/contract\/provider-api\?.*op=createCharge/);
    await drawnBy(page, DEFAULT);
  });

  test('says beside the route when a step has no contract', async ({ page }) => {
    await page.goto('/#/flow/top-up/step/assess-risk?dataset=demo&flows=route');
    await expect(page.getByRole('group', { name: 'What goes over the wire' })).toContainText(
      'No document in the dataset describes this interaction',
    );
  });

  test('says on the lines of the component map what the contracts describe', async ({ page }) => {
    // Beside the inspector the map is narrower; on a desktop screen the labels fit in view.
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/?dataset=demo&graph=map&select=component:transfer-service');
    const toggle = page.getByRole('button', {
      name: /^Expand \d+ interactions? from Transfer service to Risk service$/,
    });
    // The label says what runs on the line; its list says which interaction has no contract.
    await expect(toggle).toContainText(/\d+ calls?/);
    await toggle.click();
    const gap = page.locator('a.map-edge-gap[href*="gap=transfer-asks-risk"]');
    await gap.click();
    await expect(page).toHaveURL(/\/contracts\?.*gap=transfer-asks-risk/);
    await expect(page.getByRole('complementary', { name: 'Details' })).toContainText(
      'No document in the dataset describes this interaction.',
    );
  });

  test('turns the labels of the component map off on every level, and on again', async ({
    page,
  }) => {
    await page.goto('/#/?dataset=demo&graph=map');
    const labels = page.locator('.map-arc-label');
    await expect(labels.first()).toBeVisible();
    const toggle = page.getByRole('checkbox', { name: 'Labels on the lines' });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(page).toHaveURL(/map\.labels=off/);
    await expect(labels).toHaveCount(0);
    for (const level of ['Domains', 'Details']) {
      await page.getByRole('button', { name: level, exact: true }).click();
      await expect(page.getByRole('button', { name: level, exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(labels).toHaveCount(0);
    }
    await toggle.click();
    await expect(page).not.toHaveURL(/map\.labels=off/);
    await expect(labels.first()).toBeVisible();
  });
});
