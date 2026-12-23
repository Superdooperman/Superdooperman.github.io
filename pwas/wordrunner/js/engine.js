/**
 * WordRunner RSVP Engine — pure ES module (browser & Node compatible)
 * © 2026 Superdooperman
 */

const LEADING_PUNCT_RE = /^[("'\[\{\u2018\u201c\u00ab\u2014\u2013-]+/;
const TRAILING_PUNCT_RE = /[)"'\]\}\u2019\u201d\u00bb.,!?;:\u2026\u2014\u2013-]+$/;
const SENTENCE_END_RE = /[.!?\u2026]["'\u201d\u2019)\]]*$/;
const COMMA_PAUSE_RE = /[,;:\u2014\u2013]["'\u201d\u2019)\]]*$/;
const QUOTE_RE = /["\u201c\u201d]/;

/**
 * Compute the Optimal Recognition Point (ORP) character index for a word.
 * Accounts for leading punctuation so the focal reticle locks onto a letter.
 */
export function computeOrpIndex(word) {
  if (!word || typeof word !== "string") return 0;
  const trimmed = word.trim();
  if (trimmed.length <= 1) return 0;

  const leadMatch = trimmed.match(LEADING_PUNCT_RE);
  const leadLen = leadMatch ? leadMatch[0].length : 0;
  const withoutLead = trimmed.slice(leadLen);
  const core = withoutLead.replace(TRAILING_PUNCT_RE, "");
  const coreLen = core.length > 0 ? core.length : trimmed.length;

  let offset = 0;
  if (coreLen <= 1) offset = 0;
  else if (coreLen <= 5) offset = 1;
  else if (coreLen <= 9) offset = 2;
  else if (coreLen <= 13) offset = 3;
  else offset = 4;

  const idx = core.length > 0 ? leadLen + offset : Math.min(offset, trimmed.length - 1);
  return Math.max(0, Math.min(idx, trimmed.length - 1));
}

/**
 * Split a single word or multi-word chunk around its ORP pivot character.
 */
export function splitWordOrp(text) {
  const s = String(text || "").trim();
  if (!s) return { before: "", pivot: "", after: "", orpIndex: 0 };

  // For multi-word chunks, anchor on the ORP of the middle/primary word
  if (s.includes(" ")) {
    const parts = s.split(/\s+/);
    const midWordIdx = Math.floor((parts.length - 1) / 2);
    let charOffset = 0;
    for (let i = 0; i < midWordIdx; i++) {
      charOffset += parts[i].length + 1;
    }
    const localOrp = computeOrpIndex(parts[midWordIdx]);
    const orpIndex = Math.min(charOffset + localOrp, s.length - 1);
    return {
      before: s.slice(0, orpIndex),
      pivot: s[orpIndex] || "",
      after: s.slice(orpIndex + 1),
      orpIndex
    };
  }

  const orpIndex = computeOrpIndex(s);
  return {
    before: s.slice(0, orpIndex),
    pivot: s[orpIndex] || "",
    after: s.slice(orpIndex + 1),
    orpIndex
  };
}

/**
 * Normalize raw chapters into indexed chapters, paragraphs, sentences, and flat word tokens.
 * @param {Array<{title: string, paragraphs: string[]}>} rawChapters
 */
export function tokenizeChapters(rawChapters) {
  const safeChapters = (Array.isArray(rawChapters) ? rawChapters : [])
    .map((ch, idx) => ({
      title: String(ch?.title || `Section ${idx + 1}`).trim() || `Section ${idx + 1}`,
      paragraphs: (Array.isArray(ch?.paragraphs) ? ch.paragraphs : [])
        .map((p) => String(p || "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
    }))
    .filter((ch) => ch.paragraphs.length > 0);

  if (safeChapters.length === 0) {
    safeChapters.push({ title: "Document", paragraphs: ["(Empty document)"] });
  }

  const words = [];
  const chapters = [];
  let sentenceId = 0;

  for (let ci = 0; ci < safeChapters.length; ci++) {
    const raw = safeChapters[ci];
    const chapterStart = words.length;
    const paragraphs = [];

    for (let pi = 0; pi < raw.paragraphs.length; pi++) {
      const paraText = raw.paragraphs[pi];
      const paraWords = paraText.split(/\s+/).filter(Boolean);
      if (paraWords.length === 0) continue;

      const paraStart = words.length;
      let currentSentenceStart = words.length;

      for (let wi = 0; wi < paraWords.length; wi++) {
        const text = paraWords[wi];
        const isLastInPara = wi === paraWords.length - 1;
        const isSentenceEnd = SENTENCE_END_RE.test(text) || isLastInPara;
        const hasComma = COMMA_PAUSE_RE.test(text);
        const hasQuote = QUOTE_RE.test(text);
        const coreLength = text.replace(/[^\p{L}\p{N}]/gu, "").length || text.length;

        const wordIndex = words.length;
        words.push({
          index: wordIndex,
          text,
          chapterIndex: ci,
          paragraphIndex: paragraphs.length,
          sentenceId,
          sentenceStart: currentSentenceStart,
          sentenceEnd: wordIndex,
          isParagraphEnd: isLastInPara,
          isSentenceEnd,
          hasComma,
          hasQuote,
          coreLength
        });

        if (isSentenceEnd) {
          for (let k = currentSentenceStart; k <= wordIndex; k++) {
            words[k].sentenceEnd = wordIndex;
          }
          sentenceId++;
          currentSentenceStart = wordIndex + 1;
        }
      }

      paragraphs.push({
        startWord: paraStart,
        endWord: words.length - 1
      });
    }

    chapters.push({
      index: ci,
      title: raw.title,
      startWord: chapterStart,
      endWord: Math.max(chapterStart, words.length - 1),
      paragraphs
    });
  }

  return { chapters, words };
}

/**
 * Compute playback dwell time (ms) for a token or chunk.
 */
export function computeWordDelayMs(token, opts = {}) {
  const wpm = Math.max(100, Math.min(900, Number(opts.wpm) || 300));
  const chunkCount = Math.max(1, Math.min(3, Number(opts.chunkCount) || 1));
  const smartBraking = opts.smartBraking !== false;
  const warmUp = opts.warmUp !== false;
  const warmUpStep = Number.isFinite(opts.warmUpStep) ? opts.warmUpStep : 8;
  const warmUpWords = 8;

  let effectiveWpm = wpm;
  if (warmUp && warmUpStep < warmUpWords) {
    const progress = Math.max(0, warmUpStep) / warmUpWords;
    const rampFactor = 0.55 + 0.45 * progress;
    effectiveWpm = wpm * rampFactor;
  }

  const baseMs = (60000 / effectiveWpm) * chunkCount;
  if (!smartBraking || !token) return Math.round(baseMs);

  let mult = 1.0;
  if (token.coreLength > 12) mult += 0.30;
  else if (token.coreLength > 8) mult += 0.20;

  if (token.isParagraphEnd) {
    mult += 1.05;
  } else if (token.isSentenceEnd) {
    mult += 0.80;
  } else if (token.hasComma) {
    mult += 0.35;
  }

  if (token.hasQuote) {
    mult += 0.14;
  }

  mult = Math.min(mult, 2.4);
  return Math.round(baseMs * mult);
}

/**
 * Jump to the start of the current sentence (if mid-sentence) or the previous sentence.
 */
export function findPrevSentenceIndex(words, currentIndex) {
  if (!words || words.length === 0) return 0;
  const idx = Math.max(0, Math.min(currentIndex, words.length - 1));
  const cur = words[idx];
  if (idx > cur.sentenceStart) {
    return cur.sentenceStart;
  }
  if (cur.sentenceStart <= 0) return 0;
  return words[cur.sentenceStart - 1].sentenceStart;
}

/**
 * Jump to the start of the next sentence.
 */
export function findNextSentenceIndex(words, currentIndex) {
  if (!words || words.length === 0) return 0;
  const idx = Math.max(0, Math.min(currentIndex, words.length - 1));
  const nextStart = words[idx].sentenceEnd + 1;
  return Math.min(nextStart, words.length - 1);
}

/**
 * Estimate remaining reading time in seconds for a word range.
 */
export function estimateTimeRemainingSec(remainingWords, wpm, smartBraking = true) {
  const safeWords = Math.max(0, Number(remainingWords) || 0);
  const safeWpm = Math.max(100, Number(wpm) || 300);
  // Smart braking adds ~12% average dwell across typical prose
  const overhead = smartBraking ? 1.12 : 1.0;
  return Math.round((safeWords / safeWpm) * 60 * overhead);
}

/**
 * Format seconds into a compact readable string like "3m 20s", "1h 12m", or "<1m".
 */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s === 0) return "Done";
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const remSec = s % 60;
  if (mins < 60) {
    return remSec >= 10 ? `${mins}m ${remSec}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

/**
 * Extract a short surrounding text snippet for bookmarks.
 */
export function buildBookmarkSnippet(words, wordIndex, radius = 6) {
  if (!words || words.length === 0) return "";
  const start = Math.max(0, wordIndex - 2);
  const end = Math.min(words.length - 1, wordIndex + radius);
  const slice = words.slice(start, end + 1).map((w) => w.text).join(" ");
  return (start > 0 ? "…" : "") + slice + (end < words.length - 1 ? "…" : "");
}
