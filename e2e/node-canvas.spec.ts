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

test('node canvas renders placeholder nodes and connects them', async ({ page }) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(2);
  const source = nodes.filter({ hasText: 'Source' });
  const sink = nodes.filter({ hasText: 'Sink' });
  await expect(source).toBeVisible();
  await expect(sink).toBeVisible();

  // Both ports are named "value"; the input row renders first, the output row second.
  const sourceOutput = source.locator("[data-snapline-name='value']").nth(1);
  const sinkInput = sink.locator("[data-snapline-name='value']").nth(0);
  await dragFromTo(page, await centerOf(sourceOutput), await centerOf(sinkInput));
  const line = page.locator("[data-snapline-type='connector-line']");
  await expect(line).toHaveCount(1);
  await expect(line.locator('path')).toHaveAttribute('d', /C/);

  const workspace = page.locator('.workspace');
  await expect(workspace).toHaveAttribute('data-split', 'vertical');
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'horizontal');
  await expect(page.locator('.viewport canvas')).toBeVisible();
  await expect(nodes).toHaveCount(2);
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'vertical');

  expect(consoleErrors).toEqual([]);
});
