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
      // In production, where the card is charged and the sandbox is not.
      await page.goto(address('/flow/top-up/step/charge-card', '&env=production'));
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
      await expect(page).toHaveURL(/\/step\/charge-card\?.*env=production/);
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
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Charging the card');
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
      await page.getByRole('button', { name: /Search or jump to/ }).click();
      const search = page.getByRole('dialog', { name: 'Search or jump to' }).getByRole('combobox');
      await search.fill('wallet');
      await search.press('ArrowRight');
      await search.press('ArrowLeft');
      await expect.poll(() => selected(page)).toBe('check-token');
      await expect(page).toHaveURL(/\/step\/check-token/);
    });
  });
}

if (flowRenderersUnderTest().includes('route')) {
  test.describe('@flow journeys [route] extra', () => {
    const address = (path: string, extra = '') => `/#${path}?dataset=demo&flows=route${extra}`;
    const way = (page: Page, name: string | RegExp) =>
      page.getByRole('region', { name: 'Ways', exact: true }).getByRole('radio', { name });

    test('keeps the chosen way while stepping and after a reload', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, 'route');
      await way(page, /Payment declined/).click();
      await expect(way(page, /Payment declined/)).toBeChecked();
      await expect(page).toHaveURL(/route\.way=duplicate-check\.1/);
      await expect(page).toHaveURL(/\/step\/charge-card/);
      await page.getByRole('button', { name: 'Next step' }).click();
      await expect(page).toHaveURL(/\/step\/confirm-pending/);
      await expect(page).toHaveURL(/route\.way=duplicate-check\.1/);
      await page.reload();
      await drawnBy(page, 'route');
      await expect(way(page, /Payment declined/)).toBeChecked();
      await expect.poll(() => selected(page)).toBe('confirm-pending');
    });

    test('goes the way to a step that an old link names', async ({ page }) => {
      await page.goto(address('/flow/top-up'));
      await drawnBy(page, 'route');
      const before = await page.evaluate(() => history.length);
      await page.goto(address('/flow/top-up/step/top-up-declined'));
      await expect(page).toHaveURL(/route\.way=duplicate-check\.1/);
      await expect.poll(() => selected(page)).toBe('top-up-declined');
      await expect(way(page, /Payment declined/)).toBeChecked();
      // The way is written in place of the old address, not as another history entry.
      expect(await page.evaluate(() => history.length)).toBe(before + 1);
    });

    test('takes another way at a decision and plays the route', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, 'route');
      await page
        .getByRole('group', { name: 'Which way' })
        .getByRole('button', { name: 'The provider stays unreachable' })
        .click();
      await expect(page).toHaveURL(/route\.way=charge-card\.1/);
      await expect(page.getByText('Step 8 of 10')).toBeVisible();
      const length = await page.evaluate(() => history.length);
      await page.getByRole('button', { name: 'Play' }).click();
      await expect(page).toHaveURL(/\/step\/(?!charge-card)/, { timeout: 10_000 });
      await page.getByRole('button', { name: 'Pause' }).click();
      // The map marks the step that playing moved to.
      const shown = /\/step\/([^?]+)/.exec(page.url())?.[1];
      expect(shown).toBeDefined();
      await expect.poll(() => selected(page)).toBe(shown);
      // Playing moves within one history entry.
      expect(await page.evaluate(() => history.length)).toBe(length);
      await expect(page).toHaveURL(/route\.way=charge-card\.1/);
    });

    test('leaves the view where it is when it does not follow the steps', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/request-top-up'));
      await drawnBy(page, 'route');
      const viewport = page.locator('[data-flow-renderer="route"] .react-flow__viewport');
      await page.getByRole('checkbox', { name: 'Follow the steps' }).uncheck();
      // The map may still be moving to the first step; the view counts once it stands still.
      let before = await viewport.getAttribute('style');
      await expect
        .poll(
          async () => {
            const now = await viewport.getAttribute('style');
            const still = now === before;
            before = now;
            return still;
          },
          { intervals: [250] },
        )
        .toBe(true);
      await page.getByRole('button', { name: 'Next step' }).click();
      await page.getByRole('button', { name: 'Next step' }).click();
      await expect.poll(() => selected(page)).toBe('route-top-up');
      expect(await viewport.getAttribute('style')).toBe(before);
      await page.getByRole('checkbox', { name: 'Follow the steps' }).check();
      await expect.poll(() => viewport.getAttribute('style')).not.toBe(before);
    });

    test('moves between steps with the arrow keys', async ({ page }) => {
      await page.goto(address('/flow/top-up/step/request-top-up'));
      await drawnBy(page, 'route');
      const mark = (key: string) =>
        page.locator(`[data-flow-renderer="route"] [data-step-key="${key}"]`);
      await mark('request-top-up').focus();
      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/step\/check-token/);
      await expect(mark('check-token')).toBeFocused();
      await page.keyboard.press('End');
      await expect(page).toHaveURL(/\/step\/top-up-completed/);
      await page.keyboard.press('Home');
      await expect(page).toHaveURL(/\/step\/request-top-up/);
    });

    test('shows the current step without motion when motion is reduced', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(address('/flow/top-up/step/charge-card'));
      await drawnBy(page, 'route');
      const route = page.locator('[data-flow-renderer="route"]');
      await expect(route.locator('.route-traveller')).toHaveCount(1);
      await expect(route.locator('animateMotion')).toHaveCount(0);
      await page.getByRole('button', { name: 'Next step' }).click();
      await expect.poll(() => selected(page)).toBe('confirm-pending');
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
