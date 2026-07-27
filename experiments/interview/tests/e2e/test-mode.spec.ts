import { expect, test } from '@playwright/test';

test('test mode supports drawing, transcript debug, interviewer, and mocked review', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  let interviewerRequestCount = 0;

  await page.route('**/api/settings', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: { deepgramConfigured: false, openaiConfigured: true, openaiModel: 'gpt-5-mini' }
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/interviewer', async (route) => {
    interviewerRequestCount += 1;
    expect(route.request().postDataJSON()).toMatchObject({ persona: 'strict' });
    await route.fulfill({
      json: {
        reply: 'Assume the service should optimize for low read latency.',
        contextUpdates: [{ text: 'Assume low read latency is a priority.', source: 'ai-assumption' }],
        followUpQuestion: ''
      }
    });
  });

  await page.route('**/api/interviewer-question-detector', async (route) => {
    await route.fulfill({
      json: {
        readiness: 'not_question',
        shouldAsk: false,
        question: '',
        sourceTranscriptIds: [],
        confidence: 0,
        reason: 'E2E uses local question detection.'
      }
    });
  });

  await page.route('**/api/test-assessment', async (route) => {
    await route.fulfill({
      json: {
        summary: 'The user drew an API box and described a low-latency read path.',
        timeline: ['The user started the test.', 'The user added diagram content.'],
        diagramUnderstanding: ['A box was added to the board.'],
        transcriptUnderstanding: ['The transcript mentions an API and cache.'],
        correlations: ['The transcript and diagram both reference backend components.'],
        gaps: []
      }
    });
  });

  await page.goto('./');
  await page.getByLabel('Interviewer persona').selectOption('strict');
  await page.getByRole('button', { name: /run setup test/i }).click();
  await page.getByRole('heading', { name: 'Test mode' }).waitFor();
  await page.getByRole('button', { name: /start setup test/i }).click();
  await expect(page.getByRole('button', { name: /^open interviewer$/i })).toContainText('Voice capture off');

  await page.getByRole('button', { name: /box/i }).click();
  await page.locator('.chart-node-label').last().dblclick();
  await page.getByLabel('Node label').last().fill('API');

  await page.getByRole('button', { name: /open transcript/i }).click();
  await page.getByRole('button', { name: /debug/i }).click();
  await page.getByPlaceholder('Debug transcript, no microphone needed').fill('Can you clarify what should I optimize for?');
  await page.getByRole('button', { name: /add fake transcript/i }).click();
  const highlightedQuestion = page.locator('.transcript-list .interviewer-question');
  await expect(highlightedQuestion).toContainText('Can you clarify');
  await expect(highlightedQuestion).toContainText('AI answered');

  await page.getByRole('button', { name: /close transcript/i }).click();
  await expect(page.locator('.ai-answer-bubble')).toContainText('Assume the service should optimize');
  expect(interviewerRequestCount).toBe(1);
  await page.getByRole('button', { name: /end test/i }).click();
  await expect(page.getByRole('heading', { name: /what happened/i })).toBeVisible();
  await expect(page.getByText(/low-latency read path/i)).toBeVisible();
});
