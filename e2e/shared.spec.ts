import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';

const examples = join(import.meta.dirname, '..', 'examples');

/**
 * Opens a viewer address with the list and plain-text renderers, which every build contains,
 * so that the shared journeys behave the same on main and on candidate branches.
 */
function open(page: Page, address: string) {
  const separator = address.includes('?') ? '&' : '?';
  return page.goto(`${address}${separator}graph=list&contracts=raw&flows=list`);
}

test.describe('@shared journeys', () => {
  test('opens the demo from the start screen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Multi-currency wallet' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Multi-currency wallet (demo)' }),
    ).toBeVisible();
    await expect(page.getByText(/^18 components · 33 interactions/)).toBeVisible();
  });

  test('finds a component by codename and shows what it does', async ({ page }) => {
    await open(page, '/#/?dataset=demo');
    await page.getByRole('button', { name: /Search or jump to/ }).click();
    await page
      .getByRole('dialog', { name: 'Search or jump to' })
      .getByRole('combobox')
      .fill('purse');
    await page.getByRole('option', { name: /Wallet service/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Wallet service' })).toBeVisible();
    await expect(
      page.getByText("Keeps each customer's wallets and balances per currency.").first(),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Names' })).toContainText('purse');
  });

  test('collapses and expands the interactions between two components', async ({ page }) => {
    await open(page, '/#/component/web-wallet?dataset=demo');
    const sends = page.getByRole('region', { name: 'Sends to', exact: true });
    await expect(sends).toContainText('http ×5');
    await sends.getByRole('button', { name: 'Expand interactions' }).click();
    await expect(sends.getByText('Request exchange quote')).toBeVisible();
    await sends.getByRole('button', { name: 'Collapse interactions' }).click();
    await expect(sends.getByText('Request exchange quote')).toBeHidden();
  });

  test('lists everything between two components and goes back', async ({ page }) => {
    await open(page, '/#/component/web-wallet?dataset=demo');
    await page
      .getByRole('region', { name: 'Sends to' })
      .getByRole('link', { name: 'details' })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Web wallet and API gateway' }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: /Web wallet → API gateway/ }).locator('tbody tr'),
    ).toHaveCount(5);
    await expect(page.getByRole('region', { name: /API gateway → Web wallet/ })).toContainText(
      'None',
    );
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Web wallet' })).toBeVisible();
  });

  test('keeps environments apart', async ({ page }) => {
    await open(page, '/#/component/transfer-service?dataset=demo');
    await page.getByRole('banner').getByLabel('Environment').selectOption('staging');
    const sends = page.getByRole('region', { name: 'Sends to', exact: true });
    await expect(sends.getByRole('link', { name: 'Payment sandbox' })).toBeVisible();
    await expect(sends.getByRole('link', { name: 'Payment provider' })).toHaveCount(0);
    await expect(page).toHaveURL(/env=staging/);
  });

  test('shows where things run across the cloud and the data center', async ({ page }) => {
    await open(page, '/#/?dataset=demo&view=deployment');
    const datacenter = page.getByRole('region', { name: 'Main data center' });
    await expect(datacenter.locator('[data-component-id="ledger-service"]')).toBeVisible();
    const cloud = page.getByRole('region', { name: 'Wallet cloud account' });
    await expect(cloud.locator('[data-component-id="transfer-service"]')).toBeVisible();
  });

  test('shows how well a component is known, as text', async ({ page }) => {
    await open(page, '/#/component/onprem-broker?dataset=demo');
    await expect(page.locator('.view-header .badge', { hasText: 'covered' })).toBeVisible();
    const coverage = page.getByRole('region', { name: 'Coverage' });
    await expect(coverage).toContainText('RabbitMQ');
    await expect(coverage).toContainText('e03b9f2');
    await open(page, '/#/component/tax-reporting?dataset=demo');
    await expect(page.getByText(/Uncovered:/)).toBeVisible();
  });

  test('opens a dataset file', async ({ page }) => {
    await page.goto('/');
    await page
      .locator('input[type=file]')
      .setInputFiles(join(examples, 'minimal', 'minimal.oecm.yaml'));
    await expect(page.getByRole('heading', { level: 1, name: 'Minimal example' })).toBeVisible();
  });

  test('opens a model of OECM 1.1 that uses what the version adds', async ({ page }) => {
    const model = {
      oecm: '1.1',
      name: 'Tools',
      components: { agent: { name: 'Agent' }, server: { name: 'Tool server' } },
      interfaces: { tools: { provider: 'server', protocol: 'mcp' } },
      interactions: { asks: { source: 'agent', target: 'tools', protocol: 'mcp' } },
      aiResources: { review: { name: 'Code review', kind: 'skill' } },
    };
    const openModel = (oecm: string) =>
      page.locator('input[type=file]').setInputFiles({
        name: 'tools.oecm.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ ...model, oecm })),
      });
    await page.goto('/');
    await openModel('1.1');
    await expect(page.getByRole('heading', { level: 1, name: 'Tools' })).toBeVisible();
    await page.goto('/');
    await openModel('1.0');
    await expect(page.getByRole('table')).toContainText("'aiResources' came with OECM 1.1");
  });

  test('reports validation errors and can open the dataset anyway', async ({ page }) => {
    await page.goto('/');
    await page
      .locator('input[type=file]')
      .setInputFiles(join(examples, 'diagnostics', 'unknown-reference.yaml'));
    await expect(page.getByRole('heading', { name: 'Validation report' })).toBeVisible();
    await expect(page.getByRole('table')).toContainText('unknown-reference');
    await page.getByRole('button', { name: /Open anyway/ }).click();
    await expect(page.getByRole('status')).toContainText('Validation errors');
  });
  test('walks through a flow and opens the operation behind a step', async ({ page }) => {
    await open(page, '/#/flows?dataset=demo');
    await page.getByRole('link', { name: 'Add money from a card' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Add money from a card' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Start walkthrough' }).click();
    await expect(page.getByText(/Step 1 of \d+/)).toBeVisible();
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('#step-check-token')).toHaveClass(/selected/);

    await open(page, '/#/flow/top-up/step/charge-card?dataset=demo');
    const step = page.locator('#step-charge-card');
    await expect(step).toHaveClass(/selected/);
    await expect(step).toContainText('retried: up to 3 attempts');
    await step.getByRole('link', { name: 'createCharge' }).first().click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'POST /charges (createCharge)' }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: /Referenced definitions/ })).toContainText(
      '/components/schemas/ChargeRequest',
    );
    await page.getByRole('link', { name: 'Back to the flow step' }).click();
    await expect(page.locator('#step-charge-card')).toHaveClass(/selected/);
  });

  test('opens an AsyncAPI message from an interaction', async ({ page }) => {
    await open(page, '/#/pair/transfer-service/ledger-postings?dataset=demo');
    await page.getByRole('link', { name: 'ledgerPostings / postingRequested' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: /Message postingRequested/ }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: /Referenced definitions/ })).toContainText(
      'Posting',
    );
    await expect(page.getByRole('region', { name: 'Used by' })).toContainText('Posting request');
  });

  test('opens a gRPC method that only has a name', async ({ page }) => {
    await open(page, '/#/pair/transfer-service/wallet-service?dataset=demo');
    await page.getByRole('link', { name: 'ReserveFunds' }).click();
    await expect(page).toHaveURL(/label=ReserveFunds/);
    const usedBy = page.getByRole('region', { name: 'Used by' });
    await expect(usedBy).toContainText('Reserve funds');
    await expect(usedBy).not.toContainText('Release funds');
  });

  test('browses database structures and shows where sources differ', async ({ page }) => {
    await open(page, '/#/data?dataset=demo&data=list');
    await page.getByRole('link', { name: 'Wallet database' }).click();
    await page.getByRole('link', { name: 'payments.transfers' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'payments.transfers' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Used by' })).toContainText(
      'Store transfer records',
    );
    const indexes = page.getByRole('table', { name: 'Indexes' });
    await expect(indexes).toContainText('transfers_by_provider_event');
    await expect(indexes).toContainText('Makes duplicate provider callbacks harmless.');
    await page.getByRole('link', { name: 'Captured (production)' }).click();
    await expect(page.getByRole('table', { name: 'Indexes' })).toContainText('transfers_recent');
    await expect(page.getByRole('region', { name: 'Differences' })).toContainText(
      'Indexes only in Captured (production): transfers_recent',
    );
  });

  test('summarizes the coverage and the sources in the inventory', async ({ page }) => {
    // The coverage page's old address leads to the inventory, sorted by coverage.
    await open(page, '/#/coverage?dataset=demo');
    await expect(page).toHaveURL(/#\/inventory\?.*sort=coverage/);
    await page.getByRole('button', { name: 'About this page' }).hover();
    await expect(page.getByRole('tooltip', { name: 'About this page' })).toContainText(
      'not a guaranteed complete inventory',
    );
    const rows = page.locator('.inventory-table tbody tr');
    await expect(rows.first()).toHaveAttribute('data-component-id', 'tax-reporting');
    await expect(rows.first()).toContainText('uncovered');
    await expect(page.locator('tr[data-component-id="ledger-db"]')).toContainText(
      'partially covered',
    );
    await expect(page.getByRole('region', { name: 'Sources' })).toContainText('7c1e5aa');
    await page.getByRole('link', { name: '1 uncovered' }).click();
    await expect(page).toHaveURL(/coverage=uncovered/);
    await expect(rows).toHaveCount(1);
  });

  test('explains business terms and links to what they relate to', async ({ page }) => {
    await open(page, '/#/glossary?dataset=demo');
    const posting = page.locator('#term-term-posting');
    await expect(posting).toContainText('add up to zero');
    await posting.getByRole('link', { name: 'Ledger service' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ledger service' })).toBeVisible();
  });
  test('saves a view, exports it and imports it again', async ({ page }) => {
    await open(page, '/#/component/ledger-service?dataset=demo&env=production');
    await page.getByRole('button', { name: 'Saved views (0)' }).click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ledger in production');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await open(page, '/#/flows?dataset=demo');
    await page.getByRole('link', { name: 'Ledger in production' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ledger service' })).toBeVisible();
    await expect(page).toHaveURL(/env=production/);

    await page.getByRole('button', { name: 'Saved views (1)' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export' }).click(),
    ]);
    const file = await download.path();
    expect(JSON.parse(readFileSync(file, 'utf8')).views[0].name).toBe('Ledger in production');

    await page.getByRole('button', { name: 'Delete Ledger in production' }).click();
    await expect(page.getByText('None yet')).toBeVisible();
    await page.getByLabel('Saved views file').setInputFiles(file);
    await expect(page.getByRole('link', { name: 'Ledger in production' })).toBeVisible();
  });
});
