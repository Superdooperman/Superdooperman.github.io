/**
 * WordRunner v1.0.0 — Main Application Controller
 * © 2026 Superdooperman
 */

import {
  splitWordOrp,
  tokenizeChapters,
  computeWordDelayMs,
  findPrevSentenceIndex,
  findNextSentenceIndex,
  estimateTimeRemainingSec,
  formatDuration,
  buildBookmarkSnippet
} from "./engine.js";
import { importFile, importPastedText, FILE_INPUT_ACCEPT } from "./importers.js";
import { STARTER_BOOK_ID, STARTER_BOOK_RAW } from "./starter-book.js";
import {
  saveBook,
  getBook,
  listBooks,
  deleteBook,
  saveProgress,
  getProgress,
  listAllProgress,
  saveBookmark,
  listBookmarks,
  deleteBookmark
} from "./db.js";

const PREFS_KEY = "wordrunner_prefs_v1";
const THEMES = [
  { id: "dark", label: "Dark", metaColor: "#0f1117" },
  { id: "cyberpunk", label: "Cyberpunk", metaColor: "#080614" },
  { id: "night-vision", label: "Night Vision", metaColor: "#020703" },
  { id: "sepia", label: "Sepia", metaColor: "#f4ecd8" },
  { id: "light", label: "Light", metaColor: "#fafafa" }
];

const DEFAULT_PREFS = {
  theme: "dark",
  font: "sans",
  runnerFontSize: 36,
  bookFontSize: 17,
  wpm: 300,
  chunkSize: 1,
  orpHighlight: true,
  warmUp: true,
  smartBraking: true,
  rewindOnResume: false,
  paneOrder: "runner-first",
  splitRatio: 50,
  layout: "vertical",
  lastBookId: STARTER_BOOK_ID
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

// Application state
const state = {
  prefs: loadPrefs(),
  book: null,          // raw book record from DB
  tokenized: null,     // { chapters, words }
  wordIndex: 0,
  renderedChapterIndex: -1,
  wordSpanMap: new Map(),
  activeSentenceRange: [-1, -1],
  activeWordRange: [-1, -1],
  isPlaying: false,
  hasPausedOnce: false,
  isBraked: false,
  wasPlayingBeforeBrake: false,
  warmUpStep: 8,
  playTimer: null,
  bookmarks: [],
  userScrolledAway: false,
  programmaticScrollUntil: 0,
  toastTimer: null
};

// DOM references
const $ = (id) => document.getElementById(id);
const els = {
  workspace: $("workspace"),
  runnerPane: $("runner-pane"),
  bookPane: $("book-pane"),
  splitDivider: $("split-divider"),
  currentBookTitle: $("current-book-title"),
  quickThemeBtn: $("quick-theme-btn"),
  quickThemeLabel: $("quick-theme-label"),
  bookmarksDrawerBtn: $("bookmarks-drawer-btn"),
  bookmarkCountBadge: $("bookmark-count-badge"),
  settingsBtn: $("settings-btn"),
  libraryBtn: $("library-btn"),
  openLibraryTitleBtn: $("open-library-title-btn"),
  timeLeftReadout: $("time-left-readout"),
  quickBookmarkBtn: $("quick-bookmark-btn"),
  rsvpStage: $("rsvp-stage"),
  orpBefore: $("orp-before"),
  orpPivot: $("orp-pivot"),
  orpAfter: $("orp-after"),
  brakePill: $("brake-pill"),
  warmupPill: $("warmup-pill"),
  stageHint: $("stage-hint"),
  progressSlider: $("progress-slider"),
  progressReadout: $("progress-readout"),
  prevSentenceBtn: $("prev-sentence-btn"),
  skipBackBtn: $("skip-back-btn"),
  playPauseBtn: $("play-pause-btn"),
  skipFwdBtn: $("skip-fwd-btn"),
  nextSentenceBtn: $("next-sentence-btn"),
  wpmDownBtn: $("wpm-down-btn"),
  wpmSlider: $("wpm-slider"),
  wpmUpBtn: $("wpm-up-btn"),
  wpmReadout: $("wpm-readout"),
  swapPanesBtn: $("swap-panes-btn"),
  layoutToggleBtn: $("layout-toggle-btn"),
  chapterSelect: $("chapter-select"),
  chapterProgressPill: $("chapter-progress-pill"),
  bookViewport: $("book-viewport"),
  bookPage: $("book-page"),
  backToCurrentBtn: $("back-to-current-btn"),
  fileImportInput: $("file-import-input"),
  fileDropOverlay: $("file-drop-overlay"),
  settingsModal: $("settings-modal"),
  bookmarksModal: $("bookmarks-modal"),
  libraryModal: $("library-modal"),
  pasteModal: $("paste-modal"),
  themePicker: $("theme-picker"),
  fontPicker: $("font-picker"),
  chunkPicker: $("chunk-picker"),
  runnerSizeSlider: $("runner-size-slider"),
  runnerSizeVal: $("runner-size-val"),
  bookSizeSlider: $("book-size-slider"),
  bookSizeVal: $("book-size-val"),
  toggleOrp: $("toggle-orp"),
  toggleWarmup: $("toggle-warmup"),
  toggleSmartBraking: $("toggle-smart-braking"),
  toggleRewindResume: $("toggle-rewind-resume"),
  addBookmarkForm: $("add-bookmark-form"),
  bookmarkLabelInput: $("bookmark-label-input"),
  bookmarksList: $("bookmarks-list"),
  importFileBtn: $("import-file-btn"),
  openPasteBtn: $("open-paste-btn"),
  libraryList: $("library-list"),
  pasteForm: $("paste-form"),
  pasteTitleInput: $("paste-title-input"),
  pasteAuthorInput: $("paste-author-input"),
  pasteBodyInput: $("paste-body-input"),
  toast: $("toast")
};

function showToast(msg, duration = 2200) {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  els.toast.textContent = msg;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, duration);
}

/* ---------- Preferences & Layout ---------- */
function applyPrefs() {
  const p = state.prefs;
  const themeObj = THEMES.find((t) => t.id === p.theme) || THEMES[0];
  document.documentElement.setAttribute("data-theme", themeObj.id);
  document.documentElement.setAttribute("data-font", p.font);
  document.documentElement.style.setProperty("--runner-font-size", `${p.runnerFontSize}px`);
  document.documentElement.style.setProperty("--book-font-size", `${p.bookFontSize}px`);
  document.documentElement.style.setProperty("--split-first", `${p.splitRatio}%`);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", themeObj.metaColor);

  els.quickThemeLabel.textContent = themeObj.label;
  els.workspace.setAttribute("data-order", p.paneOrder);
  els.workspace.setAttribute("data-layout", p.layout);
  els.splitDivider.setAttribute("aria-orientation", p.layout === "horizontal" ? "vertical" : "horizontal");

  // Update controls
  els.wpmSlider.value = String(p.wpm);
  els.wpmReadout.textContent = `${p.wpm} WPM`;
  els.runnerSizeSlider.value = String(p.runnerFontSize);
  els.runnerSizeVal.textContent = `${p.runnerFontSize}px`;
  els.bookSizeSlider.value = String(p.bookFontSize);
  els.bookSizeVal.textContent = `${p.bookFontSize}px`;

  els.toggleOrp.checked = !!p.orpHighlight;
  els.toggleWarmup.checked = !!p.warmUp;
  els.toggleSmartBraking.checked = !!p.smartBraking;
  els.toggleRewindResume.checked = !!p.rewindOnResume;
  els.orpPivot.classList.toggle("orp-off", !p.orpHighlight);

  // Active states on theme/font/chunk/preset buttons
  els.themePicker.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeChoice === themeObj.id);
  });
  els.fontPicker.querySelectorAll("[data-font-choice]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fontChoice === p.font);
  });
  els.chunkPicker.querySelectorAll("[data-chunk-choice]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.chunkChoice) === Number(p.chunkSize));
  });
  els.splitDivider.querySelectorAll("[data-split]").forEach((btn) => {
    btn.classList.toggle("active", Math.abs(Number(btn.dataset.split) - p.splitRatio) <= 2);
  });
}

function updatePrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  savePrefs(state.prefs);
  applyPrefs();
}

function swapPanes(announce = true) {
  const next = state.prefs.paneOrder === "runner-first" ? "book-first" : "runner-first";
  updatePrefs({ paneOrder: next });
  if (announce) {
    showToast(next === "book-first" ? "Open Book snapped to top" : "Word Runner snapped to top", 1800);
  }
}

/* ---------- Book Loading & Persistence ---------- */
async function persistCurrentProgress() {
  if (!state.book) return;
  await saveProgress({
    bookId: state.book.id,
    wordIndex: state.wordIndex,
    wpm: state.prefs.wpm,
    chunkSize: state.prefs.chunkSize,
    lastReadAt: Date.now()
  });
}

async function openBookById(bookId) {
  pausePlayback(false);
  let book = await getBook(bookId);
  if (!book) {
    book = await getBook(STARTER_BOOK_ID);
  }
  if (!book) {
    await saveBook(STARTER_BOOK_RAW);
    book = STARTER_BOOK_RAW;
  }

  state.book = book;
  state.tokenized = tokenizeChapters(book.chapters);
  state.renderedChapterIndex = -1;
  state.userScrolledAway = false;
  els.backToCurrentBtn.hidden = true;

  const saved = await getProgress(book.id);
  const maxIdx = Math.max(0, state.tokenized.words.length - 1);
  state.wordIndex = saved ? Math.max(0, Math.min(saved.wordIndex || 0, maxIdx)) : 0;
  if (saved?.wpm) updatePrefs({ wpm: saved.wpm });
  if (saved?.chunkSize) updatePrefs({ chunkSize: saved.chunkSize });
  updatePrefs({ lastBookId: book.id });

  els.currentBookTitle.textContent = book.title;
  els.progressSlider.max = String(maxIdx);

  // Populate chapter dropdown
  els.chapterSelect.innerHTML = "";
  state.tokenized.chapters.forEach((ch, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = ch.title;
    els.chapterSelect.appendChild(opt);
  });

  state.bookmarks = await listBookmarks(book.id);
  updateBookmarkBadge();
  renderCurrentPosition(true);
}

/* ---------- Rendering: Word Runner + Open Book ---------- */
function renderChapterInBook(chapterIndex) {
  const { chapters, words } = state.tokenized;
  const ch = chapters[chapterIndex];
  if (!ch) return;

  state.renderedChapterIndex = chapterIndex;
  state.wordSpanMap = new Map();
  state.activeSentenceRange = [-1, -1];
  state.activeWordRange = [-1, -1];

  const frag = document.createDocumentFragment();
  const h = document.createElement("h3");
  h.className = "book-chapter-heading";
  h.textContent = ch.title;
  frag.appendChild(h);

  for (const para of ch.paragraphs) {
    const pEl = document.createElement("p");
    pEl.className = "book-para";
    for (let wi = para.startWord; wi <= para.endWord; wi++) {
      const span = document.createElement("span");
      span.className = "w";
      span.dataset.i = String(wi);
      span.textContent = words[wi].text;
      pEl.appendChild(span);
      state.wordSpanMap.set(wi, span);
      if (wi < para.endWord) {
        pEl.appendChild(document.createTextNode(" "));
      }
    }
    frag.appendChild(pEl);
  }

  els.bookPage.innerHTML = "";
  els.bookPage.appendChild(frag);
  els.chapterSelect.value = String(chapterIndex);
  els.chapterProgressPill.textContent = `${chapterIndex + 1}/${chapters.length}`;
}

function scrollActiveWordIntoView(instant = false) {
  const activeSpan = state.wordSpanMap.get(state.wordIndex);
  if (!activeSpan) return;
  const vp = els.bookViewport;
  const vpRect = vp.getBoundingClientRect();
  const spanRect = activeSpan.getBoundingClientRect();
  const relativeTop = spanRect.top - vpRect.top + vp.scrollTop;
  const targetScroll = Math.max(0, relativeTop - vp.clientHeight * 0.36);

  state.programmaticScrollUntil = performance.now() + 450;
  vp.scrollTo({
    top: targetScroll,
    behavior: instant ? "auto" : "smooth"
  });
}

function updateBookHighlights(forceScroll = false) {
  const { words } = state.tokenized;
  const token = words[state.wordIndex];
  if (!token) return;

  if (state.renderedChapterIndex !== token.chapterIndex) {
    renderChapterInBook(token.chapterIndex);
    forceScroll = true;
  }

  // Clear previous sentence highlight
  const [oldSStart, oldSEnd] = state.activeSentenceRange;
  if (oldSStart !== token.sentenceStart || oldSEnd !== token.sentenceEnd) {
    for (let i = oldSStart; i <= oldSEnd; i++) {
      const el = state.wordSpanMap.get(i);
      if (el) el.classList.remove("w-sentence");
    }
    for (let i = token.sentenceStart; i <= token.sentenceEnd; i++) {
      const el = state.wordSpanMap.get(i);
      if (el) el.classList.add("w-sentence");
    }
    state.activeSentenceRange = [token.sentenceStart, token.sentenceEnd];
  }

  // Clear previous active word(s)
  const chunkEnd = Math.min(words.length - 1, state.wordIndex + state.prefs.chunkSize - 1);
  const [oldWStart, oldWEnd] = state.activeWordRange;
  for (let i = oldWStart; i <= oldWEnd; i++) {
    const el = state.wordSpanMap.get(i);
    if (el) el.classList.remove("w-active");
  }
  for (let i = state.wordIndex; i <= chunkEnd; i++) {
    if (words[i].chapterIndex !== token.chapterIndex) break;
    const el = state.wordSpanMap.get(i);
    if (el) el.classList.add("w-active");
  }
  state.activeWordRange = [state.wordIndex, chunkEnd];

  if (forceScroll || !state.userScrolledAway) {
    scrollActiveWordIntoView(forceScroll);
  }
}

function renderRunnerWord() {
  const { words } = state.tokenized;
  if (!words.length) return;
  const chunk = [];
  const baseChapter = words[state.wordIndex].chapterIndex;
  for (let k = 0; k < state.prefs.chunkSize; k++) {
    const idx = state.wordIndex + k;
    if (idx >= words.length) break;
    if (k > 0 && words[idx].chapterIndex !== baseChapter) break;
    chunk.push(words[idx].text);
    if (words[idx].isSentenceEnd) break;
  }
  const displayStr = chunk.join(" ");
  const { before, pivot, after } = splitWordOrp(displayStr);
  els.orpBefore.textContent = before;
  els.orpPivot.textContent = pivot;
  els.orpAfter.textContent = after;
  els.orpPivot.classList.toggle("orp-off", !state.prefs.orpHighlight);
}

function renderProgressAndTime() {
  const { chapters, words } = state.tokenized;
  const total = words.length;
  const idx = state.wordIndex;
  const pct = total > 1 ? Math.round((idx / (total - 1)) * 100) : 100;

  els.progressSlider.value = String(idx);
  els.progressReadout.textContent = `${pct}% · ${idx + 1}/${total}`;

  const token = words[idx];
  const ch = chapters[token?.chapterIndex || 0];
  const chRemaining = ch ? Math.max(0, ch.endWord - idx) : 0;
  const bookRemaining = Math.max(0, total - 1 - idx);

  const chSec = estimateTimeRemainingSec(chRemaining, state.prefs.wpm, state.prefs.smartBraking);
  const bookSec = estimateTimeRemainingSec(bookRemaining, state.prefs.wpm, state.prefs.smartBraking);
  els.timeLeftReadout.textContent = `Ch ${formatDuration(chSec)} · Book ${formatDuration(bookSec)}`;
}

function renderCurrentPosition(forceScroll = false) {
  renderRunnerWord();
  renderProgressAndTime();
  updateBookHighlights(forceScroll);
}

function jumpToWord(newIndex, { scroll = true, persist = true } = {}) {
  if (!state.tokenized) return;
  const maxIdx = Math.max(0, state.tokenized.words.length - 1);
  state.wordIndex = Math.max(0, Math.min(newIndex, maxIdx));
  state.userScrolledAway = false;
  els.backToCurrentBtn.hidden = true;
  renderCurrentPosition(scroll);
  if (persist) persistCurrentProgress();
}

/* ---------- Playback Engine ---------- */
function updatePlayButtonUI() {
  els.playPauseBtn.textContent = state.isPlaying ? "⏸ Pause" : "▶ Play";
  els.playPauseBtn.setAttribute("aria-label", state.isPlaying ? "Pause" : "Play");
  els.stageHint.hidden = state.isPlaying || state.isBraked;
}

function scheduleNextTick() {
  if (!state.isPlaying || !state.tokenized) return;
  const { words } = state.tokenized;
  const token = words[state.wordIndex];
  if (!token) {
    pausePlayback(true);
    return;
  }

  // Determine actual chunk length displayed on this tick
  let step = 1;
  for (let k = 1; k < state.prefs.chunkSize; k++) {
    const nextIdx = state.wordIndex + k;
    if (nextIdx >= words.length) break;
    if (words[nextIdx].chapterIndex !== token.chapterIndex) break;
    if (words[state.wordIndex + k - 1].isSentenceEnd) break;
    step++;
  }
  const endToken = words[state.wordIndex + step - 1];

  const isWarming = state.prefs.warmUp && state.warmUpStep < 8;
  els.warmupPill.hidden = !isWarming;

  const delay = computeWordDelayMs(endToken, {
    wpm: state.prefs.wpm,
    chunkCount: step,
    smartBraking: state.prefs.smartBraking,
    warmUp: state.prefs.warmUp,
    warmUpStep: state.warmUpStep
  });

  state.playTimer = setTimeout(() => {
    if (!state.isPlaying) return;
    if (state.wordIndex + step >= words.length) {
      state.wordIndex = words.length - 1;
      renderCurrentPosition(false);
      pausePlayback(true);
      showToast("Reached the end of the book!");
      return;
    }
    state.wordIndex += step;
    state.warmUpStep++;
    renderCurrentPosition(false);
    scheduleNextTick();
  }, delay);
}

function startPlayback() {
  if (!state.tokenized || state.isPlaying) return;
  if (state.wordIndex >= state.tokenized.words.length - 1) {
    state.wordIndex = 0;
  } else if (state.prefs.rewindOnResume && state.hasPausedOnce && state.wordIndex > 0) {
    state.wordIndex = Math.max(0, state.wordIndex - 2);
  }
  state.isPlaying = true;
  state.warmUpStep = 0;
  state.userScrolledAway = false;
  els.backToCurrentBtn.hidden = true;
  updatePlayButtonUI();
  renderCurrentPosition(false);
  scheduleNextTick();
}

function pausePlayback(persist = true) {
  if (state.playTimer) {
    clearTimeout(state.playTimer);
    state.playTimer = null;
  }
  if (state.isPlaying) state.hasPausedOnce = true;
  state.isPlaying = false;
  els.warmupPill.hidden = true;
  updatePlayButtonUI();
  if (persist) persistCurrentProgress();
}

function togglePlayback() {
  if (state.isPlaying) pausePlayback(true);
  else startPlayback();
}

/* ---------- Press-and-Hold Brake on RSVP Stage ---------- */
function setupStageBrake() {
  let holdTimer = null;
  let pointerActive = false;

  const endHold = (isCancel = false) => {
    if (!pointerActive) return;
    pointerActive = false;
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (state.isBraked) {
      state.isBraked = false;
      els.rsvpStage.classList.remove("is-braked");
      els.brakePill.hidden = true;
      updatePlayButtonUI();
      if (state.wasPlayingBeforeBrake && !isCancel) {
        startPlayback();
      }
      state.wasPlayingBeforeBrake = false;
    } else if (!isCancel) {
      togglePlayback();
    }
  };

  els.rsvpStage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    pointerActive = true;
    try { els.rsvpStage.setPointerCapture(e.pointerId); } catch {}
    holdTimer = setTimeout(() => {
      holdTimer = null;
      state.isBraked = true;
      state.wasPlayingBeforeBrake = state.isPlaying;
      if (state.isPlaying) pausePlayback(true);
      els.rsvpStage.classList.add("is-braked");
      els.brakePill.hidden = false;
      els.stageHint.hidden = true;
    }, 190);
  });

  els.rsvpStage.addEventListener("pointerup", () => endHold(false));
  els.rsvpStage.addEventListener("pointercancel", () => endHold(true));
}

/* ---------- Modular Rearrangeable Panes (Drag/Flick + Divider Resize) ---------- */
function setupPaneDragAndFlick() {
  const grips = document.querySelectorAll("[data-pane-drag]");
  grips.forEach((grip) => {
    grip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      const which = grip.dataset.paneDrag; // "runner" | "book"
      const paneEl = which === "runner" ? els.runnerPane : els.bookPane;
      const otherEl = which === "runner" ? els.bookPane : els.runnerPane;
      const isHorizontal = state.prefs.layout === "horizontal" && window.innerWidth >= 900;
      const startPos = isHorizontal ? e.clientX : e.clientY;
      const startTime = performance.now();
      let lastDelta = 0;

      // Expected direction toward the other pane
      const isCurrentlyFirst =
        (which === "runner" && state.prefs.paneOrder === "runner-first") ||
        (which === "book" && state.prefs.paneOrder === "book-first");
      const targetSign = isCurrentlyFirst ? 1 : -1;

      paneEl.classList.add("is-dragging");
      try { grip.setPointerCapture(e.pointerId); } catch {}

      const onMove = (ev) => {
        const curPos = isHorizontal ? ev.clientX : ev.clientY;
        lastDelta = curPos - startPos;
        const clamped = Math.max(-140, Math.min(140, lastDelta));
        paneEl.style.transform = isHorizontal ? `translateX(${clamped}px)` : `translateY(${clamped}px)`;
        const towardOther = lastDelta * targetSign;
        otherEl.classList.toggle("is-drop-target", towardOther > 42);
      };

      const onEnd = () => {
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onEnd);
        grip.removeEventListener("pointercancel", onEnd);
        paneEl.classList.remove("is-dragging");
        otherEl.classList.remove("is-drop-target");
        paneEl.style.transform = "";

        const elapsed = Math.max(1, performance.now() - startTime);
        const towardOther = lastDelta * targetSign;
        const velocity = towardOther / elapsed; // px/ms

        if (towardOther >= 55 || (towardOther >= 28 && velocity >= 0.35)) {
          swapPanes(true);
        }
      };

      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onEnd);
      grip.addEventListener("pointercancel", onEnd);
    });
  });
}

function setupDividerResize() {
  els.splitDivider.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    e.preventDefault();
    const isHorizontal = state.prefs.layout === "horizontal" && window.innerWidth >= 900;
    const rect = els.workspace.getBoundingClientRect();
    try { els.splitDivider.setPointerCapture(e.pointerId); } catch {}

    const onMove = (ev) => {
      const ratio = isHorizontal
        ? ((ev.clientX - rect.left) / rect.width) * 100
        : ((ev.clientY - rect.top) / rect.height) * 100;
      const clamped = Math.round(Math.max(28, Math.min(72, ratio)));
      updatePrefs({ splitRatio: clamped });
    };

    const onEnd = () => {
      els.splitDivider.removeEventListener("pointermove", onMove);
      els.splitDivider.removeEventListener("pointerup", onEnd);
      els.splitDivider.removeEventListener("pointercancel", onEnd);
    };

    els.splitDivider.addEventListener("pointermove", onMove);
    els.splitDivider.addEventListener("pointerup", onEnd);
    els.splitDivider.addEventListener("pointercancel", onEnd);
  });

  els.splitDivider.querySelectorAll("[data-split]").forEach((btn) => {
    btn.addEventListener("click", () => {
      updatePrefs({ splitRatio: Number(btn.dataset.split) });
    });
  });

  els.swapPanesBtn.addEventListener("click", () => swapPanes(true));
  els.layoutToggleBtn.addEventListener("click", () => {
    const next = state.prefs.layout === "vertical" ? "horizontal" : "vertical";
    updatePrefs({ layout: next });
    showToast(next === "horizontal" ? "Side-by-side layout" : "Top/bottom split layout", 1600);
  });
}

/* ---------- Bookmarks ---------- */
function updateBookmarkBadge() {
  els.bookmarkCountBadge.textContent = String(state.bookmarks.length);
}

async function addBookmarkAtCurrent(customLabel = "") {
  if (!state.book || !state.tokenized) return;
  const { chapters, words } = state.tokenized;
  const token = words[state.wordIndex];
  const ch = chapters[token?.chapterIndex || 0];
  const bm = {
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    bookId: state.book.id,
    wordIndex: state.wordIndex,
    chapterTitle: ch?.title || "Section",
    snippet: buildBookmarkSnippet(words, state.wordIndex),
    label: String(customLabel || "").trim(),
    createdAt: Date.now()
  };
  await saveBookmark(bm);
  state.bookmarks = await listBookmarks(state.book.id);
  updateBookmarkBadge();
  renderBookmarksList();
  showToast("Bookmark saved!");
}

function renderBookmarksList() {
  els.bookmarksList.innerHTML = "";
  if (state.bookmarks.length === 0) {
    els.bookmarksList.innerHTML = '<div class="empty-state">No bookmarks in this book yet. Tap <strong>★ Save</strong> anytime to mark your spot.</div>';
    return;
  }
  const total = Math.max(1, state.tokenized?.words.length || 1);
  for (const bm of state.bookmarks) {
    const pct = Math.round((bm.wordIndex / Math.max(1, total - 1)) * 100);
    const card = document.createElement("div");
    card.className = "list-card";

    const main = document.createElement("div");
    main.className = "list-card-main";
    main.innerHTML = `
      <div class="list-card-title">${escapeHtml(bm.label || bm.chapterTitle)} <span class="meta-pill">(${pct}%)</span></div>
      <div class="list-card-sub">"${escapeHtml(bm.snippet)}"</div>
      <div class="list-card-sub">${escapeHtml(bm.chapterTitle)} · ${new Date(bm.createdAt).toLocaleString()}</div>
    `;
    main.addEventListener("click", () => {
      pausePlayback(false);
      jumpToWord(bm.wordIndex, { scroll: true, persist: true });
      closeModal("bookmarks-modal");
      showToast(`Jumped to bookmark (${pct}%)`);
    });

    const actions = document.createElement("div");
    actions.className = "list-card-actions";
    const delBtn = document.createElement("button");
    delBtn.className = "mini-btn";
    delBtn.type = "button";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      await deleteBookmark(bm.id);
      state.bookmarks = await listBookmarks(state.book.id);
      updateBookmarkBadge();
      renderBookmarksList();
    });
    actions.appendChild(delBtn);

    card.appendChild(main);
    card.appendChild(actions);
    els.bookmarksList.appendChild(card);
  }
}

/* ---------- Library & Multi-Format Import ---------- */
async function renderLibraryList() {
  const books = await listBooks();
  const progressList = await listAllProgress();
  const allBookmarks = await listBookmarks(null);
  const progressMap = new Map(progressList.map((p) => [p.bookId, p]));
  const bmCountMap = new Map();
  for (const bm of allBookmarks) {
    bmCountMap.set(bm.bookId, (bmCountMap.get(bm.bookId) || 0) + 1);
  }

  books.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  els.libraryList.innerHTML = "";

  for (const b of books) {
    const prog = progressMap.get(b.id);
    const totalWords = b.wordCount || tokenizeChapters(b.chapters).words.length;
    const pct = prog && totalWords > 1 ? Math.round(((prog.wordIndex || 0) / (totalWords - 1)) * 100) : 0;
    const bmCount = bmCountMap.get(b.id) || 0;

    const card = document.createElement("div");
    card.className = "list-card" + (state.book?.id === b.id ? " active-card" : "");

    const main = document.createElement("div");
    main.className = "list-card-main";
    main.innerHTML = `
      <div class="list-card-title">${escapeHtml(b.title)} <span class="fmt-pill">${escapeHtml(b.format || "BOOK")}</span></div>
      <div class="list-card-sub">${b.author ? escapeHtml(b.author) + " · " : ""}${b.chapters.length} sections · ${totalWords.toLocaleString()} words · ${pct}% read · ★ ${bmCount}</div>
    `;
    main.addEventListener("click", async () => {
      await openBookById(b.id);
      closeModal("library-modal");
    });

    const actions = document.createElement("div");
    actions.className = "list-card-actions";
    if (!b.builtin) {
      const delBtn = document.createElement("button");
      delBtn.className = "mini-btn";
      delBtn.type = "button";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        await deleteBook(b.id);
        if (state.book?.id === b.id) {
          await openBookById(STARTER_BOOK_ID);
        }
        renderLibraryList();
        showToast("Removed from library");
      });
      actions.appendChild(delBtn);
    }

    card.appendChild(main);
    card.appendChild(actions);
    els.libraryList.appendChild(card);
  }
}

async function handleImportedFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  for (const file of files) {
    try {
      showToast(`Importing ${file.name}…`, 4000);
      const parsed = await importFile(file, file.name);
      const tokenized = tokenizeChapters(parsed.chapters);
      const record = {
        id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: parsed.title,
        author: parsed.author || "",
        format: parsed.format,
        builtin: false,
        addedAt: Date.now(),
        wordCount: tokenized.words.length,
        chapters: parsed.chapters
      };
      await saveBook(record);
      await openBookById(record.id);
      await renderLibraryList();
      closeModal("library-modal");
      showToast(`Imported "${record.title}" (${tokenized.words.length.toLocaleString()} words)`, 2800);
    } catch (err) {
      showToast(err?.message || `Could not import ${file.name}`, 4500);
    }
  }
}

/* ---------- Modal Helpers ---------- */
function openModal(id) {
  const el = $(id);
  if (!el) return;
  pausePlayback(true);
  el.hidden = false;
  if (id === "bookmarks-modal") renderBookmarksList();
  if (id === "library-modal") renderLibraryList();
}

function closeModal(id) {
  const el = $(id);
  if (el) el.hidden = true;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------- Wire All Events ---------- */
function bindEvents() {
  els.fileImportInput.setAttribute("accept", FILE_INPUT_ACCEPT);

  // Topbar buttons
  els.openLibraryTitleBtn.addEventListener("click", () => openModal("library-modal"));
  els.libraryBtn.addEventListener("click", () => openModal("library-modal"));
  els.bookmarksDrawerBtn.addEventListener("click", () => openModal("bookmarks-modal"));
  els.settingsBtn.addEventListener("click", () => openModal("settings-modal"));
  els.quickBookmarkBtn.addEventListener("click", () => addBookmarkAtCurrent());

  els.quickThemeBtn.addEventListener("click", () => {
    const idx = THEMES.findIndex((t) => t.id === state.prefs.theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    updatePrefs({ theme: next.id });
    showToast(`Theme: ${next.label}`, 1400);
  });

  // Modal close buttons & backdrop clicks
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });

  // Transport controls
  els.playPauseBtn.addEventListener("click", togglePlayback);
  els.skipBackBtn.addEventListener("click", () => jumpToWord(state.wordIndex - 10));
  els.skipFwdBtn.addEventListener("click", () => jumpToWord(state.wordIndex + 10));
  els.prevSentenceBtn.addEventListener("click", () => {
    if (!state.tokenized) return;
    jumpToWord(findPrevSentenceIndex(state.tokenized.words, state.wordIndex));
  });
  els.nextSentenceBtn.addEventListener("click", () => {
    if (!state.tokenized) return;
    jumpToWord(findNextSentenceIndex(state.tokenized.words, state.wordIndex));
  });

  // Progress scrub
  els.progressSlider.addEventListener("input", () => {
    jumpToWord(Number(els.progressSlider.value), { scroll: true, persist: false });
  });
  els.progressSlider.addEventListener("change", () => persistCurrentProgress());

  // WPM controls
  const setWpm = (val) => {
    const clamped = Math.max(100, Math.min(900, Math.round(val)));
    updatePrefs({ wpm: clamped });
    renderProgressAndTime();
    persistCurrentProgress();
  };
  els.wpmSlider.addEventListener("input", () => setWpm(Number(els.wpmSlider.value)));
  els.wpmDownBtn.addEventListener("click", () => setWpm(state.prefs.wpm - 25));
  els.wpmUpBtn.addEventListener("click", () => setWpm(state.prefs.wpm + 25));

  // Chapter selector
  els.chapterSelect.addEventListener("change", () => {
    const chIdx = Number(els.chapterSelect.value);
    const ch = state.tokenized?.chapters[chIdx];
    if (ch) jumpToWord(ch.startWord, { scroll: true, persist: true });
  });

  // Click ANY word in Open Book to jump immediately
  els.bookPage.addEventListener("click", (e) => {
    const wordEl = e.target.closest(".w");
    if (!wordEl) return;
    const idx = Number(wordEl.dataset.i);
    if (Number.isFinite(idx)) {
      jumpToWord(idx, { scroll: false, persist: true });
    }
  });

  // Detect manual scroll away in Open Book
  els.bookViewport.addEventListener("scroll", () => {
    if (performance.now() < state.programmaticScrollUntil) return;
    const activeSpan = state.wordSpanMap.get(state.wordIndex);
    if (!activeSpan) return;
    const vpRect = els.bookViewport.getBoundingClientRect();
    const spRect = activeSpan.getBoundingClientRect();
    const isVisible = spRect.top >= vpRect.top + 12 && spRect.bottom <= vpRect.bottom - 12;
    if (!isVisible) {
      state.userScrolledAway = true;
      els.backToCurrentBtn.hidden = false;
    } else {
      state.userScrolledAway = false;
      els.backToCurrentBtn.hidden = true;
    }
  }, { passive: true });

  els.backToCurrentBtn.addEventListener("click", () => {
    state.userScrolledAway = false;
    els.backToCurrentBtn.hidden = true;
    scrollActiveWordIntoView(false);
  });

  // Settings controls
  els.themePicker.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => updatePrefs({ theme: btn.dataset.themeChoice }));
  });
  els.fontPicker.querySelectorAll("[data-font-choice]").forEach((btn) => {
    btn.addEventListener("click", () => updatePrefs({ font: btn.dataset.fontChoice }));
  });
  els.chunkPicker.querySelectorAll("[data-chunk-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      updatePrefs({ chunkSize: Number(btn.dataset.chunkChoice) });
      renderCurrentPosition(false);
      persistCurrentProgress();
    });
  });
  els.runnerSizeSlider.addEventListener("input", () => updatePrefs({ runnerFontSize: Number(els.runnerSizeSlider.value) }));
  els.bookSizeSlider.addEventListener("input", () => updatePrefs({ bookFontSize: Number(els.bookSizeSlider.value) }));
  els.toggleOrp.addEventListener("change", () => updatePrefs({ orpHighlight: els.toggleOrp.checked }));
  els.toggleWarmup.addEventListener("change", () => updatePrefs({ warmUp: els.toggleWarmup.checked }));
  els.toggleSmartBraking.addEventListener("change", () => {
    updatePrefs({ smartBraking: els.toggleSmartBraking.checked });
    renderProgressAndTime();
  });
  els.toggleRewindResume.addEventListener("change", () => updatePrefs({ rewindOnResume: els.toggleRewindResume.checked }));

  // Bookmarks form
  els.addBookmarkForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await addBookmarkAtCurrent(els.bookmarkLabelInput.value);
    els.bookmarkLabelInput.value = "";
  });

  // Library & import
  els.importFileBtn.addEventListener("click", () => els.fileImportInput.click());
  els.fileImportInput.addEventListener("change", async () => {
    if (els.fileImportInput.files?.length) {
      await handleImportedFiles(els.fileImportInput.files);
      els.fileImportInput.value = "";
    }
  });
  els.openPasteBtn.addEventListener("click", () => {
    closeModal("library-modal");
    openModal("paste-modal");
    els.pasteTitleInput.focus();
  });
  els.pasteForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const parsed = importPastedText(
        els.pasteTitleInput.value,
        els.pasteAuthorInput.value,
        els.pasteBodyInput.value
      );
      const tokenized = tokenizeChapters(parsed.chapters);
      const record = {
        id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: parsed.title,
        author: parsed.author,
        format: parsed.format,
        builtin: false,
        addedAt: Date.now(),
        wordCount: tokenized.words.length,
        chapters: parsed.chapters
      };
      await saveBook(record);
      await openBookById(record.id);
      els.pasteForm.reset();
      closeModal("paste-modal");
      showToast(`Imported "${record.title}"`);
    } catch (err) {
      showToast(err?.message || "Could not import pasted text");
    }
  });

  // Window drag-and-drop for files
  let dragCounter = 0;
  window.addEventListener("dragenter", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      dragCounter++;
      els.fileDropOverlay.hidden = false;
    }
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) els.fileDropOverlay.hidden = true;
  });
  window.addEventListener("drop", async (e) => {
    dragCounter = 0;
    els.fileDropOverlay.hidden = true;
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      await handleImportedFiles(e.dataTransfer.files);
    }
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "Escape") {
      ["settings-modal", "bookmarks-modal", "library-modal", "paste-modal"].forEach(closeModal);
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      togglePlayback();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      jumpToWord(state.wordIndex - 10);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      jumpToWord(state.wordIndex + 10);
    } else if (e.key === "b" || e.key === "B") {
      e.preventDefault();
      addBookmarkAtCurrent();
    } else if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      swapPanes(true);
    } else if (e.key === "[") {
      setWpm(state.prefs.wpm - 25);
    } else if (e.key === "]") {
      setWpm(state.prefs.wpm + 25);
    }
  });

  // Auto-save on page hide / unload
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      pausePlayback(true);
    }
  });
  window.addEventListener("beforeunload", () => {
    persistCurrentProgress();
  });

  setupStageBrake();
  setupPaneDragAndFlick();
  setupDividerResize();
}

/* ---------- Boot ---------- */
async function init() {
  applyPrefs();
  bindEvents();

  // Ensure built-in starter book exists in IndexedDB
  const existingStarter = await getBook(STARTER_BOOK_ID);
  if (!existingStarter) {
    const tok = tokenizeChapters(STARTER_BOOK_RAW.chapters);
    await saveBook({ ...STARTER_BOOK_RAW, wordCount: tok.words.length });
  }

  await openBookById(state.prefs.lastBookId || STARTER_BOOK_ID);

  // Register Service Worker for offline PWA support
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
