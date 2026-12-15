# Mandarin (zh) module

© 2026 Superdooperman. The text is in Simplified characters, with pinyin carrying tone marks.

## How the pinyin is made

The pinyin comes from pypinyin and jieba, plus hand-made override tables in `tools/content/data_zh.py` (WORD_PY, PY_OVERRIDE and SPLIT).

- **Tone changes that are marked:** 不 and 一 are written with the tone actually spoken (bú shì, yí ge).
- **Tone change that is not marked:** the 3rd-tone change (nǐ hǎo is said ní hǎo) follows the textbook convention. The primer teaches it.

## Hanzi data

- **hanzi.json:** 150 characters, picked by how often they appear in this course; ties go to the more common character in Jun Da's corpus. Pinyin, definitions, radicals and decompositions come from makemeahanzi `dictionary.txt` (LGPL-3.0).
- **hanzi-strokes.json:** stroke outlines and medians from makemeahanzi `graphics.txt`. These derive from the AR PL KaitiM GB and UKai fonts under the **Arphic Public License**. Keep that license notice with the data.

## Audio

edge-tts zh-CN neural voices (Xiaoxiao, Yunxi, Xiaoyi, Yunjian, Yunyang), personal use.
