import { expect, test } from '@playwright/test';
import sharp from 'sharp';

interface StrokeMeasurement {
  diameterPixels: number;
  strokePixels: number;
}

async function measureMagentaStroke(
  screenshot: Buffer,
): Promise<StrokeMeasurement> {
  const { data, info } = await sharp(screenshot)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const maskRows: number[][] = Array.from({ length: info.height }, () => []);
  let minimumX = info.width;
  let maximumX = -1;
  let minimumY = info.height;
  let maximumY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * info.channels;
      const red = data[offset] ?? 0;
      const green = data[offset + 1] ?? 0;
      const blue = data[offset + 2] ?? 0;
      if (red < 170 || blue < 150 || green > Math.min(red, blue) * 0.55) continue;
      maskRows[y]!.push(x);
      minimumX = Math.min(minimumX, x);
      maximumX = Math.max(maximumX, x);
      minimumY = Math.min(minimumY, y);
      maximumY = Math.max(maximumY, y);
    }
  }
  if (maximumX < minimumX || maximumY < minimumY)
    throw new Error('No magenta screen-space outline pixels were found');

  const candidateWidths: number[] = [];
  const height = maximumY - minimumY + 1;
  for (
    let y = Math.round(minimumY + height * 0.35);
    y <= Math.round(minimumY + height * 0.65);
    y++
  ) {
    const xs = maskRows[y]!;
    const runs: number[] = [];
    let runStart = 0;
    for (let index = 1; index <= xs.length; index++) {
      if (index < xs.length && xs[index]! <= xs[index - 1]! + 1) continue;
      if (index > runStart) runs.push(xs[index - 1]! - xs[runStart]! + 1);
      runStart = index;
    }
    if (runs.length >= 2) {
      candidateWidths.push(runs[0]!, runs[runs.length - 1]!);
    }
  }
  if (candidateWidths.length === 0)
    throw new Error('The magenta outline did not form two measurable side strokes');
  candidateWidths.sort((left, right) => left - right);
  return {
    diameterPixels: maximumX - minimumX + 1,
    strokePixels: candidateWidths[Math.floor(candidateWidths.length / 2)]!,
  };
}

test('showcase objects open a shared material editor and persist assignments', async ({
  context,
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(lab).toHaveAttribute('data-showcase-objects-visible', 'false');
  await page.getByRole('button', { name: 'Object tools' }).click();
  await page.getByRole('checkbox', { name: 'Material showcase' }).check();
  await expect(lab).toHaveAttribute('data-showcase-objects-visible', 'true');
  await page.getByRole('button', { name: 'Close object tools' }).click();
  await expect(lab).toHaveAttribute(
    'data-specular-sphere-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-cube-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-cylinder-vertical-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-cylinder-horizontal-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-blue-stripe-silver-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-blue-stripe-silver-position',
    '41,1.706,2',
  );

  await page.getByRole('button', { name: 'Debug tools' }).click();
  const effectsDebugView = page.getByRole('combobox', {
    name: 'Showcase effects debug view',
  });
  await expect(effectsDebugView).toBeVisible();
  expect(
    await effectsDebugView.locator('option').evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value),
    ),
  ).toEqual([
    'final-composite',
    'source-color',
    'source-emission',
    'source-coverage',
    'source-depth',
    'object-id',
    'scene-depth',
    'depth-delta',
    'kuwahara',
    'bloom',
  ]);
  await effectsDebugView.selectOption('depth-delta');
  await expect(effectsDebugView).toHaveValue('depth-delta');
  await effectsDebugView.selectOption('final-composite');
  await expect(effectsDebugView).toHaveValue('final-composite');
  await page.getByRole('button', { name: 'Close debug tools' }).click();

  const canvas = page.getByLabel('Rendered terrain preview');
  await canvas.screenshot({ path: testInfo.outputPath('showcase-meadow.png') });
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  await canvas.click({
    position: { x: bounds!.width / 2, y: bounds!.height / 2 + 36 },
  });
  await expect(lab).toHaveAttribute(
    'data-selected-showcase-object',
    'specular-sphere',
  );

  const editor = page.getByRole('region', { name: /material editor/ });
  await expect(editor).toBeVisible();
  await expect(
    editor.getByRole('combobox', { name: 'Selected material object' }).locator('option'),
  ).toHaveCount(5);
  await expect(
    editor
      .getByRole('combobox', { name: 'Selected material object' })
      .locator('option[value="specular-blue-stripe-silver"]'),
  ).toHaveCount(1);
  await expect(editor.getByRole('button', { name: 'Save JSON file' })).toBeVisible();
  const reflectionBrightness = editor.getByRole('slider', { name: 'Reflection brightness' });
  const specularStrength = editor.getByRole('slider', { name: 'Specular strength' });
  const edgeBevel = editor.getByRole('slider', { name: 'Edge bevel' });
  const borderColor = editor.getByLabel('Border color');
  const borderThickness = editor.getByRole('slider', {
    name: 'Border thickness in pixels',
  });
  const inwardBleed = editor.getByRole('slider', { name: 'Inward bleed in pixels' });
  const exaggeratedAmount = editor.getByRole('slider', {
    name: 'Exaggerated specular amount',
  });
  const exaggeratedTint = editor.getByLabel('Exaggerated specular tint');
  const regularBloom = editor.getByRole('slider', { name: 'Regular specular bloom' });
  const exaggeratedBloom = editor.getByRole('slider', {
    name: 'Exaggerated specular bloom',
  });
  const bloomRadius = editor.getByRole('slider', { name: 'Specular bloom radius' });
  const finalKuwaharaStrength = editor.getByRole('slider', {
    name: 'Final Kuwahara strength',
  });
  const finalKuwaharaRadius = editor.getByRole('slider', {
    name: 'Final Kuwahara radius in pixels',
  });
  await expect(reflectionBrightness).toHaveValue('1.5');
  await expect(specularStrength).toHaveValue('1');
  await expect(edgeBevel).toHaveValue('0.65');
  await expect(borderColor).toHaveValue('#000000');
  await expect(borderThickness).toHaveValue('2');
  await expect(inwardBleed).toHaveValue('2');
  await expect(exaggeratedAmount).toHaveValue('0.5');
  await expect(exaggeratedTint).toHaveValue('#ffffff');
  await expect(regularBloom).toHaveValue('0.2');
  await expect(exaggeratedBloom).toHaveValue('0.35');
  await expect(bloomRadius).toHaveValue('32');
  await expect(finalKuwaharaStrength).toHaveValue('0');
  await expect(finalKuwaharaRadius).toHaveValue('2');
  await reflectionBrightness.fill('2.2');
  await specularStrength.fill('2.4');
  await edgeBevel.fill('0.9');
  await borderColor.fill('#241018');
  await borderThickness.fill('6.75');
  await inwardBleed.fill('4.5');
  await exaggeratedAmount.fill('0.72');
  await exaggeratedTint.fill('#8fdcff');
  await regularBloom.fill('0.45');
  await exaggeratedBloom.fill('0.85');
  await bloomRadius.fill('64');
  await finalKuwaharaStrength.fill('0.8');
  await finalKuwaharaRadius.fill('6');
  await editor.getByRole('button', { name: 'Copy JSON' }).click();
  const materialJson = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(materialJson)).toMatchObject({
    formatVersion: 1,
    showcaseMaterialState: {
      assignments: {
        'specular-sphere': 'painterly-specular',
        'specular-cylinder-vertical': 'painterly-specular',
        'specular-cylinder-horizontal': 'painterly-specular',
        'specular-blue-stripe-silver': 'painterly-specular',
      },
      materials: {
        'painterly-specular': {
          params: {
            reflectionIntensity: 2.2,
            specularStrength: 2.4,
            bevel: 0.9,
            borderColor: '#241018',
            borderThicknessPixels: 6.75,
            borderBleedPixels: 4.5,
            exaggeratedSpecularAmount: 0.72,
            exaggeratedSpecularTint: '#8fdcff',
            regularSpecularBloom: 0.45,
            exaggeratedSpecularBloom: 0.85,
            specularBloomRadius: 64,
            finalKuwaharaStrength: 0.8,
            finalKuwaharaRadiusPixels: 6,
          },
        },
      },
    },
  });
  const previewCases = [
    ['Reflection · Raw', 'raw-reflection'],
    ['Reflection · Stylized', 'stylized-reflection'],
    ['Diffuse · Raw', 'diffuse-raw'],
    ['Diffuse · Stylized', 'diffuse-banded'],
    ['Specular · Raw', 'specular-raw'],
    ['Specular · Stylized', 'specular-banded'],
    ['Edge Mask', 'edge-mask'],
    ['Exaggerated Specular', 'exaggerated-specular'],
  ] as const;
  for (const [label, mode] of previewCases) {
    const button = editor.getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(lab).toHaveAttribute('data-showcase-preview-mode', mode);
  }
  await editor.getByRole('button', { name: 'Composite', exact: true }).click();
  await expect(lab).toHaveAttribute('data-showcase-preview-mode', 'composite');
  await canvas.screenshot({
    path: testInfo.outputPath('showcase-final-kuwahara-with-bloom.png'),
  });
  await canvas.click({
    position: { x: bounds!.width * 0.536, y: bounds!.height * 0.464 },
  });
  await expect(lab).toHaveAttribute(
    'data-selected-showcase-object',
    'specular-cylinder-vertical',
  );
  await canvas.click({
    position: { x: bounds!.width * 0.6, y: bounds!.height * 0.45 },
  });
  await expect(lab).toHaveAttribute(
    'data-selected-showcase-object',
    'specular-cylinder-horizontal',
  );
  await editor.screenshot({ path: testInfo.outputPath('showcase-material-editor.png') });
  await canvas.click({ position: { x: bounds!.width - 12, y: 12 } });
  await expect(page.getByRole('region', { name: 'Node graph' })).toBeVisible();
  const restoredBounds = await canvas.boundingBox();
  expect(restoredBounds).not.toBeNull();
  await canvas.click({
    position: {
      x: restoredBounds!.width / 2,
      y: restoredBounds!.height / 2 + 36,
    },
  });
  await expect(editor).toBeVisible();
  await editor.getByRole('combobox', { name: 'Selected material object' })
    .selectOption('specular-sphere');
  await editor.getByRole('combobox', { name: 'Applied material' })
    .selectOption('matte-pbr');
  await expect(editor.getByRole('heading', { name: 'Border', exact: true })).toHaveCount(0);
  await expect(editor.getByRole('slider', { name: 'Edge bevel' })).toHaveValue('0.35');
  await expect(lab).toHaveAttribute('data-specular-sphere-material', 'matte-pbr');
  await expect(lab).toHaveAttribute(
    'data-specular-cube-material',
    'painterly-specular',
  );

  await editor.getByRole('combobox', { name: 'Selected material object' })
    .selectOption('specular-cube');
  await editor.getByRole('combobox', { name: 'Applied material' })
    .selectOption('matte-pbr');
  await expect(editor.getByText(/Used by Specular sphere,? .*Specular cube/)).toBeVisible();
  await editor.getByRole('spinbutton', { name: 'PBR roughness' }).fill('0.33');
  await expect(editor.getByRole('spinbutton', { name: 'PBR roughness' })).toHaveValue('0.33');
  await expect(editor.getByRole('spinbutton', { name: 'Position X' })).toHaveValue('-14');
  await expect(editor.getByRole('spinbutton', { name: 'Position Y' })).toHaveValue('3.6');
  await expect(editor.getByRole('spinbutton', { name: 'Position Z' })).toHaveValue('2');
  await editor.getByRole('spinbutton', { name: 'Position X' }).fill('-12.5');
  await expect(lab).toHaveAttribute('data-specular-cube-position', '-12.5,3.6,2');
  await editor.getByRole('button', { name: 'Copy JSON' }).click();
  const positionedJson = JSON.parse(
    await page.evaluate(() => navigator.clipboard.readText()),
  );
  expect(positionedJson.showcaseMaterialState.positions['specular-cube']).toEqual([
    -12.5,
    3.6,
    2,
  ]);

  await editor.getByRole('button', { name: 'Back to Meadow' }).click();
  await expect(page.getByRole('region', { name: 'Node graph' })).toBeVisible();
  await expect(lab).toHaveAttribute('data-selected-showcase-object', '');

  await page.waitForTimeout(300);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(lab).toHaveAttribute('data-specular-sphere-material', 'matte-pbr');
  await expect(lab).toHaveAttribute('data-specular-cube-material', 'matte-pbr');
  await expect(lab).toHaveAttribute('data-specular-cube-position', '-12.5,3.6,2');
  await expect(lab).toHaveAttribute(
    'data-specular-blue-stripe-silver-material',
    'painterly-specular',
  );
  await expect(lab).toHaveAttribute(
    'data-specular-blue-stripe-silver-position',
    '41,1.706,2',
  );
  expect(consoleErrors).toEqual([]);
});

test('screen-space border width survives camera zoom and device scaling', async ({
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  for (const deviceScaleFactor of [1, 2]) {
    const context = await browser.newContext({
      baseURL: 'http://127.0.0.1:4175',
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor,
    });
    const page = await context.newPage();
    await page.goto('/?dev=true');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const lab = page.locator('.painterly-shader');
    await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Object tools' }).click();
    await page.getByRole('checkbox', { name: 'Material showcase' }).check();
    await page.getByRole('button', { name: 'Close object tools' }).click();
    const canvas = page.getByLabel('Rendered terrain preview');
    const bounds = await canvas.boundingBox();
    expect(bounds).not.toBeNull();
    await canvas.click({
      position: { x: bounds!.width / 2, y: bounds!.height / 2 + 36 },
    });
    const editor = page.getByRole('region', { name: /material editor/ });
    await editor.getByLabel('Border color').fill('#ff00ff');
    await editor
      .getByRole('slider', { name: 'Border thickness in pixels' })
      .fill('8');
    await editor
      .getByRole('slider', { name: 'Inward bleed in pixels' })
      .fill('0');

    for (const objectId of [
      'specular-cube',
      'specular-cylinder-vertical',
      'specular-cylinder-horizontal',
      'specular-blue-stripe-silver',
    ]) {
      await editor
        .getByRole('combobox', { name: 'Selected material object' })
        .selectOption(objectId);
      await editor
        .getByRole('combobox', { name: 'Applied material' })
        .selectOption('matte-pbr');
    }

    const farScreenshot = await canvas.screenshot({
      path: testInfo.outputPath(`screen-border-${deviceScaleFactor}x-far.png`),
      scale: 'device',
    });
    await canvas.hover();
    await page.mouse.wheel(0, -700);
    await page.waitForTimeout(300);
    const nearScreenshot = await canvas.screenshot({
      path: testInfo.outputPath(`screen-border-${deviceScaleFactor}x-near.png`),
      scale: 'device',
    });
    const far = await measureMagentaStroke(farScreenshot);
    const near = await measureMagentaStroke(nearScreenshot);
    expect(
      Math.max(far.diameterPixels, near.diameterPixels) /
        Math.min(far.diameterPixels, near.diameterPixels),
    ).toBeGreaterThan(1.1);
    expect(
      Math.abs(far.strokePixels - near.strokePixels) / deviceScaleFactor,
    ).toBeLessThanOrEqual(1);
    expect(far.strokePixels / deviceScaleFactor).toBeGreaterThanOrEqual(7);
    expect(far.strokePixels / deviceScaleFactor).toBeLessThanOrEqual(9);

    await editor
      .getByRole('combobox', { name: 'Selected material object' })
      .selectOption('specular-sphere');
    await editor
      .getByRole('slider', { name: 'Border thickness in pixels' })
      .fill('0');
    await editor
      .getByRole('slider', { name: 'Inward bleed in pixels' })
      .fill('8');
    await canvas.hover();
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(300);
    const farBleedScreenshot = await canvas.screenshot({
      path: testInfo.outputPath(`screen-bleed-${deviceScaleFactor}x-far.png`),
      scale: 'device',
    });
    await page.mouse.wheel(0, -700);
    await page.waitForTimeout(300);
    const nearBleedScreenshot = await canvas.screenshot({
      path: testInfo.outputPath(`screen-bleed-${deviceScaleFactor}x-near.png`),
      scale: 'device',
    });
    const farBleed = await measureMagentaStroke(farBleedScreenshot);
    const nearBleed = await measureMagentaStroke(nearBleedScreenshot);
    expect(
      Math.max(farBleed.diameterPixels, nearBleed.diameterPixels) /
        Math.min(farBleed.diameterPixels, nearBleed.diameterPixels),
    ).toBeGreaterThan(1.1);
    expect(
      Math.abs(farBleed.strokePixels - nearBleed.strokePixels) /
        deviceScaleFactor,
    ).toBeLessThanOrEqual(1);
    expect(farBleed.strokePixels / deviceScaleFactor).toBeGreaterThanOrEqual(1);
    expect(farBleed.strokePixels / deviceScaleFactor).toBeLessThanOrEqual(9);
    await context.close();
  }
});
