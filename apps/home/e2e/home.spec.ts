import { expect, test } from '@playwright/test';

test('Exist Lab catalogs its experiments and opens Painterly Shader', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Exist Lab' })).toBeAttached();
  await expect(page.locator('.hero .wordmark')).toHaveText('Exist.Lab');
  await expect(
    page.getByText('Tomoki’s assortment of fun web experiments'),
  ).toBeVisible();

  const card = page.getByRole('link', { name: 'Open Painterly Shader' });
  await expect(card).toHaveAttribute('href', '/experiments/painterly-shader/');
  await expect(card.locator('img')).toHaveJSProperty('complete', true);
  await expect(
    page.getByText('How do you render objects as if they were painted by hand?'),
  ).toBeVisible();

  const interviewCard = page.getByRole('link', { name: 'Open Agentic Interview' });
  await expect(interviewCard).toHaveAttribute('href', '/experiments/interview/');
  await expect(interviewCard.locator('img')).toHaveJSProperty('complete', true);
  await page.screenshot({
    path: testInfo.outputPath('exist-lab-home.png'),
    fullPage: true,
  });

  await card.click();
  await expect(page).toHaveURL(/\/experiments\/painterly-shader\/$/);
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveText(/Loading\.{1,3}/);
  const welcome = page.getByRole('dialog', { name: 'Welcome to painterly shader' });
  await expect(welcome).toContainText('painterly shader', { timeout: 120_000 });
  await expect(welcome).not.toContainText(
    'How do you render objects as if they were painted by hand?',
  );
  const takeTour = welcome.getByRole('button', { name: 'Take a Tour' });
  await expect(takeTour).toBeEnabled();
  await takeTour.click();
  await expect(welcome).toBeHidden();
  const painterlyShader = page.locator('.painterly-shader');
  await expect(painterlyShader).toBeVisible();
  await expect(painterlyShader).toHaveAttribute('data-app-mode', 'public');
  await expect(painterlyShader).toHaveAttribute('data-entry-phase', 'tour');
  await expect(painterlyShader).toHaveAttribute('data-tour-active', 'true');
  await expect(painterlyShader).toHaveAttribute('data-ready', 'true', {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});
