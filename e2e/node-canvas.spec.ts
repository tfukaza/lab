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

  // The default graph: ground + decomposed grass (model + material + clump +
  // tint noise + root/tip gradients) + leaf + three flower layers + output,
  // fully wired (20 edges), 280 flowers. Every texture and gradient is a
  // visible node — nothing hidden.
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(13);
  for (const title of [
    'Ground texture',
    'Blade model',
    'Blade material',
    'Clump',
    'Tint noise',
    'Root gradient',
    'Tip gradient',
    'Grass',
    'Leaf',
    'Flower White',
    'Flower Yellow',
    'Flower Blue',
    'Output',
  ]) {
    await expect(nodes.filter({ hasText: title }).first()).toBeVisible();
  }
  const lines = page.locator("[data-snapline-type='connector-line']");
  await expect(lines).toHaveCount(20);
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

  // A new typed connection: ground patches (field) into the grass scale port
  // (the material's color ports are already fed by the gradient nodes).
  const groundNode = nodes.filter({ has: page.getByRole('heading', { name: 'Ground texture' }) }).first();
  const grassScaleNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const patchesOut = groundNode.locator("[data-snapline-name='patches-out']");
  const scaleIn = grassScaleNode.locator("[data-snapline-name='scale']");
  await dragFromTo(page, await centerOf(patchesOut), await centerOf(scaleIn));
  await expect(lines).toHaveCount(21);

  // Split orientation still toggles with the graph live.
  const workspace = page.locator('.workspace');
  await expect(workspace).toHaveAttribute('data-split', 'vertical');
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'horizontal');
  await expect(page.locator('.viewport canvas')).toBeVisible();
  await expect(nodes).toHaveCount(13);
  await page.getByRole('button', { name: 'Toggle split orientation' }).click();
  await expect(workspace).toHaveAttribute('data-split', 'vertical');

  // Output inputs are managed explicitly: + appends a row, ✕ removes one.
  // Removing a connected row unplugs that layer from the meadow. This block
  // runs last on purpose: the + button sits below the fold, so clicking it
  // makes Playwright scroll the canvas container, which shifts every node's
  // screen position and would break coordinate-based drags after it.
  const outputNode = nodes.filter({ has: page.getByRole('heading', { name: 'Output' }) }).first();
  const layerRows = outputNode.locator("[data-snapline-name^='in-']");
  await expect(layerRows).toHaveCount(6);
  await outputNode.getByRole('button', { name: '+ layer' }).click();
  await expect(layerRows).toHaveCount(7);
  await outputNode.getByRole('button', { name: 'Remove layer input 7' }).click();
  await expect(layerRows).toHaveCount(6);
  await outputNode.getByRole('button', { name: 'Remove layer input 1' }).click();
  await expect(layerRows).toHaveCount(5);
  await expect(lines).toHaveCount(20);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBe(0);

  // Leave a clean slate for other tests before checking console health.
  // Reset drops the extra scale edge (its stale line is swept) and re-adds
  // the grass layer edge removed above: back to the default 20.
  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await expect(lines).toHaveCount(20);
  await expect(lab).toHaveAttribute('data-flower-instances', '280', { timeout: 10_000 });
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeGreaterThan(1000);
  await page.waitForTimeout(600);
  expect(consoleErrors).toEqual([]);
});

test('node widgets edit parameters without fighting node drag or port types', async ({ context, page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const nodes = page.locator("[data-snapline-type='node']");
  const grassNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const lines = page.locator("[data-snapline-type='connector-line']");

  // Editing blade density through the grass node reshapes the meadow: the
  // instance count lands in the sparse range the old sidebar test asserted.
  // Params render inline beneath their port — density sits under the Density
  // port, no section to expand.
  const density = grassNode.getByRole('spinbutton', { name: 'Blade density' });
  await density.fill('0.09');
  await density.dispatchEvent('change');
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeLessThan(1000);
  expect(Number(await lab.getAttribute('data-blade-instances'))).toBeGreaterThan(50);

  // Dragging a slider must scrub the value, not drag the node.
  const nodeBoxBefore = await grassNode.boundingBox();
  const slider = grassNode.getByRole('slider', { name: 'Blade density slider' });
  const sliderBox = await slider.boundingBox();
  expect(sliderBox).not.toBeNull();
  await page.mouse.move(sliderBox!.x + 4, sliderBox!.y + sliderBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(sliderBox!.x + sliderBox!.width / 2, sliderBox!.y + sliderBox!.height / 2, { steps: 8 });
  await page.mouse.up();
  const nodeBoxAfter = await grassNode.boundingBox();
  expect(nodeBoxAfter!.x).toBeCloseTo(nodeBoxBefore!.x, 0);
  expect(nodeBoxAfter!.y).toBeCloseTo(nodeBoxBefore!.y, 0);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeGreaterThan(1000);

  // Port types are enforced: a color output cannot land on a field input.
  // (Target the grass height port — its neighbors are model/material/density
  // ports, so the 30px drop radius cannot snap onto a compatible color port.)
  const groundNode = nodes.filter({ has: page.getByRole('heading', { name: 'Ground texture' }) }).first();
  const colorOut = groundNode.locator("[data-snapline-name='color-out']");
  const heightIn = grassNode.locator("[data-snapline-name='height']");
  const lineCount = await lines.count();
  const from = await colorOut.boundingBox();
  const to = await heightIn.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(lines).toHaveCount(lineCount);

  // Swap the grass density source: unplug the ground patches (pick up the
  // line at the input, drop it on empty canvas), then wire in a noise node
  // THROUGH a math node — density becomes a composed expression tree.
  const densityIn = grassNode.locator("[data-snapline-name='density']");
  const densityBox = await densityIn.boundingBox();
  await dragFromTo(
    page,
    { x: densityBox!.x + densityBox!.width / 2, y: densityBox!.y + densityBox!.height / 2 },
    { x: densityBox!.x - 120, y: densityBox!.y + 160 },
  );
  await expect(lines).toHaveCount(lineCount - 1);
  const bladesBefore = Number(await lab.getAttribute('data-blade-instances'));

  // Palette nodes cascade onto the same crowded spot, so park each one on
  // deterministic free canvas IMMEDIATELY after adding it — a just-added
  // node is topmost, which is what makes its header reliably grabbable. Park
  // both over the short Ground-texture column (its ports are already done
  // with) so they stay on-screen regardless of how tall the layer nodes are.
  const groundBox = await groundNode.boundingBox();
  await page.getByRole('button', { name: '+ Noise', exact: true }).click();
  const noiseNode = nodes.filter({ has: page.getByRole('heading', { name: /^Noise \d/ }) }).first();
  await expect(noiseNode).toBeVisible();
  await dragFromTo(page, await centerOf(noiseNode.locator('header')), {
    x: groundBox!.x + 105,
    y: groundBox!.y + 15,
  });
  await page.getByRole('button', { name: '+ Math', exact: true }).click();
  const mathNode = nodes.filter({ has: page.getByRole('heading', { name: /^Math \d/ }) }).first();
  await expect(mathNode).toBeVisible();
  await dragFromTo(page, await centerOf(mathNode.locator('header')), {
    x: groundBox!.x + 105,
    y: groundBox!.y + 235,
  });

  const fieldOut = noiseNode.locator("[data-snapline-name='field-out']");
  const mathA = mathNode.locator("[data-snapline-name='a']");
  await dragFromTo(page, await centerOf(fieldOut), await centerOf(mathA));
  const mathOut = mathNode.locator("[data-snapline-name='field-out']");
  await dragFromTo(page, await centerOf(mathOut), await centerOf(grassNode.locator("[data-snapline-name='density']")));
  await expect(lines).toHaveCount(lineCount + 1);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .not.toBe(bladesBefore);
  // The connected math operand reads as driven.
  await expect(mathNode.getByRole('spinbutton', { name: 'A', exact: true })).toBeDisabled();

  // The export carries the composed expression trees: the noise→math→density
  // chain just wired, and the default Root gradient ramp on the material's
  // root color (its factor is the default Tint noise). The gradient nodes sit
  // far below the fold, so we verify the compiled shape rather than re-drag
  // them here.
  await page.getByRole('button', { name: 'Copy JSON', exact: true }).click();
  const payload = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    formatVersion: number;
    compiled: {
      layers: {
        id: string;
        fields: Record<string, { kind: string; a?: { kind: string }; b?: { kind: string } }>;
        material?: { rootColorExpr: { kind: string; factor?: { kind: string } } };
      }[];
    };
  };
  expect(payload.formatVersion).toBe(2);
  const grassLayer = payload.compiled.layers.find((layer) => layer.id === 'grass');
  expect(grassLayer!.fields.density!.kind).toBe('math');
  expect(grassLayer!.fields.density!.a!.kind).toBe('noise');
  expect(grassLayer!.fields.density!.b!.kind).toBe('constant');
  expect(grassLayer!.fields.height!.kind).toBe('ground');
  expect(grassLayer!.material!.rootColorExpr.kind).toBe('ramp');
  expect(grassLayer!.material!.rootColorExpr.factor!.kind).toBe('noise');
  // The one-fill regression guard: flower and leaf counts survive the new
  // multiplicative color attributes.
  await expect(lab).toHaveAttribute('data-flower-instances', '280');
  expect(Number(await lab.getAttribute('data-leaf-instances'))).toBeGreaterThanOrEqual(144);

  expect(consoleErrors).toEqual([]);
});

test('canvas pans and zooms while nodes stay deletable and connectable', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(13);

  // Palette add + header ✕ delete round-trips the node count.
  await page.getByRole('button', { name: '+ Noise', exact: true }).click();
  await expect(nodes).toHaveCount(14);
  await page.getByRole('button', { name: /^Delete Noise/ }).click();
  await expect(nodes).toHaveCount(13);

  // Background drag pans the canvas: nodes shift on screen.
  const grassNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const before = await grassNode.boundingBox();
  await dragFromTo(page, { x: 655, y: 290 }, { x: 760, y: 410 });
  const after = await grassNode.boundingBox();
  expect(after!.x - before!.x).toBeGreaterThan(60);
  expect(after!.y - before!.y).toBeGreaterThan(60);

  // Ctrl+wheel zooms: the node's on-screen size changes.
  await page.mouse.move(960, 450);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 240);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await grassNode.boundingBox())!.width)
    .not.toBeCloseTo(after!.width, 0);

  // Connections still land while panned and zoomed. (The grass scale port is
  // free by default; tint is occupied by the visible Tint noise node.)
  const lines = page.locator("[data-snapline-type='connector-line']");
  const lineCount = await lines.count();
  const groundNode = nodes.filter({ has: page.getByRole('heading', { name: 'Ground texture' }) }).first();
  const patchesOut = groundNode.locator("[data-snapline-name='patches-out']");
  const scaleIn = grassNode.locator("[data-snapline-name='scale']");
  await dragFromTo(page, await centerOf(patchesOut), await centerOf(scaleIn));
  await expect(lines).toHaveCount(lineCount + 1);

  expect(consoleErrors).toEqual([]);
});
