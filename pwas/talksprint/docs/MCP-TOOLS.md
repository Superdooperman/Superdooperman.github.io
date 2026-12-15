# MCP tools (placeholder spec — docs only)

Goal: let an external voice buddy (e.g. a Xiaozhi-style ESP32 assistant) quiz the learner on today's
words without touching the app. The MCP server reads a **TalkSprint progress export** (Settings → Export
progress → `talksprint-progress-YYYY-MM-DD.json`) plus the module JSON, and exposes three tools.
Nothing here is implemented in the PWA; this documents the contract.

## Data sources

- Export file: `{ app: "TalkSprint", format: 1, exportedAt, state }`
  - `state.langs.<code>.cards[sentenceId]` — ts-fsrs card JSON (`due`, `stability`, `difficulty`, `state`, …)
  - `state.langs.<code>.log[]` — review log `{id, rating(1-4), ts, elapsed}`
  - `state.langs.<code>.introduced[sentenceId]` — ms timestamp
- Module: `languages/<code>/sentences.json` (text, translation, romanization, audio paths)

## Tools

### `get_todays_words`
Input:
```json
{ "type": "object", "properties": {
  "lang": { "type": "string", "default": "ko" },
  "limit": { "type": "integer", "default": 10, "minimum": 1, "maximum": 50 },
  "include": { "type": "string", "enum": ["due", "new", "recent"], "default": "due" }
}}
```
Output:
```json
{ "type": "object", "properties": {
  "items": { "type": "array", "items": { "type": "object", "properties": {
    "id": {"type":"string"}, "text": {"type":"string"}, "translation": {"type":"string"},
    "romanization": {"type":"string"}, "due": {"type":"string","format":"date-time"}, "stability": {"type":"number"}
  }, "required": ["id","text","translation"] } },
  "asOf": { "type": "string", "format": "date-time" }
}}
```

### `start_quiz`
Input:
```json
{ "type": "object", "properties": {
  "ids": { "type": "array", "items": {"type":"string"} },
  "direction": { "type": "string", "enum": ["listen", "produce"], "default": "produce" }
}, "required": ["ids"] }
```
Output:
```json
{ "type": "object", "properties": {
  "quizId": {"type":"string"},
  "prompts": { "type": "array", "items": { "type": "object", "properties": {
    "id": {"type":"string"}, "say": {"type":"string", "description":"what the buddy speaks"},
    "expect": {"type":"string", "description":"target Korean text for transcript matching"}
  }}}
}}
```

### `log_result`
Input:
```json
{ "type": "object", "properties": {
  "quizId": {"type":"string"}, "id": {"type":"string"},
  "rating": { "type": "integer", "enum": [1,2,3,4], "description": "Again/Hard/Good/Easy" },
  "elapsedMs": {"type":"integer"}, "transcript": {"type":"string"}
}, "required": ["id","rating"] }
```
Output: `{ "ok": true, "queued": 1 }`

Results are appended to a sidecar file (`talksprint-external-log.json`, same `{id, rating, ts, elapsed}`
shape as the app's review log). A future app version can import that sidecar and replay the ratings through
ts-fsrs so external practice counts toward scheduling.

## Notes
- The buddy never needs the user's whole state — only due ids and text.
- Ratings should follow the app's rule of thumb: fast & correct → Good, slow → Hard, wrong → Again.

© 2026 Superdooperman
