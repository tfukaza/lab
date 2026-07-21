import { expect, test, type Locator, type Page } from '@playwright/test';

async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function dragFromTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

test('meadow graph edits foliage layers and persists across reloads', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  // The default graph: ground + grass + leaf + three flower layers + output,
  // fully wired (13 edges) with the meadow's default 280 flowers.
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(7);
  for (const title of ['Ground texture', 'Grass', 'Leaf', 'Flower White', 'Flower Yellow', 'Flower Blue', 'Output']) {
    await expect(nodes.filter({ hasText: title }).first()).toBeVisible();
  }
  const lines = page.locator("[data-snapline-type='connector-line']");
  await expect(lines).toHaveCount(13);
  await expect(lab).toHaveAttribute('data-flower-instances', '280');

  // Disabling one flower layer removes exactly its share of instances.
  await page.getByRole('checkbox', { name: 'Flower Blue enabled' }).uncheck();
  await expect(lab).toHaveAttribute('data-flower-instances', '266', { timeout: 10_000 });

  // The graph document persists (localStorage) across reloads.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(lab).toHaveAttribute('data-flower-instances', '266', { timeout: 10_000 });
  await expect(page.getByRole('checkbox', { name: 'Flower Blue enabled' })).not.toBeChecked();

  // Reset restores the default graph.
  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await expect(lab).toHaveAttribute('data-flower-instances', '280', { timeout: 10_000 });
  await expect(page.getByRole('checkbox', { name: 'Flower Blue enabled' })).toBeChecked();

  // A new typed connection: ground patches (field) into the grass tint field.
  const groundNode = nodes.filter({ hasText: 'Ground texture' }).first();
  const grassNode = nodes.filter({ hasText: 'Grass' }).first();
  const patchesOut = groundNode.locator("[data-snapline-name='patches-out']");
  const tintIn = grassNode.locator("[data-snapline-name='tint']");
  await dragFromTo(page, await centerOf(patchesOut), await centerOf(tintIn));
  await expect(lines).toHaveCount(14);

  // Split orientation still toggles with the graph live.
  const workspace = page.locator('.workspace');
  await expect(workspace).toHaveAttribute('data-split', 'vertical');
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'horizontal');
  await expect(page.locator('.viewport canvas')).toBeVisible();
  await expect(nodes).toHaveCount(7);
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'vertical');

  // Leave a clean slate for other tests before checking console health.
  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await expect(lab).toHaveAttribute('data-flower-instances', '280', { timeout: 10_000 });
  await page.waitForTimeout(600);
  expect(consoleErrors).toEqual([]);
});
