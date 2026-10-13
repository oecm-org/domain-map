import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';
import { FLOW_RENDERERS_UNDER_TEST, flowRenderersUnderTest } from './renderers.ts';

interface Step {
  key: string;
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FlowTestApi {
  renderer: string;
  steps(): Step[];
  selected(): Step | undefined;
  reveal(key: string): void;
}

function drawn(page: Page): Promise<{ renderer: string; steps: Step[] } | undefined> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapFlowTest?: FlowTestApi }).__domainMapFlowTest;
    return api ? { renderer: api.renderer, steps: api.steps() } : undefined;
  });
}

function selected(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () =>
      (window as unknown as { __domainMapFlowTest?: FlowTestApi }).__domainMapFlowTest?.selected()
        ?.key,
  );
}

async function reveal(page: Page, key: string): Promise<void> {
  await page.evaluate((target) => {
    (window as unknown as { __domainMapFlowTest?: FlowTestApi }).__domainMapFlowTest?.reveal(
      target,
    );
  }, key);
}

/** Waits until the given renderer drew the flow, so that no journey passes on a fallback. */
async function drawnBy(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-flow-renderer="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await drawn(page))?.renderer).toBe(id);
}

for (const id of flowRenderersUnderTest()) {
  const address = (path: string, extra = '') => `/#${path}?dataset=demo&flows=${id}${extra}`;

  test.describe(`@flow journeys [${id}]`, () => {
    test('draws the steps of a flow', async ({ page }) => {
      await page.goto(address('/flow/top-up'));
      await drawnBy(page, id);
      await expect
        .poll(async () => (await drawn(page))?.steps.map((step) => step.key) ?? [])
        .toEqual(expect.arrayContaining(['request-top-up', 'check-token', 'charge-card']));
      for (const step of (await drawn(page))?.steps ?? []) {
        expect(step.label, step.key).not.toBe('');
      }
    });

    test('selects the step named in the address and shows what it does', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, id);
      await expect.poll(() => selected(page)).toBe('charge-card');
      await expect(
        page
          .locator(`[data-flow-renderer="${id}"]`)
          .getByText(/up to 3 attempts/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    });

    test('moves through the steps with the walkthrough', async ({ page }) => {
      await page.goto(address('/flow/top-up'));
      await drawnBy(page, id);
      await page.getByRole('button', { name: 'Start walkthrough' }).click();
      await expect(page).toHaveURL(/\/step\/request-top-up/);
      await expect(page.getByText(/Step 1 of \d+/)).toBeVisible();
      await page.getByRole('button', { name: 'Next step' }).click();
      await expect(page).toHaveURL(/\/step\/check-token/);
      await expect.poll(() => selected(page)).toBe('check-token');
      await expect(page).toHaveURL(new RegExp(`flows=${id}`));
    });

    test('opens a step when it is clicked', async ({ page }) => {
      await page.goto(address('/flow/top-up'));
      await drawnBy(page, id);
      await expect
        .poll(async () => (await drawn(page))?.steps.some((step) => step.key === 'check-token'))
        .toBe(true);
      await reveal(page, 'check-token');
      const step = (await drawn(page))?.steps.find((item) => item.key === 'check-token');
      if (!step) throw new Error('check-token is not drawn');
      await page.mouse.click(step.x + step.width / 2, step.y + step.height / 2);
      await expect(page).toHaveURL(/\/step\/check-token/);
      await expect.poll(() => selected(page)).toBe('check-token');
    });

    test('opens a subflow', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/book-entry'));
      await drawnBy(page, id);
      await page
        .locator(`[data-flow-renderer="${id}"]`)
        .getByRole('link', { name: 'Book a journal entry' })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Book a journal entry' }),
      ).toBeVisible();
      await drawnBy(page, id);
    });

    test('reaches a step inside a subflow', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/book-entry.write-entry'));
      await drawnBy(page, id);
      await expect.poll(() => selected(page)).toMatch(/^book-entry(\.write-entry)?$/);
    });

    test('opens the operation behind a step and comes back', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, id);
      await page
        .locator(`[data-flow-renderer="${id}"]`)
        .getByRole('link', { name: 'createCharge' })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'POST /charges (createCharge)' }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'Back to the flow step' }).click();
      await drawnBy(page, id);
      await expect(page).toHaveURL(/\/step\/charge-card/);
      await expect.poll(() => selected(page)).toBe('charge-card');
    });

    test('keeps the flow style when the filters are cleared and in saved views', async ({
      page,
    }) => {
      await page.goto(address('/flow/top-up', '&protocol=http'));
      await drawnBy(page, id);
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(page).not.toHaveURL(/protocol=/);
      await expect(page).toHaveURL(new RegExp(`flows=${id}`));
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, id);
      await page.getByRole('button', { name: 'Saved views (0)' }).click();
      await page.getByLabel('Name for this view').fill('Charging the card');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.goto('/#/flows?dataset=demo');
      await page.getByRole('link', { name: 'Charging the card' }).click();
      await drawnBy(page, id);
      await expect.poll(() => selected(page)).toBe('charge-card');
    });
  });
}

if (flowRenderersUnderTest().includes('swimlane')) {
  test.describe('@flow journeys [swimlane] extra', () => {
    const address = (path: string, extra = '') => `/#${path}?dataset=demo&flows=swimlane${extra}`;

    test('keeps lanes per domain while stepping and after a reload', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/request-top-up'));
      await drawnBy(page, 'swimlane');
      await page.getByRole('button', { name: 'Lane per domain' }).click();
      await expect(page).toHaveURL(/swimlane\.lanes=domain/);
      await page.getByRole('button', { name: 'Next step' }).click();
      await expect(page).toHaveURL(/\/step\/check-token/);
      await expect(page).toHaveURL(/swimlane\.lanes=domain/);
      await page.reload();
      await drawnBy(page, 'swimlane');
      await expect(page.getByRole('button', { name: 'Lane per domain' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect.poll(() => selected(page)).toBe('check-token');
    });

    test('moves between steps with the arrow keys', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/request-top-up'));
      await drawnBy(page, 'swimlane');
      const first = page.locator(
        '[data-flow-renderer="swimlane"] [data-step-key="request-top-up"]',
      );
      await first.focus();
      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/step\/check-token/);
      await expect(
        page.locator('[data-flow-renderer="swimlane"] [data-step-key="check-token"]'),
      ).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(page).toHaveURL(/\/step\/request-top-up/);
    });

    test('typing in the search box does not move the walkthrough', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/check-token'));
      await drawnBy(page, 'swimlane');
      const search = page.getByRole('combobox', { name: 'Search' });
      await search.fill('wallet');
      await search.press('ArrowRight');
      await search.press('ArrowLeft');
      await expect.poll(() => selected(page)).toBe('check-token');
      await expect(page).toHaveURL(/\/step\/check-token/);
    });
  });
}

test.describe('@flow journeys', () => {
  test('falls back to the default flow style for an unknown one', async ({ page }) => {
    await page.goto('/#/flow/top-up?dataset=demo&flows=no-such-style');
    const fallback = FLOW_RENDERERS_UNDER_TEST[0];
    if (fallback) await drawnBy(page, fallback);
  });
});
