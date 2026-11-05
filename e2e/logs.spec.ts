import { expect, test } from './guard.ts';

// A component page says where its logs can be read: the log sources it writes to, their names in
// the environments, the filter for its own lines and who else writes there (ADR 0021).

test('a component page says where its logs are and who else writes there', async ({ page }) => {
  await page.goto('/#/component/wallet-service?dataset=demo');
  const logs = page.getByRole('region', { name: 'Logs' });
  await expect(logs).toContainText('elasticsearch data-stream');
  await expect(logs).toContainText('logs-wallet-platform-production in Production');
  await expect(logs).toContainText('logs-wallet-platform-staging in Staging');
  await expect(logs).toContainText('Its lines: service.name: wallet-service');
  await expect(logs.getByRole('link', { name: 'Transfer service' })).toBeVisible();
  // The log tool opens only when clicked; the page only links to it.
  await expect(logs.getByRole('link', { name: 'open' }).first()).toHaveAttribute(
    'href',
    /^https:\/\/kibana\.example\.com\//,
  );
});

test('the logs follow the environment chosen', async ({ page }) => {
  await page.goto('/#/component/wallet-service?dataset=demo&env=staging');
  const logs = page.getByRole('region', { name: 'Logs' });
  await expect(logs).toContainText('logs-wallet-platform-staging');
  await expect(logs).not.toContainText('logs-wallet-platform-production');
});

test('a log source with one name serves every environment', async ({ page }) => {
  await page.goto('/#/component/reconciliation-job?dataset=demo&env=staging');
  const logs = page.getByRole('region', { name: 'Logs' });
  await expect(logs).toContainText('filebeat-ledger-* in every environment');
  await expect(logs).toContainText('service.name: ledger-reconciliation');
  await expect(logs.getByRole('link', { name: 'Ledger service' })).toBeVisible();
});

test('a component that writes no logs says so', async ({ page }) => {
  await page.goto('/#/component/web-wallet?dataset=demo');
  await expect(page.getByRole('region', { name: 'Logs' })).toContainText('No log source recorded.');
});
