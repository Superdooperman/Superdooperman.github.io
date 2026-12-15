# Japanese (ja) module

© 2026 Superdooperman. Standard (Tokyo) Japanese, polite desu/masu by default, with casual (plain-form) variants and recognize-only staff keigo.

## Text, furigana and romaji

Every Japanese line is written in `tools/content/data_ja.py` with a light markup: words split by spaces, and each run of kanji followed by its kana reading in brackets (`私[わたし] は 学生[がくせい] です。`). The build turns that into:

- **text:** plain Japanese, no spaces.
- **ruby:** furigana segments (`[["私","わたし"],"は",…]`); the app shows the reading over every kanji.
- **reading / tokens:** the all-kana reading and word-by-word tokens (`{t, r, ro}`).
- **romanization:** modified Hepburn romaji, spaced by word, with macrons for long vowels (Tōkyō, arigatō, kōhī). The particles は, へ and を are written wa, e and o.

## Writing data (strokes.json)

- 46 hiragana, 46 katakana, 25 + 25 with dakuten/handakuten, and 50 starter kanji (the course's most used kanji with at most 14 strokes).
- Stroke order and shapes come from **KanjiVG** (© Ulrich Apel), sampled from its SVG paths into polylines (`tools/content/kanjivg.py`, `tools/content/ja_writing.py`).
- **License: Creative Commons Attribution-Share Alike 3.0 (CC BY-SA 3.0).** strokes.json is a derived work and is shared under the same license. The credit is shown in Settings → Credits and kept in the file's `license` field.
- Kana have their own audio clip (Nanami). Kanji show a short English meaning and an example word from the course.

## Audio

edge-tts ja-JP neural voices (Nanami, Keita), personal use. Only two Japanese voices exist in edge-tts, so the ten speakers share them with different rate and pitch.

## Speakers

Ten fictional Tokyo speakers (art in `art/speakers/ja/`, converted with `build_art_lang.py ja`). The creator face library is not wired yet: `speakers.json` carries only the creator wording (backgrounds, placeholders) until `build_gen.py ja` runs.
