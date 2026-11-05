import { readFile } from 'node:fs/promises';
import { expect, test } from './guard.ts';

// The glossary filters its terms by topic, by who uses them, by level and by what they concern,
// keeps the filter in the address, downloads the terms shown as flashcards or a quiz, and hands
// them to the learning apps listed next to the viewer.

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
  // The next filter starts from the address the page has drawn, so wait until it shows all.
  await expect(count).toHaveText(/^14 terms/);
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
  expect(questions).toContain('<small>Which term means this?</small><br>A card payment');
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

// A learning app's page as the export protocol wants it: it says it is ready to its opener,
// takes one export and answers. It shows what it got, or refuses when told to.
const learningApp = (answer: 'received' | 'failed') => `<!doctype html>
<title>Learning app</title>
<pre id="received"></pre>
<script>
  window.addEventListener('message', (event) => {
    if (event.source !== window.opener || event.data?.type !== 'domain-map:export') return;
    const { csv, ...rest } = event.data;
    document.getElementById('received').textContent =
      JSON.stringify({ ...rest, rows: csv.trim().split('\\r\\n').length });
    window.opener.postMessage(
      ${answer === 'received' ? "{ type: 'domain-map:received', version: 1 }" : "{ type: 'domain-map:failed', version: 1, reason: 'It is full.' }"},
      event.origin,
    );
  });
  window.opener.postMessage({ type: 'domain-map:ready', version: 1 }, '*');
</script>`;

const LEARNING_APP = 'https://learn.example.com';

test('hands the terms shown to a learning app listed next to the viewer', async ({
  page,
  context,
}) => {
  await page.route('**/integrations.json', (route) =>
    route.fulfill({
      json: {
        integrations: [{ title: 'Example Quiz', url: `${LEARNING_APP}/receive`, format: 'quiz' }],
      },
    }),
  );
  await context.route(`${LEARNING_APP}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: learningApp('received') }),
  );
  await page.goto('/#/glossary?dataset=demo&topic=Risk&level=advanced');
  const count = page.getByRole('status').filter({ hasText: 'terms' });

  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Open in Example Quiz' }).click();
  const app = await opened;
  await expect(app.locator('#received')).not.toBeEmpty();
  expect(JSON.parse((await app.locator('#received').textContent()) ?? '')).toEqual({
    type: 'domain-map:export',
    version: 1,
    format: 'quiz',
    dataset: { id: 'wallet-demo', name: 'Multi-currency wallet (demo)' },
    title: 'Risk · Advanced',
    rows: 1,
  });
  await expect(count).toContainText('Example Quiz has the terms.');
});

test('says why a learning app did not take the terms', async ({ page, context }) => {
  await page.route('**/integrations.json', (route) =>
    route.fulfill({
      json: {
        integrations: [
          { title: 'Example Cards', url: `${LEARNING_APP}/?receive`, format: 'flashcards' },
        ],
      },
    }),
  );
  await context.route(`${LEARNING_APP}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: learningApp('failed') }),
  );
  await page.goto('/#/glossary?dataset=demo');
  await page.getByRole('button', { name: 'Open in Example Cards' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'terms' })).toContainText(
    'Example Cards could not take the terms: It is full.',
  );
});

test('offers no learning app when the list is empty', async ({ page }) => {
  await page.route('**/integrations.json', (route) =>
    route.fulfill({ json: { integrations: [] } }),
  );
  await page.goto('/#/glossary?dataset=demo');
  await expect(page.getByRole('button', { name: 'Download as a quiz' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open in / })).toHaveCount(0);
});
