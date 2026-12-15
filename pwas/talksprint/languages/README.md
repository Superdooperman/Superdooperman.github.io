# Authoring a TalkSprint language module

TalkSprint's core is language-agnostic. A language is a folder of JSON + audio under `languages/<code>/`,
registered in `languages/index.json`. No code changes are needed to add one.

## 1. Register it

```json
{"code":"es","name":"Spanish","endonym":"Español","flag":"🇪🇸","status":"ready","path":"languages/es/"}
```

`status: "soon"` shows the language as "Coming soon" on onboarding. All paths are **relative** — the app
must work when served from any subfolder.

## 2. Files in the module folder

| File | Purpose |
|---|---|
| `module.json` | Language metadata, TTS voices, units, 60-day path milestones, session sizes, file map |
| `script.json` | Optional script trainer (lessons + items: glyph, rr, mnemonic, `parts` for build-a-block, `kind: "word"` for reading practice) |
| `sentences.json` | The deck. One sentence = one FSRS card. `text`, `translation`, `romanization`, `register`, `unit`, `grammarIds`, `audio:{voiceKey:path}` |
| `phonology.json` | `minimalSets` (multi-voice perception drills), `soundChangeRules`, `classLabels` |
| `grammar.json` | Short pattern notes (`pattern`, `explanation`, `exampleIds`) shown inline when new items are introduced |
| `register.json` | Speech levels: `mode` = `produce` / `chunks` / `recognize` (recognize-only items are only ever shown in listen mode) |
| `scenarios.json` | Branching role-plays: `nodes{ say, expression, choices[{text, ok, next, feedback}] , end }` |
| `listening.json` | Graded passages: `lines[{speakerId, text, translation, audio}]`, `questions[{q, options, answer}]` |
| `speakers.json` | Built-in partners (images per expression at 192/512 px) + `creator.manifest` for the photo library |

Every file is optional: the app degrades gracefully while content is missing, and features unlock as files appear.

### Milestone `requires` semantics
- `script: true` — all script lessons complete
- `units: ["u03"]` — every sentence of those units introduced **and** every scenario of those units passed
- `chunks: 100` — number of introduced sentence cards
- `scenariosAll: true` — every scenario passed

Unknown keys are ignored, so you can add metadata freely.

## 3. Audio

Audio values are either a path string or an object keyed by voice (`{"sunhi": "audio/sunhi/x.mp3"}`); the app
plays the preferred/first available file and falls back to the browser's `speechSynthesis` with
`tts.fallbackLocale` if a file is missing.

The Korean audio in this repository is **Microsoft Edge neural TTS output generated with
[edge-tts](https://github.com/rany2/edge-tts), for personal use** (voices: SunHi, InJoon, Hyunsu).
Check the terms of whatever TTS you use before publishing a module publicly.

Tips: keep files short mono MP3 (~48–64 kbps), one file per sentence per voice, and name files by id so
they are easy to regenerate. Two or more voices per sentence make the minimal-pair and review audio
"high-variability", which measurably helps perception.

## 4. Checklist

- [ ] every `audio` path exists
- [ ] sentence ids are stable (progress is keyed by id — never renumber after release)
- [ ] scenario `next` ids exist; every path reaches an `end` node
- [ ] listening `answer` indexes are in range
- [ ] run `npm test` from the project root

© 2026 Superdooperman

## Extra fields used by the Korean module

- recognizeOnly: true on a sentence = a line you will mostly hear (staff phrases like 어서 오세요). It is only reviewed in listen mode, like 반말 lines.
- pron = the spoken form when it differs from the spelling (작년 -> 장년); romanization is Revised Romanization of the spoken form, word by word.
- Creator photo library: speakers/gen/index.json is generated from the art folder's gen/manifest.json. The tint map lists per-outfit tint rules (mode light / midgray, null = no tint) so only the outer garment is recoloured.

## Rebuilding the Korean content

Source data and scripts live in tools/content/ at the project root (not deployed):
data_sentences.py, data_dialogs.py, data_script.py -> build.py writes every JSON file here;
gen_audio.py generates the audio with edge-tts; build_gen.py converts the creator photo library.
Run: tools/venv/bin/python tools/content/build.py && tools/venv/bin/python tools/content/gen_audio.py && python3 tools/content/build_gen.py
