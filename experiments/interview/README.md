# Interview Prep

Interview Prep is a local SvelteKit app for practicing backend system design interviews with a whiteboard, microphone transcription, session capture, and AI review.

The current app lets you:

- Pick a prepared system-design question from `content/questions`.
- Draw an architecture diagram with nodes and editable edges.
- Record timestamped transcripts through Deepgram.
- Save and export a session package with the final graph, snapshots, actions, mouse samples, and transcript entries.
- Ask OpenAI to review an interview or test session, including separate speech coaching for interview communication.

## Project Structure

```text
src/routes/+page.svelte              Main app UI and interview workflow
src/routes/api/questions/+server.ts  Loads question JSON from content/questions
src/routes/api/settings/+server.ts   Reads/writes local .env settings
src/routes/api/transcribe/+server.ts Sends audio chunks to Deepgram
src/routes/api/grade/+server.ts      Sends interview sessions to OpenAI
src/routes/api/speech-review/+server.ts
                                     Reviews transcript clarity, pacing, fillers, and speech drills
src/routes/api/test-assessment/+server.ts
                                     Sends test-mode sessions to OpenAI
src/lib/interview.ts                 Shared app types and starter diagram data
content/questions/                   Prepared interview question bank
```

## Prerequisites

- Node.js `20.19.0` or newer, or Node.js `22.12.0` or newer.
- npm.
- A modern browser with microphone support if you want live transcription.

## Setup

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.example .env
```

Fill in `.env` directly, or start the app and use the Settings screen. The Settings screen writes values back to the local `.env` file.

```bash
DEEPGRAM_API_KEY=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5-mini
```

Run the development server:

```bash
npm run dev
```

Open the local Vite URL, usually:

```text
http://127.0.0.1:5173/
```

## API Keys

`DEEPGRAM_API_KEY` is used by `src/routes/api/transcribe/+server.ts` to transcribe microphone audio. Without it, the app still runs, but live transcript capture is disabled. You can still add debug transcript text manually from the transcript debug panel.

`OPENAI_API_KEY` is used by `src/routes/api/grade/+server.ts`, `src/routes/api/speech-review/+server.ts`, and `src/routes/api/test-assessment/+server.ts` to review saved session data. Without it, the app still runs, but AI grading, speech coaching, and test review are unavailable.

`OPENAI_MODEL` is optional. If it is not set, the server routes default to `gpt-5-mini`.

The keys stay server-side. Browser code calls local SvelteKit API routes, and those routes read the secrets from `.env`.

## Running Your Interview Prep AI

1. Start the dev server with `npm run dev`.
2. Open the app in your browser.
3. Use Settings to confirm Deepgram and OpenAI are configured.
4. Choose Test mode to verify the whiteboard, microphone, transcript, action capture, and AI test review.
5. Choose a prepared level from the menu to start a real practice interview.
6. Draw your design, explain it out loud, then press Finish.
7. Export the session JSON if you want to keep the full transcript, diagram, action log, snapshots, and review result.

The app also saves the latest draft in browser `localStorage`.

## Testing

Default tests are mock-first and do not require real Deepgram or OpenAI keys.

```bash
npm run check
npm run test:unit
npm run build
npm run test:e2e
```

`npm run ci` runs the full local verification chain. See `docs/testing.md` for
fixture, mock, and optional live-provider smoke test guidance.

The diagramming implementation is shared from the chart-test-derived board in
`src/lib/diagram`. The interview app uses that board and adds session logging,
snapshots, transcripts, AI interviewer context, export, and review.

The board is rendered with the workspace's SnapLine packages. Each shape owns
one virtual border connector whose custom surface strategy handles box and
ellipse hit testing and projects line anchors to the exact rim. Svelte remains
authoritative for `nodes` and `edges`; SnapLine lines retain only the matching
edge ID as an opaque payload, so labels, styles, persistence, duplicate edges,
and direction changes stay in application state.

### System-design board

The component palette contains interview-oriented actors, delivery components,
compute, storage, and messaging primitives, plus frames, notes, and text. Nodes
persist a semantic `kind`; their visual geometry and system-design role come
from `src/lib/diagram/catalog.ts`. The one-way normalizers in
`src/lib/diagram/document.ts` are the only boundary for importing older saved
sessions.

- Drag any node rim to another rim to create an edge.
- Drag the background to marquee-select. Shift adds and Cmd/Ctrl toggles.
- Drag selected nodes together; alignment and distribution controls appear for
  multi-selection.
- Wheel pans. Cmd/Ctrl-wheel and pinch zoom from 20% to 250%. Hold Space and
  drag, or middle-drag, to pan.
- Cmd/Ctrl-C, V, D, Z, and Shift-Z copy, paste, duplicate, undo, and redo.
- Delete removes selected nodes and their incident edges atomically.
- Arrow keys nudge by one unit; Shift-arrow nudges by ten.
- Enter or F2 edits the selected label. `F` fits the diagram and `0` resets the
  camera.

## Adding Questions

Each question lives in its own directory:

```text
content/questions/<category>/level-<number>-<slug>/question.json
```

Example:

```text
content/questions/system-design/level-04-notification-platform/question.json
```

The `/api/questions` route reads every `question.json` under `content/questions` and sorts the results by `level`. Restart the dev server or refresh the browser after adding or editing question files.

### Question JSON Shape

Use this as a starting point:

```json
{
  "id": "sd-004",
  "level": 4,
  "slug": "notification-platform",
  "title": "Notification Platform",
  "category": "system-design",
  "difficulty": "intermediate",
  "durationMinutes": 45,
  "prompt": "Design a notification delivery platform for email, push, and SMS.",
  "requirements": [
    "Send notifications through email, push, and SMS channels.",
    "Support user preferences and unsubscribe rules.",
    "Handle retries, provider failures, and duplicate prevention.",
    "Track delivery status and basic analytics."
  ],
  "referenceAnswer": {
    "overview": "A strong design separates notification creation from provider delivery, uses queues for fanout and retries, and records delivery state for observability.",
    "architecture": [
      "Clients or backend services call a notification API.",
      "The API validates templates, recipients, preferences, and idempotency keys.",
      "Messages are written to durable queues by channel or priority.",
      "Workers deliver through email, push, and SMS providers.",
      "A status store tracks queued, sent, failed, retried, and suppressed notifications."
    ],
    "dataModel": [
      "notification_id",
      "recipient_id",
      "channel",
      "template_id",
      "payload",
      "status",
      "idempotency_key",
      "created_at",
      "updated_at"
    ],
    "apiDesign": [
      "POST /notifications creates a notification request.",
      "GET /notifications/{id} returns delivery status.",
      "POST /preferences updates channel preferences."
    ],
    "scaling": [
      "Partition queues by channel, tenant, or priority.",
      "Scale workers independently for each provider.",
      "Use rate limits to respect provider quotas."
    ],
    "reliability": [
      "Retry transient provider errors with backoff.",
      "Use dead-letter queues for poison messages.",
      "Use idempotency keys to prevent duplicate sends."
    ],
    "tradeoffs": [
      "Immediate delivery is simpler for low volume but couples request latency to providers.",
      "Queued delivery adds operational complexity but improves reliability and scaling.",
      "Exactly-once delivery is hard; practical systems usually combine idempotency and at-least-once processing."
    ]
  },
  "criteria": {
    "goodAnswer": [
      "Clarifies channels, volume, latency, and delivery guarantees.",
      "Uses durable queues between request intake and provider workers.",
      "Discusses retries, idempotency, dead-letter queues, and provider rate limits.",
      "Models user preferences and suppression rules.",
      "Explains observability for delivery status and failures."
    ],
    "badAnswer": [
      "Calls external providers synchronously from the request path only.",
      "Does not handle duplicate sends or retry behavior.",
      "Ignores unsubscribe and channel preference requirements.",
      "Uses one worker path without channel-specific scaling or provider limits.",
      "Does not describe delivery state or failure visibility."
    ]
  },
  "scoringRubric": [
    {
      "name": "Requirements",
      "weight": 20,
      "expectations": ["channels", "preferences", "latency", "delivery guarantees"]
    },
    {
      "name": "Architecture",
      "weight": 30,
      "expectations": ["API", "queues", "workers", "provider adapters", "status store"]
    },
    {
      "name": "Reliability",
      "weight": 25,
      "expectations": ["retries", "dead-letter queues", "idempotency", "rate limits"]
    },
    {
      "name": "Scalability",
      "weight": 15,
      "expectations": ["partitioning", "worker autoscaling", "provider quotas"]
    },
    {
      "name": "Communication",
      "weight": 10,
      "expectations": ["clear diagram", "explicit tradeoffs", "diagram matches speech"]
    }
  ]
}
```

### Field Rules

- `id`: Stable unique ID. Use a category prefix such as `sd-004`.
- `level`: Numeric level shown in the level picker. Keep it unique within a category.
- `slug`: File-safe short name for the question directory.
- `title`: Human-readable title shown in the menu.
- `category`: Currently `system-design` or `coding`.
- `difficulty`: `beginner`, `intermediate`, or `advanced`.
- `durationMinutes`: Suggested interview length. The app uses this for the timer.
- `prompt`: The exact prompt shown to the candidate.
- `requirements`: Functional and non-functional requirements the candidate should discover or address.
- `referenceAnswer.overview`: Short description of the target design.
- `referenceAnswer.architecture`: Main components and data flow expected in a strong answer.
- `referenceAnswer.tradeoffs`: Important design choices and alternatives.
- `referenceAnswer.dataModel`, `apiDesign`, `scaling`, and `reliability`: Optional but recommended for system design questions.
- `criteria.goodAnswer`: Concrete signals of a strong answer.
- `criteria.badAnswer`: Concrete warning signs or missing concepts.
- `scoringRubric`: Weighted evaluation areas. Weights should add up to `100`.

The app currently uses the question `prompt`, `title`, `level`, `difficulty`, and `durationMinutes` in the UI. The rest of the JSON is the question spec that keeps each level well-defined for maintainers and reviewers.

## Question Authoring Checklist

- The prompt is specific and bounded.
- Requirements include product behavior and backend constraints.
- The reference answer names concrete components and data flow.
- Good and bad answer criteria are behavioral, not vague.
- The rubric weights add up to `100`.
- The level number is unique within its category.
- The JSON parses successfully. A malformed `question.json` can break `/api/questions`.

## Verification

Run the Svelte and TypeScript checks:

```bash
npm run check
```

Create a production build:

```bash
npm run build
```
