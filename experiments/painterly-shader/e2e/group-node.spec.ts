import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const meadowPreset = JSON.parse(
  readFileSync(new URL('../src/ui/graph/presets/meadow.json', import.meta.url), 'utf8'),
) as { nodeConfig: { nodes: Array<{ kind: string }>; edges: unknown[] } };
const meadowWithoutGroups = structuredClone(meadowPreset.nodeConfig);
meadowWithoutGroups.nodes = meadowWithoutGroups.nodes.filter((node) => node.kind !== 'group');
const groupRenameGraph = structuredClone(meadowPreset.nodeConfig);
groupRenameGraph.nodes = groupRenameGraph.nodes.filter((node) => node.kind === 'output');
groupRenameGraph.edges = [];
const nestedGroupGraph = structuredClone(groupRenameGraph) as typeof groupRenameGraph & {
  nextId: number;
  nodes: Array<Record<string, unknown> & { kind: string }>;
};
const mathTemplate = structuredClone(
  meadowPreset.nodeConfig.nodes.find((node) => node.kind === 'math'),
) as Record<string, unknown>;
nestedGroupGraph.nextId = 200;
nestedGroupGraph.nodes.push(
  {
    id: 'outer-group',
    kind: 'group',
    x: 100,
    y: 100,
    label: 'Outer Group',
    params: { width: 700, height: 450 },
  },
  {
    id: 'inner-group',
    kind: 'group',
    x: 250,
    y: 220,
    label: 'Inner Group',
    params: { width: 400, height: 300 },
  },
  {
    ...mathTemplate,
    id: 'nested-math',
    kind: 'math',
    x: 400,
    y: 300,
    label: 'Nested Math',
  },
);

// The group node (SnapLine feature wired into Painterly Shader): a resizable box that
// carries any node whose center is inside it. Membership is live geometric
// containment refreshed on settle (move/resize); the BR resize handle is a
// virtual collision hitbox with precedence over DOM routing, so it works even
// where other nodes visually overlap the corner.

async function dragFromTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 14 });
  await page.mouse.up();
}

async function openWithCleanGraph(
  page: Page,
  graph: typeof meadowWithoutGroups = meadowWithoutGroups,
): Promise<void> {
  await page.goto('/?dev=true');
  await page.evaluate((document) => {
    localStorage.setItem('painterly-shader:nodes:v2', JSON.stringify(document));
  }, graph);
  await page.reload();
}

// The group paints below nodes, so parts of its header can be covered; find a
// header x that actually receives the pointer.
async function exposedHeaderPoint(page: Page, group = page.locator("[data-snapline-type='group']").first()): Promise<{ x: number; y: number }> {
  const header = group.locator("[data-snapline-part='group-header']");
  const hb = await header.boundingBox();
  expect(hb).not.toBeNull();
  const y = hb!.y + hb!.height / 2;
  for (const dx of [10, 40, 80, 150, 220, 300, 360, 390]) {
    const x = hb!.x + dx;
    const hits = await page.evaluate(
      ([px, py]) => !!document.elementFromPoint(px!, py!)?.closest("[data-snapline-part='group-header']"),
      [x, y],
    );
    if (hits) return { x, y };
  }
  const blockers = await page.evaluate(
    ([left, py]) => [10, 40, 80, 150, 220, 300, 360, 390].map((dx) => {
      const element = document.elementFromPoint(left! + dx, py!);
      return {
        tag: element?.tagName,
        className: element?.getAttribute('class'),
        parentClassName: element?.parentElement?.getAttribute('class'),
        grandparentClassName: element?.parentElement?.parentElement?.getAttribute('class'),
        snaplineType: element?.closest('[data-snapline-type]')?.getAttribute('data-snapline-type'),
        text: element?.textContent?.trim().slice(0, 40),
      };
    }),
    [hb!.x, y],
  );
  throw new Error(`group header fully covered at ${JSON.stringify(hb)} in ${JSON.stringify(await page.viewportSize())}: ${JSON.stringify(blockers)}`);
}

async function groupByLabel(page: Page, label: string): Promise<Locator> {
  const group = page.locator("[data-snapline-type='group']").filter({ hasText: label });
  await expect(group).toHaveCount(1);
  return group;
}

async function inlineTranslation(locator: Locator): Promise<{ x: number; y: number }> {
  return locator.evaluate((element) => {
    const matrix = new DOMMatrixReadOnly((element as HTMLElement).style.transform);
    return { x: matrix.m41, y: matrix.m42 };
  });
}

test('group resizes over a node, carries it, and persists across reload', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await openWithCleanGraph(page);
  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  const groups = page.locator("[data-snapline-type='group']");
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(groups).toHaveCount(0);
  const nodeCount = await nodes.count();
  expect(nodeCount).toBeGreaterThan(5);

  // A group is not a data-snapline-type=node, so the node count is unaffected.
  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add Group node', exact: true }).click();
  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  await page.mouse.click(canvas!.x + Math.min(260, canvas!.width * 0.32), canvas!.y + 330);
  await expect(groups).toHaveCount(1);
  await expect(nodes).toHaveCount(nodeCount);
  await expect(groups.locator("[data-snapline-part='group-resize']")).toHaveCount(8);

  // The settings sidebar overlays the right edge of the canvas; shift the group
  // left so its BR resize corner is not swallowed by the sidebar's buttons.
  const spawn = (await groups.boundingBox())!;
  const sidebar = await page.locator('.global-sidebar').boundingBox();
  const clearRight = (sidebar?.x ?? 1280) - 30;
  if (spawn.x + spawn.width > clearRight) {
    const grab0 = await exposedHeaderPoint(page);
    await dragFromTo(page, grab0, { x: grab0.x - (spawn.x + spawn.width - clearRight), y: grab0.y });
    await page.waitForTimeout(300);
  }

  // Pick a node whose center a modest corner-grow can reach within the viewport.
  const box = (await groups.boundingBox())!;
  const target = await page.evaluate(
    ([left, top, right, bottom, maxX]) => {
      let best: { nodeId: string; cx: number; cy: number; cost: number } | null = null;
      for (const el of document.querySelectorAll("[data-snapline-type='node']")) {
        const r = el.getBoundingClientRect();
        const cx = r.x + r.width / 2;
        const cy = r.y + r.height / 2;
        if (cx < left! + 30 || cy < top! + 50) continue; // must sit right/below the box origin
        if (cx <= right! + 10 && cy <= bottom! + 10) continue; // already inside the box (a member)
        if (cx > maxX! - 15 || cy > 760) continue; // reachable with the clamped corner drag
        const cost = cx + cy;
        if (!best || cost < best.cost) {
          best = {
            nodeId: el.querySelector('[data-node-id]')?.getAttribute('data-node-id') ?? '',
            cx,
            cy,
            cost,
          };
        }
      }
      return best;
    },
    [box.x, box.y, box.x + box.width, box.y + box.height, clearRight],
  );
  expect(target).not.toBeNull();
  const memberNode = nodes.filter({ has: page.locator(`[data-node-id="${target!.nodeId}"]`) });
  await expect(memberNode).not.toHaveAttribute('data-group-member', 'true');

  // RESIZE: drag the BR corner (virtual hitbox — works even if a node overlaps
  // the corner visually) until the box covers the target node's center. The drag
  // end is clamped clear of the sidebar; covering needs only right >= center.
  const corner = { x: box.x + box.width - 3, y: box.y + box.height - 3 };
  await dragFromTo(page, corner, {
    x: Math.min(Math.max(corner.x, target!.cx + 40), clearRight - 5),
    y: Math.min(Math.max(corner.y, target!.cy + 40), 790),
  });
  const grown = (await groups.boundingBox())!;
  expect(grown.width * grown.height).toBeGreaterThan(box.width * box.height);
  await expect(memberNode).toHaveAttribute('data-group-member', 'true');
  await expect(memberNode).not.toHaveAttribute('data-selected', 'true');

  // MOVE: drag the group from an exposed header point; the member rides along.
  const before = (await memberNode.boundingBox())!;
  const beforeWorld = await inlineTranslation(memberNode);
  const beforeGroupWorld = await inlineTranslation(groups);
  const grab = await exposedHeaderPoint(page);
  await dragFromTo(page, grab, { x: grab.x - 70, y: grab.y - 50 });
  const after = (await memberNode.boundingBox())!;
  const afterWorld = await inlineTranslation(memberNode);
  const afterGroupWorld = await inlineTranslation(groups);
  // Edge-pan may move the camera during this gesture, so screen-space boxes
  // and requested pointer delta are not stable measures. The member must carry
  // by exactly the group's committed graph-space delta.
  expect(afterWorld.x - beforeWorld.x).toBeCloseTo(
    afterGroupWorld.x - beforeGroupWorld.x,
    1,
  );
  expect(afterWorld.y - beforeWorld.y).toBeCloseTo(
    afterGroupWorld.y - beforeGroupWorld.y,
    1,
  );
  expect(Math.hypot(
    afterGroupWorld.x - beforeGroupWorld.x,
    afterGroupWorld.y - beforeGroupWorld.y,
  )).toBeGreaterThan(5);
  expect(before).not.toEqual(after);

  // Persist: group position/size and the carried member survive a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(groups).toHaveCount(1);
  const reloadedMember = nodes.filter({ has: page.locator(`[data-node-id="${target!.nodeId}"]`) });
  const reloadedWorld = await inlineTranslation(reloadedMember);
  expect(Math.abs(reloadedWorld.x - afterWorld.x)).toBeLessThan(1);
  expect(Math.abs(reloadedWorld.y - afterWorld.y)).toBeLessThan(1);
  const reloadedGroup = (await groups.boundingBox())!;
  expect(Math.abs(reloadedGroup.width - grown.width)).toBeLessThan(6);
  expect(Math.abs(reloadedGroup.height - grown.height)).toBeLessThan(6);

  expect(consoleErrors).toEqual([]);
});

test('group title editing commits, cancels, rejects blanks, and persists', async ({ page }) => {
  await openWithCleanGraph(page, groupRenameGraph);
  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add Group node', exact: true }).click();
  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  await page.mouse.click(canvas!.x + 260, canvas!.y + 330);

  const group = page.locator("[data-snapline-type='group']").first();
  const title = group.locator('.group-title');
  await expect(title).toHaveText(/^Group \d+$/);

  await title.dblclick();
  let input = group.getByRole('textbox', { name: /^Rename Group \d+$/ });
  await expect(input).toBeFocused();
  const beforeInputDrag = await inlineTranslation(group);
  const inputBox = await input.boundingBox();
  expect(inputBox).not.toBeNull();
  await dragFromTo(
    page,
    { x: inputBox!.x + 8, y: inputBox!.y + inputBox!.height / 2 },
    { x: inputBox!.x + 70, y: inputBox!.y + inputBox!.height / 2 },
  );
  expect(await inlineTranslation(group)).toEqual(beforeInputDrag);

  await input.fill('  Meadow cluster  ');
  await input.press('Enter');
  await expect(title).toHaveText('Meadow cluster');

  await title.dblclick();
  input = group.getByRole('textbox', { name: 'Rename Meadow cluster' });
  await input.fill('Discarded title');
  await input.press('Escape');
  await expect(title).toHaveText('Meadow cluster');

  await title.dblclick();
  input = group.getByRole('textbox', { name: 'Rename Meadow cluster' });
  await input.fill('   ');
  await input.press('Tab');
  await expect(title).toHaveText('Meadow cluster');

  await title.dblclick();
  input = group.getByRole('textbox', { name: 'Rename Meadow cluster' });
  await input.fill('Soft flowers');
  await input.press('Tab');
  await expect(title).toHaveText('Soft flowers');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem('painterly-shader:nodes:v2');
        if (!raw) return null;
        const doc = JSON.parse(raw) as { nodes: Array<{ kind: string; label: string }> };
        return doc.nodes.find((node) => node.kind === 'group')?.label ?? null;
      }),
    )
    .toBe('Soft flowers');

  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(await groupByLabel(page, 'Soft flowers')).toBeVisible();
});

test('an outer group carries and persists a nested group subtree', async ({ page }) => {
  await openWithCleanGraph(page, nestedGroupGraph);
  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Collapse configuration' }).click();

  const outer = await groupByLabel(page, 'Outer Group');
  const inner = await groupByLabel(page, 'Inner Group');
  const nested = page.locator("[data-snapline-type='node']").filter({
    has: page.locator("[data-node-id='nested-math']"),
  });
  await expect(inner).toHaveAttribute('data-group-member', 'true');

  const beforeOuter = await inlineTranslation(outer);
  const beforeInner = await inlineTranslation(inner);
  const beforeNested = await inlineTranslation(nested);
  const header = await exposedHeaderPoint(page, outer);
  await page.mouse.move(header.x, header.y);
  await page.mouse.down();
  await page.mouse.move(header.x + 75, header.y + 55, { steps: 14 });
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );

  const afterOuter = await inlineTranslation(outer);
  const afterInner = await inlineTranslation(inner);
  const afterNested = await inlineTranslation(nested);
  for (const [before, after] of [
    [beforeOuter, afterOuter],
    [beforeInner, afterInner],
    [beforeNested, afterNested],
  ] as const) {
    expect(after.x - before.x).toBeGreaterThan(60);
    expect(after.y - before.y).toBeGreaterThan(40);
  }
  await page.mouse.up();

  await page.waitForTimeout(600);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  expect(await inlineTranslation(await groupByLabel(page, 'Outer Group'))).toEqual(afterOuter);
  expect(await inlineTranslation(await groupByLabel(page, 'Inner Group'))).toEqual(afterInner);
  expect(
    await inlineTranslation(
      page.locator("[data-snapline-type='node']").filter({
        has: page.locator("[data-node-id='nested-math']"),
      }),
    ),
  ).toEqual(afterNested);
});

test('the restored Meadow Group 79 can be moved and resized', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithCleanGraph(page);
  await expect(page.locator('.painterly-shader')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Meadow', exact: true }).click();

  const group = await groupByLabel(page, 'Group 79');
  await page.getByRole('button', { name: 'Collapse configuration' }).click();
  const initial = (await group.boundingBox())!;
  const canvas = (await page.getByRole('region', { name: 'Node graph' }).boundingBox())!;
  const target = { x: canvas.x + 25, y: canvas.y + 80 };
  await page.mouse.move(canvas.x + 30, canvas.y + canvas.height / 2);
  await page.mouse.wheel((initial.x - target.x) / 0.75, (initial.y - target.y) / 0.75);
  await page.waitForTimeout(300);
  const beforeMove = (await group.boundingBox())!;
  const grab = await exposedHeaderPoint(page, group);
  await dragFromTo(page, grab, { x: grab.x + 50, y: grab.y + 50 });
  const afterMove = (await group.boundingBox())!;
  expect(afterMove.x - beforeMove.x).toBeGreaterThan(35);
  expect(afterMove.y - beforeMove.y).toBeGreaterThan(35);

  const corner = { x: afterMove.x + 3, y: afterMove.y + 3 };
  await dragFromTo(page, corner, { x: corner.x - 55, y: corner.y - 45 });
  const afterResize = (await group.boundingBox())!;
  expect(afterResize.width - afterMove.width).toBeGreaterThan(35);
  expect(afterResize.height - afterMove.height).toBeGreaterThan(25);

  const resizedWorld = await inlineTranslation(group);
  const resizedSize = await group.evaluate((element) => ({
    width: Number.parseFloat((element as HTMLElement).style.width),
    height: Number.parseFloat((element as HTMLElement).style.height),
  }));
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('.painterly-shader')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const restored = await groupByLabel(page, 'Group 79');
  expect(await inlineTranslation(restored)).toEqual(resizedWorld);
  await expect.poll(() => restored.evaluate((element) => ({
    width: Number.parseFloat((element as HTMLElement).style.width),
    height: Number.parseFloat((element as HTMLElement).style.height),
  }))).toEqual(resizedSize);
});
