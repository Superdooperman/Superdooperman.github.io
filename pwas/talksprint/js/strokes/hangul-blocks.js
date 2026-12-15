// Hangul syllable blocks: Unicode compose/decompose (0xAC00 formula) and slot layout from strokes.json "blocks".
// Pure functions, Node-testable. The stroke engine itself knows nothing about Korean. © 2026 Superdooperman

export const BASE = 0xAC00;
export const COUNT = 11172;
export const INITIALS = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
export const MEDIALS = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
export const FINALS = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const lists = (blocks) => ({
  ini: (blocks && blocks.initials) || INITIALS,
  med: (blocks && blocks.medials) || MEDIALS,
  fin: (blocks && blocks.finals) || FINALS,
});

export function isSyllable(ch) {
  if (!ch) return false;
  const c = ch.codePointAt(0);
  return c >= BASE && c < BASE + COUNT;
}

/** '각' -> {initial:'ㄱ', medial:'ㅏ', final:'ㄱ', i, m, f} ; null if not a precomposed syllable. */
export function decompose(ch, blocks) {
  if (!isSyllable(ch)) return null;
  const { ini, med, fin } = lists(blocks);
  const s = ch.codePointAt(0) - BASE;
  const i = Math.floor(s / (21 * 28)), m = Math.floor((s % (21 * 28)) / 28), f = s % 28;
  return { initial: ini[i], medial: med[m], final: fin[f], i, m, f };
}

/** compose('ㄱ','ㅏ','ㄱ') -> '각' ; accepts jamo chars or indices. null if invalid. */
export function compose(initial, medial, final = '', blocks) {
  const { ini, med, fin } = lists(blocks);
  const i = typeof initial === 'number' ? initial : ini.indexOf(initial);
  const m = typeof medial === 'number' ? medial : med.indexOf(medial);
  const f = typeof final === 'number' ? final : fin.indexOf(final || '');
  if (i < 0 || m < 0 || f < 0 || i > 18 || m > 20 || f > 27) return null;
  return String.fromCodePoint(BASE + (i * 21 + m) * 28 + f);
}

const DEFAULT_CLASS = { 'ㅗ': 'horizontal', 'ㅛ': 'horizontal', 'ㅜ': 'horizontal', 'ㅠ': 'horizontal', 'ㅡ': 'horizontal', 'ㅘ': 'compound', 'ㅙ': 'compound', 'ㅚ': 'compound', 'ㅝ': 'compound', 'ㅞ': 'compound', 'ㅟ': 'compound', 'ㅢ': 'compound' };
export function vowelClass(medial, blocks) {
  const vc = (blocks && blocks.vowelClass) || {};
  return vc[medial] || DEFAULT_CLASS[medial] || 'vertical';
}

/** Layout key: "vertical" | "horizontal" | "compound", with "+final" when there is a batchim. */
export function layoutKey(medial, final, blocks) {
  return vowelClass(medial, blocks) + (final ? '+final' : '');
}

/** Slot rects (fractions of the block box) for a syllable: [{pos, jamo, rect}] in writing order. */
export function slotsFor(ch, blocks) {
  const d = decompose(ch, blocks);
  if (!d) return null;
  const key = layoutKey(d.medial, d.final, blocks);
  const lay = (blocks && blocks.slots && blocks.slots[key]) || FALLBACK_SLOTS[key];
  const out = [{ pos: 'initial', jamo: d.initial, rect: lay.initial }, { pos: 'medial', jamo: d.medial, rect: lay.medial }];
  if (d.final) out.push({ pos: 'final', jamo: d.final, rect: lay.final });
  return { syllable: ch, layout: key, slots: out, parts: d };
}

/** Is every jamo of the syllable drawable with the given glyph set? */
export function writable(ch, glyphs, blocks) {
  const d = decompose(ch, blocks);
  if (!d) return false;
  return !!(glyphs[d.initial] && glyphs[d.medial] && (!d.final || glyphs[d.final]));
}

/** Split text into syllable blocks (non-syllables dropped). */
export function blocksOf(text) {
  return [...String(text || '')].filter(isSyllable);
}

export const FALLBACK_SLOTS = {
  vertical: { initial: [0, 0, 0.56, 1], medial: [0.5, 0, 1, 1] },
  horizontal: { initial: [0.1, 0, 0.9, 0.58], medial: [0, 0.4, 1, 1] },
  compound: { initial: [0, 0, 0.6, 0.6], medial: [0, 0, 1, 1] },
  'vertical+final': { initial: [0, 0, 0.56, 0.6], medial: [0.5, 0, 1, 0.64], final: [0.12, 0.62, 0.88, 1] },
  'horizontal+final': { initial: [0.15, 0, 0.85, 0.38], medial: [0, 0.22, 1, 0.66], final: [0.12, 0.64, 0.88, 1] },
  'compound+final': { initial: [0, 0, 0.6, 0.4], medial: [0, 0, 1, 0.66], final: [0.12, 0.66, 0.88, 1] },
};
