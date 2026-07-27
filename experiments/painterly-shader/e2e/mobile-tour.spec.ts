import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('public tour fits and advances at a phone viewport', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');

  const lab = page.locator('.painterly-shader');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });

  const title = page.getByRole('heading', { name: 'painterly shader' });
  await expect(title).toBeVisible();
  const titleBounds = await title.boundingBox();
  expect(titleBounds).not.toBeNull();
  expect(titleBounds!.x).toBeGreaterThanOrEqual(0);
  expect(titleBounds!.x + titleBounds!.width).toBeLessThanOrEqual(390);

  await page.getByRole('button', { name: 'Take a Tour' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Welcome to painterly shader' }),
  ).toBeHidden();
  await expect(lab).toHaveAttribute('data-tour-active', 'true');
  await expect(lab).toHaveAttribute('data-tour-chapter', 'field');

  const activeCard = page.locator('.tour-chapter.active .tour-chapter-card');
  const cardBounds = await activeCard.boundingBox();
  expect(cardBounds).not.toBeNull();
  expect(cardBounds!.x).toBeGreaterThanOrEqual(0);
  expect(cardBounds!.x + cardBounds!.width).toBeLessThanOrEqual(390);
  expect(cardBounds!.y + cardBounds!.height).toBeLessThanOrEqual(844);

  const storyBounds = await page.locator('.tour-story').boundingBox();
  expect(storyBounds).not.toBeNull();
  await page.mouse.move(
    storyBounds!.x + storyBounds!.width / 2,
    storyBounds!.y + storyBounds!.height / 2,
  );
  await page.mouse.wheel(0, storyBounds!.height);
  await expect(lab).toHaveAttribute('data-tour-chapter', 'silhouette');
  await expect(page.getByRole('button', { name: 'End Tour' })).toBeVisible();
});
