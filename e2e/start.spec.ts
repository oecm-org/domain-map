import { expect, test } from './guard.ts';

// The home page offers three ways in for someone who does not know the system yet.
test('the home page leads into a process, a domain or the whole map', async ({ page }) => {
  await page.goto('/#/home?dataset=demo');
  const start = page.getByRole('region', { name: 'Where to start' });
  await expect(start.getByRole('heading', { level: 3 })).toHaveText([
    'Follow a business process',
    'Understand one part of the system',
    'Explore the architecture',
  ]);

  const flows = start.getByRole('article', { name: 'Follow a business process' });
  // Flows that only run inside others come last.
  await expect(flows.getByRole('listitem').first()).toContainText('Add money from a card');
  await expect(flows.getByRole('listitem').first()).toContainText('6 phases');
  await flows.getByRole('link', { name: 'Add money from a card' }).click();
  await expect(page).toHaveURL(/#\/flow\/top-up\?/);
  await page.goBack();

  const domains = start.getByRole('article', { name: 'Understand one part of the system' });
  await expect(domains.getByRole('listitem')).toHaveCount(3);
  await domains.getByRole('link', { name: 'Payments' }).click();
  await expect(page).toHaveURL(/domain=payments/);
  await page.goBack();

  await start.getByRole('link', { name: 'Open the map →' }).click();
  await expect(page).toHaveURL(/#\/\?dataset=demo/);
});

test('the flows page outlines the phases and counts the ways', async ({ page }) => {
  await page.goto('/#/flows?dataset=demo');
  const topUp = page.getByRole('listitem').filter({ hasText: 'Add money from a card' });
  await expect(topUp).toContainText(
    'Phases: Customer request › Risk check › Payment initiation › Provider callback › Apply the result › Completion',
  );
  await expect(topUp).toContainText('6 ways through it');
});
