# System Design Interview Trainer

Choose a system-design question, talk through your answer and sketch on the whiteboard. The interview ends when the timer runs out or you select **Finish**. Technical feedback and speech coaching are generated after the remaining audio has been transcribed.

## Local setup

Run the interview app and browser on the same macOS or Linux machine. Use Node.js 20.19 or later and a browser with microphone and AudioWorklet support, such as current Chrome or Chromium.

1. From the repository root, run `git submodule update --init SnapEngineJS` and `npm ci`.
2. Install [whisper.cpp](https://github.com/ggml-org/whisper.cpp). On macOS, use `brew install whisper-cpp`. On Linux, build it from the upstream instructions with a C++ compiler and CMake. Use a release that provides `whisper-cli` (verified with v1.8.2).
3. Download an English [Whisper model](https://huggingface.co/ggerganov/whisper.cpp/tree/main). Start with `ggml-base.en.bin` for regular practice or `ggml-tiny.en.bin` for slower CPUs. From a whisper.cpp checkout, run `bash models/download-ggml-model.sh base.en` to download the base model.
4. Copy `experiments/interview/.env.example` to `experiments/interview/.env`. Set `WHISPER_CPP_MODEL` to the absolute path of the model. If `whisper-cli` is outside your PATH, set `WHISPER_CPP_BIN` to its absolute path. Set `OPENAI_API_KEY` for grading, or enter it on the app's **Setup** screen.
5. From the repository root, run `npm run dev:interview` and open <http://127.0.0.1:5175/experiments/interview/>. Run **Mic & whiteboard check** first. The setup check runs entirely locally.

The app sends microphone chunks to its local Node process, which runs whisper.cpp against a temporary WAV and deletes the temporary files after each chunk. Once the model is downloaded, speech recognition needs no internet connection or API key. For interview feedback, OpenAI receives the transcript, the prompt, and diagram information after the session. Run the app on loopback to keep the audio on your machine.

## Review and troubleshooting

- Open **Transcript** during the interview to see recognized speech. **Debug** shows the most recent chunk times and errors. If permission is denied, allow microphone access in the browser and start again.
- Speak at a normal volume. Recognition quality and processing time depend on the microphone, model, and CPU. Finish waits for queued chunks and reports any transcription failures in the review. You can download the recording or export the session from the review.
- Speech and whiteboard actions share a session-relative clock. Whisper supplies speech segment timestamps. Exported correlations show named components and nearby diagram actions. Treat timing-only matches as hints, particularly when several components are being edited.
- The session JSON includes the transcript, diagram, action history, snapshots, and review results. Audio stays in the current tab's memory until you download it or leave the session.

See [Testing](docs/testing.md) for automated and manual verification.

## System-design board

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
