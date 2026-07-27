import { expect, test, type Locator } from '@playwright/test';

type ScreenPoint = { x: number; y: number };

async function screenEndpoints(svg: Locator): Promise<{ start: ScreenPoint; end: ScreenPoint }> {
  return svg.evaluate((element) => {
    const line = element.querySelector<SVGLineElement>('.chart-line');
    if (!line) throw new Error('Rendered diagram line is missing its visible SVG line');
    const matrix = line.getScreenCTM();
    if (!matrix) throw new Error('Rendered diagram line has no screen transform');
    const start = new DOMPoint(
      Number(line.getAttribute('x1') ?? 0),
      Number(line.getAttribute('y1') ?? 0)
    ).matrixTransform(matrix);
    const end = new DOMPoint(
      Number(line.getAttribute('x2') ?? 0),
      Number(line.getAttribute('y2') ?? 0)
    ).matrixTransform(matrix);
    return {
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y }
    };
  });
}

function rectangleBoundaryDistance(
  point: ScreenPoint,
  box: { x: number; y: number; width: number; height: number }
): number {
  const x = Math.max(box.x, Math.min(box.x + box.width, point.x));
  const y = Math.max(box.y, Math.min(box.y + box.height, point.y));
  if (point.x < box.x || point.x > box.x + box.width || point.y < box.y || point.y > box.y + box.height) {
    return Math.hypot(point.x - x, point.y - y);
  }
  return Math.min(
    Math.abs(point.x - box.x),
    Math.abs(point.x - (box.x + box.width)),
    Math.abs(point.y - box.y),
    Math.abs(point.y - (box.y + box.height))
  );
}

test('SnapLine border connectors create, anchor, move, select, and flip Interview edges', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  await page.goto('./chart-test');

  const api = page.locator('[data-diagram-node-id="clear-bridge-signal"]').locator('..');
  const cache = page.locator('[data-diagram-node-id="quiet-river-lantern"]').locator('..');
  const database = page.locator('[data-diagram-node-id="steady-garden-table"]').locator('..');
  await expect(page.locator('[data-diagram-node-id]')).toHaveCount(3);

  const initialLine = page.locator(
    '.interview-diagram-line[data-edge-id="fresh-market-path"]'
  );
  await expect(initialLine).toHaveCount(1);

  const apiBox = await api.boundingBox();
  const cacheBox = await cache.boundingBox();
  const databaseBox = await database.boundingBox();
  if (!apiBox || !cacheBox || !databaseBox) throw new Error('Diagram nodes were not laid out');

  const initialEndpoints = await screenEndpoints(initialLine);
  expect(rectangleBoundaryDistance(initialEndpoints.start, apiBox)).toBeLessThan(2);
  expect(rectangleBoundaryDistance(initialEndpoints.end, cacheBox)).toBeLessThan(2);

  const insideSource = {
    x: cacheBox.x + cacheBox.width - 3,
    y: cacheBox.y + cacheBox.height / 2
  };
  const source = {
    x: cacheBox.x + cacheBox.width + 10,
    y: cacheBox.y + cacheBox.height / 2
  };
  const target = {
    x: databaseBox.x - 10,
    y: databaseBox.y + databaseBox.height / 2
  };

  await page.mouse.move(insideSource.x, insideSource.y);
  await expect(cache).toHaveClass(/border-hover/);
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(source.x + 30, source.y, { steps: 4 });
  const previewLine = page.locator('.interview-diagram-line .chart-line.preview');
  await expect(previewLine).toHaveCount(1);
  await expect(page.getByRole('toolbar', { name: 'Selected diagram item' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Flip', exact: true })).toHaveCount(0);
  await page.mouse.move(target.x, target.y, { steps: 8 });
  await expect(database).toHaveClass(/border-hover/);
  await page.mouse.up();

  await expect(page.locator('.interview-diagram-line[data-edge-id]')).toHaveCount(2);
  const createdLine = page.locator(
    '.interview-diagram-line[data-edge-id]:not([data-edge-id="fresh-market-path"])'
  );
  await expect(createdLine).toHaveCount(1);
  const createdEdgeId = await createdLine.getAttribute('data-edge-id');
  expect(createdEdgeId).toBeTruthy();

  const createdEndpoints = await screenEndpoints(createdLine);
  expect(rectangleBoundaryDistance(createdEndpoints.start, cacheBox)).toBeLessThan(2);
  expect(rectangleBoundaryDistance(createdEndpoints.end, databaseBox)).toBeLessThan(2);

  const apiCenter = {
    x: apiBox.x + apiBox.width / 2,
    y: apiBox.y + apiBox.height / 2
  };
  await page.mouse.move(apiCenter.x, apiCenter.y);
  await page.mouse.down();
  await page.mouse.move(apiCenter.x + 54, apiCenter.y + 36, { steps: 8 });
  await page.mouse.up();

  const movedApiBox = await api.boundingBox();
  if (!movedApiBox) throw new Error('Moved API node was not laid out');
  expect(movedApiBox.x - apiBox.x).toBeGreaterThan(45);
  expect(movedApiBox.y - apiBox.y).toBeGreaterThan(28);
  await expect(page.locator('.interview-diagram-line[data-edge-id]')).toHaveCount(2);
  const movedInitialEndpoints = await screenEndpoints(initialLine);
  expect(rectangleBoundaryDistance(movedInitialEndpoints.start, movedApiBox)).toBeLessThan(2);

  const midpoint = {
    x: (createdEndpoints.start.x + createdEndpoints.end.x) / 2,
    y: (createdEndpoints.start.y + createdEndpoints.end.y) / 2
  };
  await page.mouse.click(midpoint.x, midpoint.y);
  await expect(page.getByRole('toolbar', { name: 'Selected diagram item' })).toBeVisible();

  const beforeFlip = await screenEndpoints(createdLine);
  await page.getByRole('button', { name: 'Flip', exact: true }).click();
  const afterFlip = await screenEndpoints(createdLine);
  expect(Math.hypot(afterFlip.start.x - beforeFlip.end.x, afterFlip.start.y - beforeFlip.end.y)).toBeLessThan(2);
  expect(Math.hypot(afterFlip.end.x - beforeFlip.start.x, afterFlip.end.y - beforeFlip.start.y)).toBeLessThan(2);

  await page.mouse.click(cacheBox.x + cacheBox.width - 1, cacheBox.y + cacheBox.height / 2, {
    button: 'right'
  });
  await expect(page.locator('.chart-context-menu')).toBeVisible();
  await expect(page.locator('.chart-context-menu').getByRole('button', { name: 'Edit label' })).toBeVisible();

  const reverseSource = {
    x: databaseBox.x - 10,
    y: databaseBox.y + databaseBox.height / 2
  };
  const reverseTarget = {
    x: cacheBox.x + cacheBox.width + 10,
    y: cacheBox.y + cacheBox.height / 2
  };
  await page.mouse.move(reverseSource.x, reverseSource.y);
  await page.mouse.down();
  await page.mouse.move(reverseSource.x - 30, reverseSource.y, { steps: 4 });
  await expect(previewLine).toHaveCount(1);
  await page.mouse.move(reverseTarget.x, reverseTarget.y, { steps: 8 });
  await page.mouse.up();

  await expect(page.locator('.interview-diagram-line[data-edge-id]')).toHaveCount(3);
  expect(pageErrors).toEqual([]);
});
