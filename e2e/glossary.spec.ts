import { readFile } from 'node:fs/promises';
import { expect, test } from './guard.ts';

// The glossary filters its terms by topic, by who uses them, by level and by what they concern,
// keeps the filter in the address, and downloads the terms shown as flashcards or a quiz.

test('filters the terms and keeps the filter in the address', async ({ page }) => {
  await page.goto('/#/glossary?dataset=demo');
  const count = page.getByRole('status').filter({ hasText: 'terms' });
  await expect(count).toHaveText(/^14 terms/);

  await page
    .getByRole('group', { name: 'Topics' })
    .getByRole('button', { name: /Accounting/ })
    .click();
  await expect(page).toHaveURL(/topic=Accounting/);
  await expect(count).toContainText('5 of 14 terms');

  await page
    .getByRole('group', { name: 'Who uses it' })
    .getByRole('button', { name: 'Company' })
    .click();
  await expect(page).toHaveURL(/scope=company/);
  await expect(count).toContainText('1 of 14 terms');
  const terms = page.locator('dl.glossary dt');
  await expect(terms).toHaveCount(1);
  await expect(terms.first()).toContainText('Night run');
  await expect(terms.first()).toContainText('Company');

  await count.getByRole('button', { name: 'Show all' }).click();
  await page.getByRole('combobox', { name: 'Concerns' }).selectOption({ label: 'Ledger' });
  await expect(page).toHaveURL(/of=ledger/);
  await expect(page.locator('dl.glossary dt')).toHaveText([
    /Journal entry/,
    /Night run/,
    /Posting/,
    /Reconciliation/,
    /Settlement file/,
  ]);
});

test('downloads the terms shown as flashcards and as a quiz', async ({ page }) => {
  await page.goto('/#/glossary?dataset=demo&topic=Risk');
  const flashcards = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download as flashcards' }).click();
  const cards = await readFile((await (await flashcards).path()) ?? '', 'utf8');
  const lines = cards.trim().split('\r\n');
  expect(lines[0]).toBe('Term,,Definition,,');
  expect(lines).toHaveLength(3);
  expect(cards).toContain('Risk hold,,');

  const quiz = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download as a quiz' }).click();
  const download = await quiz;
  expect(download.suggestedFilename()).toBe('wallet-demo.quiz.csv');
  const questions = await readFile((await download.path()) ?? '', 'utf8');
  expect(questions).toContain('Which term means this? A card payment');
  expect(questions.trim().split('\r\n')).toHaveLength(2);
});

test('a component page leads to its terms in the glossary', async ({ page }) => {
  await page.goto('/#/component/reconciliation-job?dataset=demo');
  await page.getByRole('link', { name: 'Its terms in the glossary →' }).click();
  await expect(page).toHaveURL(/#\/glossary\?.*of=reconciliation-job/);
  await expect(page.locator('dl.glossary dt')).toHaveText([
    /Night run/,
    /Reconciliation/,
    /Settlement file/,
  ]);
});
