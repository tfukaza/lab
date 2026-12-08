import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { InterviewPackage } from '../../src/lib/interview';

async function useMicrophoneFixture(page: Page, denied = false) {
  await page.addInitScript((deny) => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (deny) throw new DOMException('Denied', 'NotAllowedError');
      const audio = new AudioContext();
      await audio.resume();
      const destination = audio.createMediaStreamDestination();
      const oscillator = audio.createOscillator();
      oscillator.connect(destination);
      oscillator.start();
      return destination.stream;
    };
  }, denied);
  await page.route('**/api/settings', (route) => route.fulfill({
    json: { transcriptionReady: true, transcriptionMessage: 'Local Whisper is ready.', openaiConfigured: true }
  }));
}

test('setup test correlates speech with an edit and reviews it locally', async ({ page }) => {
  await useMicrophoneFixture(page);
  const aiRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/(grade|speech-review|interviewer|test-assessment)/.test(request.url())) {
      aiRequests.push(request.url());
    }
  });

  await page.route('**/api/transcribe', async (route) => {
    expect(route.request().headers()['content-type']).toBe('audio/wav');
    const audio = route.request().postDataBuffer()!;
    expect(audio.toString('ascii', 0, 4)).toBe('RIFF');
    expect(audio.readUInt32LE(24)).toBe(16_000);
    const endMs = Math.min(700, Math.floor((audio.length - 44) / 32));
    await route.fulfill({
      json: { segments: [{ text: 'The cache stores popular links.', startMs: 0, endMs }] }
    });
  });

  await page.goto('./');
  await page.getByRole('button', { name: 'Run setup test' }).click();
  await page.getByRole('button', { name: 'Start setup test' }).click();
  await expect(page.getByText('Recording locally')).toBeVisible();
  await page.getByRole('button', { name: 'Service', exact: true }).click();
  await page.getByLabel('Node label').fill('Cache');
  await page.getByLabel('Node label').press('Enter');
  await expect(page.getByText('04:59', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'End test' }).click();

  await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible();
  await expect(page.getByRole('list').filter({ hasText: 'The cache stores popular links.' }).first()).toBeVisible();
  await expect(page.getByText(/Mention near node updated \(label\): Cache/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download audio' })).toBeVisible();
  await page.keyboard.press('Delete');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export session', exact: true }).click()
  ]);
  const session: InterviewPackage = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(session.finalNodes).toMatchObject([{ label: 'Cache' }]);
  expect(session.correlationTimeline.find(({ kind }) => kind === 'correlation')?.relatedNodeIds)
    .toEqual([session.finalNodes[0].id]);
  expect(aiRequests).toEqual([]);
});

test('timer ends the interview and grading waits for the final transcript', async ({ page }) => {
  await useMicrophoneFixture(page);
  await page.route('**/api/questions', async (route) => {
    const response = await route.fetch();
    const { questions } = await response.json();
    await route.fulfill({ json: { questions: [{ ...questions[0], durationMinutes: 0.05 }] } });
  });
  let releaseFinalChunk!: () => void;
  const finalChunk = new Promise<void>((resolve) => { releaseFinalChunk = resolve; });
  await page.route('**/api/transcribe', async (route) => {
    await finalChunk;
    const samples = (route.request().postDataBuffer()!.length - 44) / 2;
    const segments = samples >= 16_000
      ? [{ text: 'I would cache popular links.', startMs: 100, endMs: 900 }]
      : [];
    await route.fulfill({ json: { segments } });
  });

  const individualReviews: InterviewPackage[] = [];
  await page.route('**/api/grade', async (route) => {
    individualReviews.push(route.request().postDataJSON());
    await route.fulfill({
      json: { overallScore: 80, strengths: ['Clear cache strategy'], gaps: [], suggestedDrills: [] }
    });
  });
  await page.route('**/api/speech-review', async (route) => {
    individualReviews.push(route.request().postDataJSON());
    await route.fulfill({ json: { configured: false, message: 'Coaching disabled in test.' } });
  });
  try {
    await page.goto('./');
    await page.getByRole('button', { name: 'Start Level 1' }).click();
    await page.getByRole('button', { name: 'Start Level 1' }).click();
    await expect(page.getByText('Recording locally')).toBeVisible();
    expect(individualReviews).toHaveLength(0);

    await expect(page.getByRole('heading', { name: 'Finalizing local transcript' })).toBeVisible();
    expect(individualReviews).toHaveLength(0);
    releaseFinalChunk();
    await expect(page.getByText('Clear cache strategy')).toBeVisible();
    expect(individualReviews).toHaveLength(2);
    for (const review of individualReviews) {
      expect(review.transcripts).toMatchObject([{ text: 'I would cache popular links.', source: 'whisper' }]);
      expect(new Date(review.endedAt!).getTime() - new Date(review.startedAt!).getTime()).toBe(3000);
    }
  } finally {
    releaseFinalChunk();
  }
});

test('a denied microphone leaves the timer stopped and allows another attempt', async ({ page }) => {
  await useMicrophoneFixture(page, true);
  await page.goto('./');
  await page.getByRole('button', { name: 'Run setup test' }).click();
  const start = page.getByRole('button', { name: 'Start setup test' });
  await start.click();
  await expect(page.getByText(/Microphone permission was denied/)).toBeVisible();
  await expect(start).toBeEnabled();
  await expect(page.getByRole('button', { name: 'End test' })).toBeDisabled();
});
