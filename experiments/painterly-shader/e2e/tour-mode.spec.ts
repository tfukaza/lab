import { expect, test } from '@playwright/test';

test('tour advances through authored chapters and returns to the untouched lab', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(lab).toHaveAttribute('data-showcase-objects-visible', 'false');
  await expect(lab).toHaveAttribute('data-interaction-sphere-visible', 'false');

  const storageBefore = await page.evaluate(() => JSON.stringify(localStorage));
  await page.getByRole('button', { name: 'Start Illustration Meadow tour' }).click();
  await expect(lab).toHaveAttribute('data-tour-active', 'true');
  await expect(lab).toHaveAttribute('data-tour-chapter', 'field');
  await expect(lab).toHaveAttribute('data-tour-sound-enabled', 'false');
  await expect(lab).toHaveAttribute('data-audio-status', 'muted');
  await expect(page.getByRole('button', { name: 'End Tour' }).first()).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'How we painted a meadow' }),
  ).toHaveCount(0);
  await expect(page.getByText('01 Foundation', { exact: true })).toBeVisible();
  await expect(
    page.getByText('We first start with a very basic green plate.'),
  ).toBeVisible();
  await expect(page.locator('.tour-chapter-card h2')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Node graph' })).toBeHidden();

  const canvas = page.locator('canvas[aria-label="Rendered terrain preview"]');
  const canvasBounds = await canvas.boundingBox();
  expect(canvasBounds).not.toBeNull();
  await page.mouse.move(canvasBounds!.x + 120, canvasBounds!.y + canvasBounds!.height / 2);
  await page.mouse.wheel(0, canvasBounds!.height * 0.7);
  await expect(lab).toHaveAttribute('data-tour-chapter', 'silhouette');
  await expect(
    page.locator('.tour-chapter.active .tour-chapter-card'),
  ).toHaveCSS('opacity', '1');
  await expect(page.locator('.tour-transition-veil')).toHaveCount(0);
  await expect.poll(async () => Number(await lab.getAttribute('data-tour-progress'))).toBeGreaterThan(0.5);
  await page.mouse.wheel(0, -canvasBounds!.height * 0.7);
  await expect(lab).toHaveAttribute('data-tour-chapter', 'field');

  await page.waitForTimeout(1_100);
  const preparedBladeRebuilds = Number(await lab.getAttribute('data-blade-rebuilds'));
  const preparedShrubRebuilds = Number(await lab.getAttribute('data-shrub-rebuilds'));

  await page.getByRole('button', { name: 'Go to Grass' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'grass');
  await expect.poll(async () => Number(await lab.getAttribute('data-blade-instances'))).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Go to Cover it with billboards' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'billboards');
  await expect.poll(async () => Number(await lab.getAttribute('data-shrub-visible-card-count'))).toBeGreaterThan(0);
  await expect.poll(async () => Number(await lab.getAttribute('data-shrub-visible-leaf-count'))).toBe(0);

  await page.getByRole('button', { name: 'Go to Add highlight leaves' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'leaves');
  await expect.poll(async () => Number(await lab.getAttribute('data-shrub-visible-leaf-count'))).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Go to Let the system breathe' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'breathe');
  await expect(lab).toHaveAttribute('data-tour-sound-enabled', 'false');
  await expect(lab).toHaveAttribute('data-audio-status', 'muted');
  await page.getByRole('button', { name: 'Go to Add chill ambience sound effects' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'ambience');
  await expect(lab).toHaveAttribute('data-tour-sound-enabled', 'true');
  await expect(lab).toHaveAttribute('data-tour-music-enabled', 'false');
  await page.getByRole('button', { name: 'Go to Cue vibey music' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'music');
  await expect(lab).toHaveAttribute('data-tour-music-enabled', 'true');
  await expect(page.locator('.tour-background-music iframe')).toHaveCount(1);
  await expect(page.locator('.tour-background-music iframe')).toHaveAttribute('src', /enablejsapi=1/);
  await expect(page.getByRole('button', { name: 'Play music' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Go to Roll the credits' }).click();
  await expect(lab).toHaveAttribute('data-tour-chapter', 'credits-intro');
  await expect(page.locator('.tour-chapter.active .tour-chapter-card')).toBeVisible();
  await expect(page.locator('.tour-chapter.active .tour-kicker')).toHaveText('15 Roll the credits');
  await page.locator('.tour-story').evaluate((element) => {
    element.scrollTo({
      top: element.scrollTop + element.clientHeight,
      behavior: 'auto',
    });
  });
  await expect(lab).toHaveAttribute('data-tour-chapter', 'credits');
  await expect(page.getByLabel('Credits', { exact: true })).toBeVisible();
  await expect(page.locator('.tour-chapter.active .tour-chapter-card')).toHaveCount(0);
  await expect(page.locator('.tour-credits-overlay')).toBeVisible();
  await expect(page.locator('.tour-final-exit')).toBeAttached();
  await expect(page.getByText('Created by Tomoki Fukazawa')).toBeAttached();
  await expect(page.getByRole('link', { name: /UI powered by SnapEngineJS/i })).toHaveAttribute(
    'href',
    'https://snapengine.dev',
  );
  await expect.poll(async () => Number(await lab.getAttribute('data-shrub-instances'))).toBeGreaterThan(0);
  await page.waitForTimeout(1_100);
  await expect(lab).toHaveAttribute('data-blade-rebuilds', String(preparedBladeRebuilds));
  await expect(lab).toHaveAttribute('data-shrub-rebuilds', String(preparedShrubRebuilds));

  await page.keyboard.press('Escape');
  await expect(lab).toHaveAttribute('data-tour-active', 'false');
  await expect(page.getByRole('region', { name: 'Node graph' })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(storageBefore);
});
