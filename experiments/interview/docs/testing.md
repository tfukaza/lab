# Testing

This project uses mock-first tests. Default test commands must not call
Deepgram, OpenAI, or write a developer's real `.env` file.

## Commands

```bash
npm run check
npm run test:unit
npm run build
npm run test:e2e
npm run ci
```

`npm run test:unit` runs Vitest unit and API tests. `npm run test:e2e`
runs Playwright against a local preview server.

## Test Layers

- Unit tests cover pure diagram geometry, problem-context updates, audio WAV
  encoding, audible-signal checks, transcript merge behavior, and fallback
  word-level transcript timing.
- API tests import route handlers directly and mock upstream provider calls.
- E2E tests intercept local `/api/*` routes and verify full browser workflows
  without real microphone or provider credentials.
- SnapLine diagram E2E coverage starts and lands connections from the outer
  border band, checks exact shape-rim anchors, preserves a preview across an
  unrelated Svelte update, moves nodes, selects and flips edges, and exercises
  the node context menu.
- Diagram-interaction regression tests should verify click selection, double-click
  label editing, edge selection, one-second drag samples, and final drop updates.
- Transcript-correlation regression tests should verify that estimated or provider
  word timings align short spoken phrases with selected or dragged diagram items.
- Interviewer-question tests should cover both local obvious-question detection
  and the `/api/interviewer-question-detector` stage for short follow-ups that
  require prior conversation context.

## Fixtures And Mocks

Keep provider responses deterministic. OpenAI Responses API tests should cover
both `output_text` and nested `output[].content[].text` shapes when parser
coverage is added. Deepgram tests should use small JSON fixtures with
utterances, words, confidence, and chunk offsets.

## Live Smoke Tests

Live provider tests are optional and should use fixed WAV/session fixtures with
tolerances for transcription wording and timestamps. Do not include live tests in
default CI.
