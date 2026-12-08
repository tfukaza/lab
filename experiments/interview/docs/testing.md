# Interview tests

From the repository root:

```sh
npm run check --workspace @exist-lab/interview
npm run test:unit --workspace @exist-lab/interview
npx playwright install chromium
npm run test:e2e:interview
```

Playwright runs Chromium against a production preview. The interview tests inject microphone audio and control the transcription and grading responses so they can assert request timing and correlation evidence without an API key or downloaded model.

To test the native engine, follow the [local setup](../README.md) and use **Mic & whiteboard check** in Chrome. Label a box “Cache” while saying “The cache stores popular links.” End the test immediately after a second sentence. Confirm both sentences appear, the cache is shown in the correlations, and the exported transcript starts and ends within the session. Download the WAV and confirm its tail includes the second sentence. Then run a question and finish to see technical and communication feedback with an OpenAI key configured.
