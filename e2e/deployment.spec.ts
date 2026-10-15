import type { Page } from '@playwright/test';
import { expect, test } from './guard.ts';
import { DEPLOYMENT_RENDERERS_UNDER_TEST, deploymentRenderersUnderTest } from './renderers.ts';

interface Item {
  type: 'component' | 'resource' | 'call';
  id: string;
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DeploymentTestApi {
  renderer: string;
  items(): Item[];
  reveal(item: string): void;
}

const DEFAULT = DEPLOYMENT_RENDERERS_UNDER_TEST[0]?.id ?? 'matrix';

function drawn(page: Page): Promise<{ renderer: string; items: Item[] } | undefined> {
  return page.evaluate(() => {
    const api = (window as unknown as { __domainMapDeploymentTest?: DeploymentTestApi })
      .__domainMapDeploymentTest;
    return api ? { renderer: api.renderer, items: api.items() } : undefined;
  });
}

/** Waits until the given renderer drew the page, so that no journey passes on a fallback. */
async function drawnBy(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-deployment-renderer="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await drawn(page))?.renderer).toBe(id);
  await expect.poll(async () => (await drawn(page))?.items.length ?? 0).toBeGreaterThan(0);
}

/** Clicks the middle of a drawn item, after bringing it into view. */
async function clickItem(page: Page, item: string): Promise<void> {
  const split = item.indexOf(':');
  const type = item.slice(0, split);
  const id = item.slice(split + 1);
  const find = async () =>
    (await drawn(page))?.items.find((entry) => entry.type === type && entry.id === id);
  await page.evaluate((target) => {
    (
      window as unknown as { __domainMapDeploymentTest?: DeploymentTestApi }
    ).__domainMapDeploymentTest?.reveal(target);
  }, item);
  await expect.poll(async () => (await find()) !== undefined).toBe(true);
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

function details(page: Page) {
  return page.getByRole('complementary', { name: 'Details' });
}

for (const renderer of deploymentRenderersUnderTest()) {
  const { id } = renderer;
  const address = (extra = '') => `/#/deployment?dataset=demo&deployment=${id}${extra}`;

  test.describe(`@deployment journeys [${id}]`, () => {
    test('shows where a component runs when it is clicked', async ({ page }) => {
      await page.goto(address());
      await drawnBy(page, id);
      await clickItem(page, 'component:transfer-service');
      await expect(page).toHaveURL(/component=transfer-service/);
      await expect(details(page).getByRole('heading', { name: 'Transfer service' })).toBeVisible();
      await expect(details(page)).toContainText('payments · Wallet cluster');
      await expect(details(page)).toContainText('wallet-staging · Staging cluster');
    });

    test('switches the environment', async ({ page }) => {
      await page.goto(address());
      await drawnBy(page, id);
      const environments = page.getByRole('navigation', { name: 'Environment' });
      await environments.getByRole('link', { name: 'Staging' }).click();
      await expect(page).toHaveURL(/env=staging/);
      await expect(environments.getByRole('link', { name: 'Staging' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await drawnBy(page, id);
    });

    test('keeps the selection and the environment when switching the view', async ({ page }) => {
      await page.goto(address('&env=staging&component=transfer-service'));
      await drawnBy(page, id);
      const other = id === DEFAULT ? 'Matrix' : 'Infrastructure';
      await page
        .getByRole('navigation', { name: 'Show as' })
        .getByRole('link', { name: other, exact: true })
        .click();
      await expect(page).toHaveURL(/env=staging/);
      await expect(page).toHaveURL(/component=transfer-service/);
      await expect(details(page).getByRole('heading', { name: 'Transfer service' })).toBeVisible();
      await page.goBack();
      await drawnBy(page, id);
    });

    if (renderer.resources) {
      test('shows what a resource holds when it is clicked', async ({ page }) => {
        await page.goto(address());
        await drawnBy(page, id);
        const resource = id === 'topology' ? 'vpn-to-datacenter' : 'wallet-cluster';
        await clickItem(page, `resource:${resource}`);
        await expect(page).toHaveURL(new RegExp(`resource=${resource}`));
        await expect(details(page)).toContainText(
          id === 'topology' ? 'Encrypted link' : 'payments',
        );
      });
    }

    if (renderer.calls) {
      test('shows a call that crosses from one place to another', async ({ page }) => {
        await page.goto(address());
        await drawnBy(page, id);
        await clickItem(page, 'call:transfer-charges-card');
        await expect(page).toHaveURL(/call=transfer-charges-card/);
        await expect(details(page)).toContainText('Call across a boundary');
        await expect(details(page)).toContainText('Cloud ↔ Outside systems');
      });
    }
  });
}

test.describe('@deployment journeys', () => {
  test('falls back to the default deployment view for an unknown one', async ({ page }) => {
    await page.goto('/#/deployment?dataset=demo&deployment=nonsense');
    await drawnBy(page, DEFAULT);
  });

  test('is linked from the deployment perspective of the overview', async ({ page }) => {
    await page.goto('/#/?dataset=demo&view=deployment');
    await page.getByRole('link', { name: 'Environments, places and hosting' }).click();
    await expect(page).toHaveURL(/#\/deployment/);
    await drawnBy(page, DEFAULT);
  });

  test('says where nothing is recorded instead of guessing', async ({ page }) => {
    await page.goto('/#/deployment?dataset=demo&deployment=matrix&component=ledger-postings');
    await expect(details(page)).toContainText('No recorded place');
  });
});
