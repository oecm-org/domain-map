import type { Locator, Page } from '@playwright/test';

/** The drawing that a view menu belongs to; the parameter names the kind of view. */
export function drawing(page: Page, param: string): Locator {
  return page.locator(`[data-view-menu="${param}"] > div`).first();
}

/**
 * Opens the menu that draws the page with another view: a right click on the drawing, at a
 * point that is not on a link or a field, where the browser keeps its own menu.
 */
export async function openViewMenu(page: Page, param: string): Promise<Locator> {
  const area = drawing(page, param);
  await area.waitFor();
  const point = await area.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const height = Math.min(box.height, window.innerHeight - box.top);
    for (let y = box.top + 4; y < box.top + height - 4; y += 12)
      for (let x = box.left + 4; x < box.right - 4; x += 24) {
        const hit = document.elementFromPoint(x, y);
        if (hit && element.contains(hit) && !hit.closest('a[href], input, textarea, select'))
          return { x, y };
      }
    return undefined;
  });
  if (!point) throw new Error(`no place to right-click in the ${param} drawing`);
  await page.mouse.click(point.x, point.y, { button: 'right' });
  return page.getByRole('menu');
}

/** A view in the menu, by its label; the default view's entry also says "(default)". */
export function viewEntry(menu: Locator, label: string): Locator {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return menu.getByRole('menuitemradio', { name: new RegExp(`^${escaped}( \\(default\\))?$`) });
}

/** Draws the page with another view through the right-click menu. */
export async function switchView(page: Page, param: string, label: string): Promise<void> {
  const menu = await openViewMenu(page, param);
  await viewEntry(menu, label).click();
}
