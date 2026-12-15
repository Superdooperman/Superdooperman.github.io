# Ilocano (ilo) module: BETA, needs native review

© 2026 Superdooperman. Content is original. The phrases were cross-checked against the Wikivoyage Ilocano phrasebook (CC BY-SA 3.0). No native speaker has reviewed this module yet. Every sentence card has `reviewer: null`, and module.json has `status: "beta"`.

## Audio license

All audio comes from **Meta MMS-TTS `facebook/mms-tts-ilo`**, run on CPU by `tools/content/tts_mms_ilo.py`.

- **License:** the model is **CC-BY-NC 4.0**. These clips are for personal, non-commercial use only. Don't ship them in a paid or commercial product.
- **One voice:** MMS has a single synthetic voice, so every speaker sounds the same. Only the speaking rate changes.
- **No Tagalog stand-in:** no Tagalog voice was used to fake Ilocano.
- **Pronunciation:** the voice can misplace stress. Treat it as a guide, not a model.
- **English loanwords:** they are respelled for the voice in `tts_text()` in `tools/content/data_ilo.py` (for example, "selpon" for cellphone).

To rebuild: `tools/venv-mms/bin/python tools/content/build_lang.py ilo`, then `tools/venv-mms/bin/python tools/content/tts_mms_ilo.py`.
