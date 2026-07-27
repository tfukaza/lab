import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('Exist Lab stays usable at a phone viewport', async ({ page }) => {
  await page.goto('/');

  const layout = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const boxes = [...document.querySelectorAll<HTMLElement>('.hero-copy, .experiment, footer')]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      });
    return {
      viewportWidth,
      scrollWidth: document.documentElement.scrollWidth,
      boxes,
    };
  });

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth);
  for (const box of layout.boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(layout.viewportWidth);
  }

  await expect(page.getByRole('link', { name: 'Open Painterly Shader' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Agentic Interview' })).toHaveCount(0);
  await expect(
    page.getByRole('img', { name: 'Agentic Interview is coming soon' }),
  ).toContainText('Coming Soon');
});
