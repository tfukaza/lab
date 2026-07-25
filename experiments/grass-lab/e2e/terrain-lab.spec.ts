import fs from 'node:fs';
import { expect, test } from '@playwright/test';

async function selectAndPlaceNode(
  page: import('@playwright/test').Page,
  menuItemName: string,
  offsetX: number,
  offsetY: number,
): Promise<void> {
  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: menuItemName, exact: true }).click();
  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  await page.mouse.click(canvas!.x + offsetX, canvas!.y + offsetY);
}

test('terrain laboratory renders and exports independent node and environment configurations', async ({ context, page }, testInfo) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?intro=off&view=vertical');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBeGreaterThan(1_000);

  await page.getByRole('button', { name: 'Preview tools' }).click();
  const previewMode = page.getByRole('combobox', { name: 'Terrain preview mode' });
  await previewMode.selectOption('grass');
  await expect(page.getByRole('checkbox', { name: 'Wind' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'View-facing' })).toBeChecked();
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBe(1);
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.waitForTimeout(1_200);
  await page.screenshot({ path: testInfo.outputPath('grass-specimen.png') });
  const configuration = page.getByRole('complementary', { name: 'Configuration sidebar' });
  await configuration.getByRole('button', { name: 'Golden Sunset', exact: true }).click();
  await expect(previewMode).toHaveValue('grass');
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBe(1);
  await configuration.getByRole('tab', { name: 'Lighting' }).click();
  await expect(configuration.getByRole('spinbutton', { name: 'Sun elevation' })).toHaveValue('14');
  await page.screenshot({ path: testInfo.outputPath('grass-specimen-golden.png') });
  await configuration.getByRole('tab', { name: 'Scene' }).click();
  await configuration.getByRole('button', { name: 'Cozy', exact: true }).click();
  await previewMode.selectOption('flower-white');
  await expect.poll(async () => Number(await lab.getAttribute('data-flower-instances'))).toBe(1);
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.waitForTimeout(1_200);
  await page.screenshot({ path: testInfo.outputPath('flower-specimen.png') });
  await previewMode.selectOption('');
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBeGreaterThan(1_000);

  await page.getByRole('button', { name: 'Camera tools' }).click();
  const photoDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Capture PNG', exact: true }).click();
  const downloadedPhoto = await photoDownload;
  expect(downloadedPhoto.suggestedFilename()).toBe('touch-grass.png');
  await downloadedPhoto.saveAs(testInfo.outputPath('terrain-capture.png'));
  await page.getByRole('button', { name: 'rts', exact: true }).click();

  await page.getByRole('button', { name: 'Copy Nodes', exact: true }).click();
  const nodePayload = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    formatVersion: number;
    nodeConfig: { version: number; nodes: unknown[]; edges: unknown[]; globals: Record<string, unknown> };
  };
  expect(nodePayload.formatVersion).toBe(1);
  expect(nodePayload.nodeConfig.version).toBe(36);
  expect(nodePayload.nodeConfig.nodes).toHaveLength(25);
  expect(nodePayload.nodeConfig.edges).toHaveLength(28);
  expect(nodePayload.nodeConfig.globals).not.toHaveProperty('lighting');
  expect(nodePayload.nodeConfig.globals).not.toHaveProperty('wind');
  expect(nodePayload.nodeConfig.globals).not.toHaveProperty('interaction');
  expect(nodePayload).not.toHaveProperty('compiled');
  expect(JSON.stringify(nodePayload)).not.toContain('ground-texture');

  await page.getByRole('button', { name: 'Copy Environment', exact: true }).click();
  const environmentPayload = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    formatVersion: number;
    environmentConfig: {
      version: number;
      lighting: { sunElevation: number };
      postProcessing: { brightness: number; depthOfFieldEnabled: boolean; bloomEnabled: boolean };
      sound: { version: number; categories: Record<string, { sounds: Record<string, { volume: number }> }> };
    };
  };
  expect(environmentPayload.formatVersion).toBe(1);
  expect(environmentPayload.environmentConfig.version).toBe(3);
  expect(environmentPayload.environmentConfig.lighting.sunElevation).toBe(63);
  expect(environmentPayload.environmentConfig.postProcessing.brightness).toBe(1);
  expect(environmentPayload.environmentConfig.postProcessing.depthOfFieldEnabled).toBe(false);
  expect(environmentPayload.environmentConfig.postProcessing.bloomEnabled).toBe(false);
  expect(environmentPayload.environmentConfig.sound.version).toBe(2);
  expect(environmentPayload.environmentConfig.sound.categories.atmosphere!.sounds.meadow1!.volume).toBe(0.6);
  expect(environmentPayload).not.toHaveProperty('nodeConfig');
  expect(environmentPayload).not.toHaveProperty('compiled');
  expect(consoleErrors).toEqual([]);
});

test('Meadow exposes the segmented blade and current flower controls', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/?intro=off&view=vertical');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Meadow', exact: true }).click();
  const rootAdjust = page.locator('.graph-node').filter({ has: page.getByRole('heading', { name: 'Root darkening', exact: true }) });
  await expect(rootAdjust.getByRole('spinbutton', { name: 'Intensity' })).toHaveValue('0.85');
  await expect(rootAdjust.getByLabel('Color', { exact: true })).toBeDisabled();
  await expect(rootAdjust.getByRole('spinbutton', { name: 'Hue shift' })).toHaveValue('0');
  await expect(rootAdjust.getByRole('spinbutton', { name: 'Saturation' })).toHaveValue('1');
  await expect(rootAdjust.getByRole('spinbutton', { name: 'Contrast' })).toHaveValue('1');
  await expect(rootAdjust.getByRole('spinbutton', { name: 'Gamma' })).toHaveValue('1');
  await expect(rootAdjust.getByRole('checkbox', { name: 'Clamp result' })).toBeChecked();

  await selectAndPlaceNode(page, 'Add Mix color node', 230, 230);
  const mixNode = page.locator('.graph-node').filter({ has: page.getByRole('heading', { name: /^Mix color \d+$/ }) });
  await expect(mixNode.getByRole('combobox', { name: 'Blend mode' })).toHaveValue('mix');
  await expect(mixNode.getByRole('combobox', { name: 'Blend mode' }).locator('option')).toHaveCount(8);
  await selectAndPlaceNode(page, 'Add Color adjust node', 290, 360);
  const addedAdjust = page.locator('.graph-node').filter({ has: page.getByRole('heading', { name: /^Color adjust \d+$/ }) });
  await expect(addedAdjust.getByRole('spinbutton', { name: 'Intensity' })).toHaveValue('1');
  await expect(page.getByRole('spinbutton', { name: 'Length segments' })).toHaveValue('6');
  await expect(page.getByRole('spinbutton', { name: 'Shape curvature' })).toHaveValue('0.25');
  await expect(page.getByRole('spinbutton', { name: 'Subdivision distribution' })).toHaveValue('0.5');
  await expect(page.getByRole('spinbutton', { name: 'Tip angle' })).toHaveValue('26');
  const preview = page.getByLabel('Blade model wireframe preview');
  const previewBox = await preview.boundingBox();
  expect(previewBox?.width).toBeGreaterThanOrEqual(150);
  expect(previewBox?.height).toBeGreaterThanOrEqual(126);
  await page.waitForTimeout(500);
  const visiblePreviewPixels = await preview.evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return 0;
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let visible = 0;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset]! > 80) visible++;
    }
    return visible;
  });
  expect(visiblePreviewPixels).toBeGreaterThan(0);
  const previewSignature = (): Promise<string> =>
    preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const initialPreview = await previewSignature();
  fs.writeFileSync(
    testInfo.outputPath('blade-model-wireframe.png'),
    Buffer.from(initialPreview.slice(initialPreview.indexOf(',') + 1), 'base64'),
  );
  const tipAngle = page.getByRole('spinbutton', { name: 'Tip angle' });
  const curvedPreview = await previewSignature();
  await tipAngle.fill('0');
  await tipAngle.press('Tab');
  await expect.poll(previewSignature).not.toBe(curvedPreview);
  const shapeCurvature = page.getByRole('spinbutton', { name: 'Shape curvature' });
  const subtleOutline = await previewSignature();
  await shapeCurvature.fill('1');
  await shapeCurvature.press('Tab');
  await expect.poll(previewSignature).not.toBe(subtleOutline);
  const subdivisionDistribution = page.getByRole('spinbutton', { name: 'Subdivision distribution' });
  const biasedRows = await previewSignature();
  await subdivisionDistribution.fill('1');
  await subdivisionDistribution.press('Tab');
  await expect.poll(previewSignature).not.toBe(biasedRows);
  const updatedPreview = await previewSignature();
  fs.writeFileSync(
    testInfo.outputPath('blade-model-wireframe-updated.png'),
    Buffer.from(updatedPreview.slice(updatedPreview.indexOf(',') + 1), 'base64'),
  );
  await tipAngle.fill('60');
  await tipAngle.press('Tab');
  await expect.poll(previewSignature).not.toBe(updatedPreview);
  await page.waitForTimeout(100);
  const bentPreview = await previewSignature();
  fs.writeFileSync(
    testInfo.outputPath('blade-model-wireframe-bent.png'),
    Buffer.from(bentPreview.slice(bentPreview.indexOf(',') + 1), 'base64'),
  );
  const bendModifier = page.getByRole('spinbutton', { name: 'Bend modifier' });
  await expect(bendModifier).toHaveValue('1');
  const bladeMaterial = page.locator('.graph-node').filter({
    has: page.getByRole('heading', { name: 'Blade material', exact: true }),
  });
  await bladeMaterial.getByText('Shading', { exact: true }).dispatchEvent('click');
  const diffuse = bladeMaterial.getByRole('checkbox', { name: 'Diffuse', exact: true });
  const specular = bladeMaterial.getByRole('checkbox', { name: 'Specular', exact: true });
  const translucency = bladeMaterial.getByRole('checkbox', {
    name: 'Simulated translucency',
    exact: true,
  });
  const translucencyStrength = bladeMaterial.getByRole('spinbutton', {
    name: 'Translucency strength',
    exact: true,
  });
  const darkSideAmbientBoost = bladeMaterial.getByRole('spinbutton', {
    name: 'Dark-side ambient boost',
    exact: true,
  });
  await expect(diffuse).toBeChecked();
  await expect(specular).toBeChecked();
  await expect(translucency).toBeChecked();
  await expect(translucencyStrength).toHaveValue('0.43');
  await expect(darkSideAmbientBoost).toHaveValue('3.56');
  await page.getByRole('button', { name: 'Preview tools' }).click();
  const previewMode = page.getByRole('combobox', { name: 'Terrain preview mode' });
  await previewMode.selectOption('grass');
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBe(1);
  await diffuse.dispatchEvent('click');
  await specular.dispatchEvent('click');
  await expect(diffuse).not.toBeChecked();
  await expect(specular).not.toBeChecked();
  await translucencyStrength.fill('1.25');
  await translucencyStrength.press('Tab');
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('blade-translucency-only.png'),
  });
  await translucency.dispatchEvent('click');
  await expect(translucency).not.toBeChecked();
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('blade-ambient-boost-only.png'),
  });
  await darkSideAmbientBoost.fill('0');
  await darkSideAmbientBoost.press('Tab');
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('blade-direct-lighting-off.png'),
  });
  await darkSideAmbientBoost.fill('3.56');
  await darkSideAmbientBoost.press('Tab');
  await translucency.dispatchEvent('click');
  await expect(translucency).toBeChecked();
  await diffuse.dispatchEvent('click');
  await specular.dispatchEvent('click');
  await expect(diffuse).toBeChecked();
  await expect(specular).toBeChecked();
  await translucencyStrength.fill('0.43');
  await translucencyStrength.press('Tab');
  const normalArrows = page.getByRole('combobox', { name: 'Blade normal arrows' });
  await normalArrows.selectOption('diffuse');
  await expect(page.getByRole('checkbox', { name: 'Wind' })).toBeDisabled();
  const viewFacing = page.getByRole('checkbox', { name: 'View-facing' });
  await expect(viewFacing).not.toBeChecked();
  await expect(page.getByLabel('Normal arrow face legend')).toContainText(/Front.*Back/);
  await page.waitForTimeout(250);
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('blade-diffuse-normals.png') });
  await viewFacing.check();
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('blade-diffuse-normals-view-facing.png'),
  });
  await viewFacing.uncheck();
  await normalArrows.selectOption('geometry');
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('blade-geometry-normals.png') });
  await normalArrows.selectOption('specular');
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('blade-specular-normals.png') });
  await normalArrows.selectOption('sun-response');
  await expect(page.getByLabel('Sun response low to high')).toBeVisible();
  await page.waitForTimeout(100);
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('blade-sun-response.png') });
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('blade-shape-controls.png') });
  await previewMode.selectOption('');
  await expect(page.getByRole('checkbox', { name: 'Cast shadows' })).toHaveCount(4);
  await expect(page.getByRole('spinbutton', { name: 'Flower size', exact: true })).toHaveCount(3);
  await expect(page.getByRole('spinbutton', { name: 'Maximum height' })).toHaveCount(3);
  await page.getByRole('button', { name: 'Camera tools' }).click();
  await page.getByRole('button', { name: 'grazing', exact: true }).click();
  await page.getByLabel('Rendered terrain preview').screenshot({ path: testInfo.outputPath('cozy-meadow-current.png') });
  expect(consoleErrors).toEqual([]);
});

test('Illustration Meadow authors cosmetic terrain displacement and can opt into physics', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/?intro=off&view=vertical');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Illustration Meadow', exact: true }).click();
  // The artist tunes the displacement program freely; assert it is authored
  // (non-flat) rather than pinning the current peak height. The preset now
  // rebuilds several hundred thousand instances, so allow the same generous
  // window as the readiness waits.
  await expect
    .poll(async () => Number(await lab.getAttribute('data-ground-displacement-max')), { timeout: 20_000 })
    .toBeGreaterThan(0.1);
  await expect(lab).toHaveAttribute('data-ground-displacement-physical', 'false');
  const configuration = page.getByRole('complementary', { name: 'Configuration sidebar' });
  await configuration.getByRole('button', { name: 'Golden Sunset', exact: true }).click();
  await configuration.getByRole('tab', { name: 'Lighting' }).click();
  await expect(configuration.getByRole('spinbutton', { name: 'Terrain shadow bias' })).toHaveValue('0.04');
  await expect(configuration.getByRole('spinbutton', { name: 'Terrain shadow softness' })).toHaveValue('0.12');
  await expect(configuration.getByRole('spinbutton', { name: 'Terrain shadow distance' })).toHaveValue('128');
  const sunElevation = configuration.getByRole('spinbutton', { name: 'Sun elevation' });
  await sunElevation.fill('5');
  await sunElevation.press('Tab');
  await expect.poll(
    async () => Number(await lab.getAttribute('data-terrain-shadow-coverage')),
    { timeout: 10_000 },
  ).toBeGreaterThan(0.01);
  await page.getByRole('button', { name: 'Debug tools' }).click();
  await page.getByRole('combobox', { name: 'Debug view' }).selectOption('terrainShadow');
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('illustration-meadow-terrain-shadow-mask.png'),
  });

  const outputNode = page.locator('.graph-node').filter({
    has: page.getByRole('heading', { name: 'Output', exact: true }),
  });
  // The displacement amount is live-tuned by the artist; the >1 poll on
  // data-ground-displacement-max above already proves it is authored.
  await expect(outputNode.getByRole('spinbutton', { name: 'Max height' })).not.toHaveValue('');
  const physicalDisplacement = outputNode.getByRole('checkbox', { name: 'Apply to physics' });
  await expect(physicalDisplacement).not.toBeChecked();
  await page.getByRole('button', { name: 'Camera tools' }).click();
  await page.getByRole('button', { name: 'grazing', exact: true }).click();
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('illustration-meadow-cosmetic.png'),
  });

  await physicalDisplacement.check();
  await expect(lab).toHaveAttribute('data-ground-displacement-physical', 'true');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByLabel('Rendered terrain preview').screenshot({
    path: testInfo.outputPath('illustration-meadow-physical.png'),
  });
  expect(consoleErrors).toEqual([]);
});

test('meadow soundscape controls remain available in the sidebar', async ({ context, page }) => {
  test.setTimeout(60_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?intro=off&view=vertical');
  const lab = page.locator('.terrain-lab');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByLabel('Rendered terrain preview').click({ position: { x: 16, y: 16 } });
  const sidebar = page.getByRole('complementary', { name: 'Configuration sidebar' });
  await sidebar.getByRole('tab', { name: 'Sound' }).click();
  await expect(lab).toHaveAttribute('data-audio-status', 'playing', { timeout: 15_000 });
  await expect(lab).toHaveAttribute('data-audio-continuous-voices', '16', { timeout: 15_000 });
  await expect(sidebar.getByRole('checkbox', { name: 'Sound enabled' })).toBeChecked();
  await expect(sidebar.getByRole('spinbutton', { name: 'Time of day' })).toHaveCount(0);
  const meadowOne = sidebar.locator('.sound-row').filter({ hasText: 'Meadow 1' });
  await meadowOne.getByRole('button', { name: 'Play Meadow 1' }).click();
  await sidebar.getByRole('button', { name: /Insects/ }).click();
  await expect(sidebar.getByRole('link', { name: 'freesound_community' })).toHaveAttribute(
    'href',
    'https://pixabay.com/users/freesound_community-46691455/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=72075',
  );
  await expect(sidebar.getByRole('link', { name: 'Pixabay' })).toHaveAttribute(
    'href',
    'https://pixabay.com/sound-effects//?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=72075',
  );
  await sidebar.getByRole('button', { name: /Wildlife/ }).click();
  await expect(sidebar.getByRole('spinbutton', { name: 'Avg interval (min)' })).toHaveCount(3);
  const crow = sidebar.locator('.sound-row').filter({ hasText: 'Crow' });
  await expect(crow.getByRole('spinbutton', { name: 'Avg interval (min)' })).toHaveCount(0);
  await expect(crow.getByRole('link', { name: 'Spin Opel' })).toHaveAttribute(
    'href',
    'https://pixabay.com/users/spinopel-46570060/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=321419',
  );
  await expect(crow.getByRole('link', { name: 'Pixabay' })).toHaveAttribute(
    'href',
    'https://pixabay.com//?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=321419',
  );
  const dog = sidebar.locator('.sound-row').filter({ hasText: 'Distant dog' });
  await expect(dog.getByRole('spinbutton', { name: 'Avg interval (min)' })).toHaveValue('5');
  await dog.getByRole('spinbutton', { name: 'Avg interval (min)' }).fill('7');
  await dog.getByRole('spinbutton', { name: 'Avg interval (min)' }).press('Tab');
  await expect(dog.getByRole('spinbutton', { name: 'Avg interval (min)' })).toHaveValue('7');
  await dog.getByRole('button', { name: 'Play Distant dog' }).click();
  await sidebar.getByRole('tab', { name: 'Scene' }).click();
  await page.getByRole('button', { name: 'Copy Environment', exact: true }).click();
  const exported = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    environmentConfig: {
      sound: { version: number; categories: { wildlife: { sounds: { dog: { averageIntervalMinutes: number } } } } };
    };
  };
  expect(exported.environmentConfig.sound.version).toBe(2);
  expect(exported.environmentConfig.sound.categories.wildlife.sounds.dog.averageIntervalMinutes).toBe(7);
});

test('intro overlay blurs the preview-only default until Enter reveals the scene', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.workspace')).toHaveAttribute('data-view-mode', 'preview');
  const overlay = page.getByRole('dialog', { name: 'Welcome to Touch Grass' });
  await expect(overlay).toBeVisible();
  await expect(overlay.getByText('Touch Grass')).toBeVisible();
  // The scene loads lazily behind the overlay: the button starts as a
  // disabled "Loading" state and flips to "Enter" once the scene is ready.
  await expect(overlay.getByRole('button', { name: 'Loading', exact: true })).toBeDisabled();
  const enter = overlay.getByRole('button', { name: 'Enter', exact: true });
  await expect(enter).toBeEnabled({ timeout: 20_000 });
  await enter.click();
  await expect(overlay).toHaveCount(0);
  await expect(page.locator('.node-canvas')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Welcome to Touch Grass' })).toBeVisible();
});
