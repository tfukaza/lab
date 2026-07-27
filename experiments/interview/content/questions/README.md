# Question Format

Each interview question lives in its own directory:

```text
content/questions/<category>/level-<number>-<slug>/question.json
```

Example:

```text
content/questions/system-design/level-01-url-shortener/question.json
```

The app reads every `question.json` under `content/questions` through `/api/questions` and sorts levels by `level`.

## Required Fields

```json
{
  "id": "sd-001",
  "level": 1,
  "slug": "url-shortener",
  "title": "URL Shortener",
  "category": "system-design",
  "difficulty": "beginner",
  "durationMinutes": 35,
  "prompt": "Design a URL shortening service for 100M monthly active users.",
  "requirements": [],
  "referenceAnswer": {},
  "criteria": {},
  "scoringRubric": []
}
```

### Top-Level Metadata

- `id`: Stable unique ID. Use a prefix by category, such as `sd-001`.
- `level`: Numeric level shown in the level selector.
- `slug`: URL/file-safe short name.
- `title`: Human-readable name.
- `category`: Currently `system-design` or `coding`.
- `difficulty`: `beginner`, `intermediate`, or `advanced`.
- `durationMinutes`: Suggested interview length.
- `prompt`: The exact prompt shown to the candidate.

### Requirements

`requirements` is a list of functional and non-functional requirements the candidate should discover or address.

Good requirements include:

- user-facing behavior
- scale assumptions
- latency or availability expectations
- edge cases
- security, abuse, or privacy concerns

### Reference Answer

`referenceAnswer` describes what a strong answer should contain. It is not meant to be displayed verbatim to the candidate during the interview.

Required:

- `overview`: Short summary of the target design.
- `architecture`: Main components and data flow.
- `tradeoffs`: Important decisions and alternatives.

Optional but recommended for system design:

- `dataModel`
- `apiDesign`
- `scaling`
- `reliability`

### Criteria

`criteria.goodAnswer` lists signals of a strong answer.

`criteria.badAnswer` lists warning signs, missing concepts, or common failure modes.

These should be concrete enough that an AI reviewer can compare the transcript and diagram against them.

### Scoring Rubric

`scoringRubric` is a weighted list of evaluation areas:

```json
{
  "name": "Architecture",
  "weight": 30,
  "expectations": ["API tier", "metadata store", "cache", "async analytics"]
}
```

The weights should add up to `100`.

## Validation

Run the app checks and unit tests after adding or editing questions:

```bash
npm run check
npm run test:unit
```

Question files should remain deterministic JSON fixtures. Do not include API
keys or session-specific AI interviewer clarifications in the question bank;
clarifications are stored in exported session packages only.

## Minimal New Question Checklist

- The prompt is specific and bounded.
- Requirements include both product behavior and backend constraints.
- The reference answer names concrete components.
- Good and bad answer criteria are behavioral, not vague.
- The rubric weights add up to `100`.
- The level number is unique within its category.
