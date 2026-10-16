import { expect, test, type TrafficRecord } from './guard.ts';

// The LikeC4 page of the demo, served under /likec4/ (ADR 0005). npm run likec4:check builds it
// and runs these journeys with DOMAINMAP_LIKEC4 set; the default run checks that the viewer offers
// no link without it.
const PAGE = Boolean(process.env['DOMAINMAP_LIKEC4']);

/**
 * LikeC4's validation library tries once whether eval works and carries on without it. Both the
 * header policy and the page's own policy refuse it, so each load of the page reports it twice.
 * That is the only violation the page may report, and the viewer none.
 */
const EVAL_PROBE = 'script-src blocked eval in /likec4/';

function allowEvalProbe(traffic: TrafficRecord, loads: number) {
  let allowed = loads * 2;
  const others = traffic.violations.filter((text) => !(text === EVAL_PROBE && allowed-- > 0));
  traffic.violations.splice(0, traffic.violations.length, ...others);
}

/** How many times the current test loaded the LikeC4 page, in any tab. */
let pageLoads = 0;

test.describe('without a LikeC4 page', () => {
  test.skip(PAGE, 'the LikeC4 page is served');

  test('offers no LikeC4 link', async ({ page }) => {
    const index = page.waitForResponse((response) => response.url().endsWith('/likec4/views.json'));
    await page.goto('/#/component/wallet-service?dataset=demo');
    await expect(page.getByRole('heading', { level: 1, name: 'Wallet service' })).toBeVisible();
    expect((await index).status()).toBe(204);
    await expect(page.getByRole('link', { name: 'Open in LikeC4' })).toHaveCount(0);
  });
});

test.describe('with the LikeC4 page', () => {
  test.skip(!PAGE, 'needs the LikeC4 page: npm run likec4:check');
  test.beforeEach(({ context }) => {
    pageLoads = 0;
    context.on('request', (request) => {
      if (request.isNavigationRequest() && new URL(request.url()).pathname === '/likec4/')
        pageLoads += 1;
    });
  });
  test.afterEach(({ traffic }) => allowEvalProbe(traffic, pageLoads));

  test('opens offline under its own policy', async ({ page }) => {
    const response = await page.goto('/likec4/');
    const policy = response?.headers()['content-security-policy'] ?? '';
    expect(policy).toContain("connect-src 'none'");
    expect(policy).not.toContain('unsafe-eval');
    await expect(page.locator('.react-flow__node').first()).toBeVisible();
    // The page's own policy narrows the header: its scripts run only by hash.
    const meta = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    const scripts = (meta ?? '')
      .split('; ')
      .find((directive) => directive.startsWith('script-src'));
    expect(scripts).toMatch(/^script-src( 'sha256-[A-Za-z0-9+/]+=*')+$/);
  });

  test('links a component in LikeC4 to its page in the viewer', async ({ page }) => {
    await page.goto('/likec4/#/view/component_wallet_service/');
    const node = page.locator('.react-flow__node[data-id="payments.wallet_service"]');
    // LikeC4 makes the details button inert until the pointer is over the box.
    const details = node.getByRole('button', { name: 'Open details' });
    await node.hover();
    await expect(details).not.toHaveAttribute('inert');
    await details.click();
    const link = page.getByRole('link', { name: 'Open in DomainMap' });
    await expect(link).toHaveAttribute('href', /#\/component\/wallet-service\?dataset=demo$/);
    const [viewer] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await expect(viewer.getByRole('heading', { level: 1, name: 'Wallet service' })).toBeVisible();
  });

  test('opens the LikeC4 view of a component from the viewer', async ({ page }) => {
    await page.goto('/#/component/wallet-service?dataset=demo');
    const link = page.getByRole('link', { name: 'Open in LikeC4' });
    await expect(link).toHaveAttribute('href', './likec4/#/view/component_wallet_service/');
    const [likec4] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await expect(
      likec4.locator('.react-flow__node[data-id="payments.wallet_service"]'),
    ).toBeVisible();
  });

  test('opens the dynamic view of a flow from the viewer', async ({ page }) => {
    await page.goto('/#/flow/top-up?dataset=demo');
    const link = page.getByRole('link', { name: 'Open in LikeC4' });
    await expect(link).toHaveAttribute('href', './likec4/#/view/flow_top_up/');
    const [likec4] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await expect(
      likec4.locator('.react-flow__node[data-id="payments.transfer_service"]'),
    ).toBeVisible();
  });

  test('links every way through a flow to the flow in the viewer', async ({ page }) => {
    await page.goto('/likec4/#/view/flow_2_top_up/');
    await expect(page.locator('.react-flow__node').first()).toBeVisible();
    // The view's details open from the button that shows an ID card and the view's one link.
    await page.getByRole('button', { name: '1', exact: true }).click();
    const link = page.getByRole('link', { name: 'Open in DomainMap' });
    await expect(link).toHaveAttribute('href', /#\/flow\/top-up\?dataset=demo$/);
    const [viewer] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await expect(
      viewer.getByRole('heading', { level: 1, name: 'Add money from a card' }),
    ).toBeVisible();
  });

  test('links the overview to the landscape, a domain and an environment', async ({ page }) => {
    const link = page.getByRole('link', { name: 'Open in LikeC4' });
    await page.goto('/#/?dataset=demo');
    await expect(link).toHaveAttribute('href', './likec4/#/view/index/');
    await page.goto('/#/?dataset=demo&domain=payments');
    await expect(link).toHaveAttribute('href', './likec4/#/view/domain_payments/');
    await page.goto('/#/?dataset=demo&view=deployment&env=production');
    await expect(link).toHaveAttribute('href', './likec4/#/view/deployment_production/');
  });
});
