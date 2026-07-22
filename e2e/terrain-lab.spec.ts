import { expect, test } from '@playwright/test';

test('terrain laboratory composes, inspects, and exports terrain independently', async ({ context, page }, testInfo) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Terrain Laboratory' })).toBeVisible();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-profile-status', 'idle');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-soak-status', 'idle');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-auto-flyby', 'false');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-flower-instances', '280');
  await expect
    .poll(async () => Number(await page.locator('.terrain-lab').getAttribute('data-leaf-instances')))
    .toBeGreaterThanOrEqual(144);
  await expect(page.getByRole('button', { name: 'Run profiler', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run stutter soak (10 min)', exact: true })).toBeVisible();
  await expect(page.getByText('GPU', { exact: true })).toBeVisible();
  await expect(page.getByText('Surface slots', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Detail / PBR', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('spinbutton', { name: 'Grass count' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'fbm', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Auto flyby', exact: true }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-auto-flyby', 'true');
  await page.getByRole('button', { name: 'rts', exact: true }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-auto-flyby', 'false');

  await page.getByRole('button', { name: 'Photo Op', exact: true }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-photo-op', 'true');
  const photoDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Capture PNG', exact: true }).click();
  const downloadedPhoto = await photoDownload;
  expect(downloadedPhoto.suggestedFilename()).toBe('terrain-lab-photo-op.png');
  const photoStream = await downloadedPhoto.createReadStream();
  const photoChunks: Buffer[] = [];
  for await (const chunk of photoStream) photoChunks.push(Buffer.from(chunk));
  const photoPng = Buffer.concat(photoChunks);
  expect(photoPng.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect(photoPng.readUInt32BE(16)).toBe(1600);
  expect(photoPng.readUInt32BE(20)).toBe(900);
  await downloadedPhoto.saveAs(testInfo.outputPath('terrain-photo-op.png'));
  await page.getByRole('button', { name: 'rts', exact: true }).click();
  await expect(page.getByRole('button', { name: 'top', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'high', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'low', exact: true })).toBeVisible();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-photo-op', 'false');

  await page.getByRole('button', { name: 'close', exact: true }).click();
  // TODO(phase2): the inspector sidebar was removed with the node-canvas
  // pilot. Restore the blade-density edit, wind-tilt rebuild check, and the
  // per-section Copy JSON assertions once those controls return as graph
  // nodes.
  await page.getByRole('button', { name: /Flowers/ }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-flower-instances', '280');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-shader-variant', /flowerCover/);
  await page.getByRole('button', { name: /Leaves/ }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-shader-variant', /leafCover/);
  const leafInstances = Number(await page.locator('.terrain-lab').getAttribute('data-leaf-instances'));
  expect(leafInstances).toBeGreaterThanOrEqual(144);
  expect(leafInstances).toBeLessThanOrEqual(640);
  await page.getByRole('button', { name: 'rts', exact: true }).click();

  await page.getByLabel('Debug view').selectOption('weight1');
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-reference', 'false');
  await page.getByRole('button', { name: 'Baked production reference' }).click();
  await expect(page.locator('.terrain-lab')).toHaveAttribute('data-shader-variant', 'production-reference');

  await page.getByRole('button', { name: 'Copy JSON', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const payload = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    formatVersion: number;
    graph: { version: number; nodes: { id: string; kind: string }[]; edges: unknown[] };
    compiled: {
      version: number;
      fieldSize: number;
      slots: unknown[];
      cover: { count: number; width: number; groundOffset: number };
      ground: { baseColor: string; highlightColor: string; accentColor: string; accentStrength: number };
      lighting: { ambient: number; skylight: number };
      wind: Record<string, number>;
      interaction: Record<string, number>;
      layers: {
        id: string;
        kind: string;
        enabled: boolean;
        params: Record<string, unknown>;
        fields: Record<string, { kind: string; channel?: string; patchSize?: number; seed?: number } | null>;
        models?: { kind: string; params: Record<string, unknown> }[];
        material?: Record<string, unknown>;
        groundColor?: boolean;
      }[];
    };
  };
  expect(payload.formatVersion).toBe(2);
  expect(payload.graph.version).toBe(7);
  expect(payload.graph.nodes).toHaveLength(13);
  expect(payload.graph.edges).toHaveLength(19);
  const copied = payload.compiled;
  expect(copied.slots).toHaveLength(4);
  expect(copied.cover).toMatchObject({ count: 1200, width: 7, groundOffset: -0.08 });
  expect(copied.wind).toEqual({
    noisePatchSize: 14,
    tiltDegrees: 18,
    speed: 11,
    azimuth: 99,
    directionBias: 0.75,
    bendExponent: 1.9,
  });
  expect(copied.interaction).toEqual({
    sphereRadius: 6,
    pushStrength: 0.85,
    squashStrength: 0.9,
    maxTiltDegrees: 38,
    groundClearance: 0.04,
  });
  expect(copied.layers.map((layer) => [layer.id, layer.kind, layer.enabled])).toEqual([
    ['grass', 'blades', true],
    ['leaf', 'leaves', true],
    ['flower-white', 'flowers', true],
    ['flower-yellow', 'flowers', true],
    ['flower-blue', 'flowers', true],
  ]);
  expect(copied.fieldSize).toBe(104);
  expect(copied.layers[0]!.params).toMatchObject({
    seed: 1337,
    density: 9.2,
    tiltDegrees: 35,
    directionDegrees: 0,
    windInfluence: 1,
  });
  expect(copied.layers[0]!.fields.tiltDirection).toMatchObject({ kind: 'clump', patchSize: 12, cellJitter: 0.5 });
  expect(copied.layers[0]!.fields.scale).toBeNull();
  expect(copied.layers[0]!.fields.bend).toBeNull();
  expect(copied.layers[0]!.models).toEqual([
    {
      kind: 'origami',
      params: { width: 0.29, topWidth: 0.07, height: 3.8, tipDropRatio: 0.25, normalCurveDegrees: 52, normalFlatten: 0.77 },
    },
  ]);
  expect(copied.layers[0]!.material).toMatchObject({
    kind: 'standard',
    rootColor: '#587f49',
    tipColor: '#91b86f',
    roughness: 0.14,
    specularIntensity: 0.06,
    glintSpread: 0.37,
    glintTipBias: 0.85,
    sideLightEvenness: 1,
    rootOcclusion: 0.88,
    rootGroundBlend: 0.7,
    groundColor: true,
  });
  // The retired tint system's exact ramp decomposition: root/tip gradients
  // driven by the visible tint-noise texture.
  const rootColorExpr = copied.layers[0]!.material!.rootColorExpr as {
    kind: string;
    stops: { t: number; color: string }[];
    factor: { kind: string; type?: string; patchSize?: number };
  };
  expect(rootColorExpr.kind).toBe('ramp');
  expect(rootColorExpr.stops.map((stop) => stop.t)).toEqual([0, 0.74, 1]);
  expect(rootColorExpr.stops[0]!.color).toBe('#587f49');
  expect(rootColorExpr.stops[1]!.color).toBe('#ffde0a');
  expect(rootColorExpr.factor).toMatchObject({ kind: 'noise', type: 'perlin', patchSize: 25 });
  const tipColorExpr = copied.layers[0]!.material!.tipColorExpr as { kind: string; stops: { color: string }[] };
  expect(tipColorExpr.kind).toBe('ramp');
  expect(tipColorExpr.stops[0]!.color).toBe('#91b86f');
  expect(copied.layers[0]!.fields.height).toEqual({ kind: 'ground' });
  expect(copied.layers[0]!.fields.density).toEqual({ kind: 'ground' });
  expect(copied.layers[1]!.params).toMatchObject({
    clumpCount: 16,
    maxPlantsPerClump: 8,
    maxLeavesPerPlant: 5,
    edgeColor: '#6b9654',
    bodyColor: '#7faa62',
    centerColor: '#acca7a',
  });
  // Pockets retired: the leaf placement params are gone from the compiled output.
  expect(copied.layers[1]!.params).not.toHaveProperty('shortGrassThreshold');
  expect(copied.layers[1]!.params).not.toHaveProperty('pocketClumpFraction');
  expect(
    copied.layers
      .filter((layer) => layer.kind === 'flowers')
      .map((layer) => [layer.params.count, layer.params.clumpCount, layer.params.petalColor]),
  ).toEqual([
    [196, 14, '#f4f1dd'],
    [70, 5, '#ffd84a'],
    [14, 1, '#2f6dff'],
  ]);
  expect(copied.ground).toMatchObject({
    baseColor: '#2f542b',
    highlightColor: '#648d50',
    accentColor: '#7daa62',
    accentStrength: 0.48,
  });
  expect(copied.lighting).toMatchObject({
    ambient: 0.15,
    skylight: 0.07,
    sun: 2.21,
    sunAzimuth: 293,
    sunElevation: 63,
    exposure: 2.38,
    contrast: 1.36,
    sunColor: '#fffce5',
    ambientColor: '#b8f3ff',
  });
  expect(consoleErrors).toEqual([]);
});

test('meadow soundscape activates, mixes, and exports independently', async ({ context, page }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-audio-status', 'locked');
  await expect(lab).toHaveAttribute('data-audio-time', '12');
  await expect(lab).toHaveAttribute('data-wind-audio-active', 'true');

  await page.getByRole('heading', { name: 'Terrain Laboratory' }).click();
  await expect(lab).toHaveAttribute('data-audio-status', 'playing', { timeout: 15_000 });

  // TODO(phase2): the soundscape mixer lived in the removed inspector sidebar.
  // Restore the time-of-day, wind-coupling, JSON-export, and mute assertions
  // once the mixer returns as graph nodes.
});
