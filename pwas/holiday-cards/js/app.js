/**
 * Interactive 3D Holiday Cards App Controller
 * © 2026 Superdooperman
 */
import { THEME_LIST, getTheme } from "./themes/index.js";
import { parseCardParams, serializeCardParams, THEME_DEFAULTS } from "./engine/card-state.js";
import { HolidayAudio } from "./engine/audio.js";
import { HolidayStage } from "./engine/stage.js";
import { exportCardVideo, saveSnapshotPng, pickSupportedVideoMime } from "./engine/export.js";

const VALID_THEME_IDS = THEME_LIST.map((t) => t.id);

// Resize an uploaded image File into a crisp 512x512 center-cropped square canvas
async function fileToSquarePhoto(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  return {
    id: Math.random().toString(36).slice(2, 9),
    name: file.name || "Photo",
    canvas: c,
    thumbUrl: c.toDataURL("image/jpeg", 0.86)
  };
}

function initApp() {
  const state = parseCardParams(window.location.search, VALID_THEME_IDS);
  let photos = [];
  let photosEnabled = false;
  let currentBeat = "start";
  let activeLightboxIndex = -1;
  let exportAbort = null;
  let isExporting = false;

  const audio = new HolidayAudio();

  // DOM references
  const canvas = document.getElementById("stage-canvas");
  const btnMute = document.getElementById("btn-mute");
  const btnReplay = document.getElementById("btn-replay");
  const btnTopCustomize = document.getElementById("btn-top-customize");

  const introOverlay = document.getElementById("intro-overlay");
  const introName = document.getElementById("intro-name");
  const introSub = document.getElementById("intro-subtitle");

  const beatPrompt = document.getElementById("beat-prompt");

  const revealOverlay = document.getElementById("reveal-overlay");
  const revealHeadline = document.getElementById("reveal-headline");
  const revealMsg = document.getElementById("reveal-message");
  const revealSignoff = document.getElementById("reveal-signoff");
  const revealSignature = document.getElementById("reveal-signature");
  const revealHint = document.getElementById("reveal-hint");

  const creatorBar = document.getElementById("creator-bar");
  const quickNameInput = document.getElementById("quick-name-input");
  const btnQuickApply = document.getElementById("btn-quick-apply");
  const btnOpenSheet = document.getElementById("btn-open-sheet");

  const creatorSheet = document.getElementById("creator-sheet");
  const btnCloseSheet = document.getElementById("btn-close-sheet");
  const inputFrom = document.getElementById("input-from");
  const inputMsg = document.getElementById("input-msg");
  const themePicker = document.getElementById("theme-picker");
  const castPicker = document.getElementById("cast-picker");

  const photoToggleLabel = document.getElementById("photo-toggle-label");
  const togglePhotos = document.getElementById("toggle-photos");
  const photoUploadArea = document.getElementById("photo-upload-area");
  const inputPhotos = document.getElementById("input-photos");
  const photoThumbs = document.getElementById("photo-thumbs");

  const shareLinkGroup = document.getElementById("share-link-group");
  const btnCopyLink = document.getElementById("btn-copy-link");
  const btnNativeShare = document.getElementById("btn-native-share");
  const shareUrlPreview = document.getElementById("share-url-preview");

  const shareVideoGroup = document.getElementById("share-video-group");
  const btnExportVideo = document.getElementById("btn-export-video");
  const exportProgressWrap = document.getElementById("export-progress-wrap");
  const exportProgressBar = document.getElementById("export-progress-bar");
  const exportProgressText = document.getElementById("export-progress-text");
  const btnCancelExport = document.getElementById("btn-cancel-export");

  const btnSnapshotPng = document.getElementById("btn-snapshot-png");
  const btnSnapshotPngLink = document.getElementById("btn-snapshot-png-link");
  const toastEl = document.getElementById("toast");

  const lightbox = document.getElementById("photo-lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const btnLightboxPrev = document.getElementById("lightbox-prev");
  const btnLightboxNext = document.getElementById("lightbox-next");
  const btnLightboxClose = document.getElementById("lightbox-close");

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2800);
  }

  const stage = new HolidayStage(canvas, {
    onBeatAdvance(nextBeat) {
      advanceToBeat(nextBeat);
    },
    onPhotoTap(photoIndex) {
      audio.playPhotoPop();
      openLightbox(photoIndex);
    },
    onFirework() {
      audio.playFirework();
    },
    onFrame() {}
  });

  function getCardInfo() {
    const theme = getTheme(state.theme);
    return {
      theme: state.theme,
      from: state.from,
      msg: state.msg,
      cast: state.cast,
      headline: theme.headline,
      signoff: theme.signoff,
      introSubtitle: theme.introSubtitle
    };
  }

  function syncHudText() {
    const theme = getTheme(state.theme);
    introName.textContent = state.from;
    introSub.textContent = theme.introSubtitle;
    revealHeadline.textContent = theme.headline;
    revealMsg.textContent = state.msg;
    revealSignoff.textContent = theme.signoff;
    revealSignature.textContent = state.from;
    photoToggleLabel.textContent = theme.photoLabel;

    const hasActivePhotos = photosEnabled && photos.length > 0;
    revealHint.textContent = hasActivePhotos
      ? "Tap or drag for fireworks ✨ • " + theme.photoHint
      : "Tap or drag anywhere for fireworks ✨";

    // Sync inputs
    if (document.activeElement !== quickNameInput) quickNameInput.value = state.from;
    if (document.activeElement !== inputFrom) inputFrom.value = state.from;
    if (document.activeElement !== inputMsg) inputMsg.value = state.msg;

    // Sync URL bar & share preview
    const query = serializeCardParams(state, VALID_THEME_IDS);
    const fullUrl = window.location.origin + window.location.pathname + query;
    shareUrlPreview.textContent = fullUrl;
    try {
      window.history.replaceState(null, "", query);
    } catch (_) {}

    // Toggle zero-backend sharing mode (Link vs. Video Export)
    if (hasActivePhotos) {
      shareLinkGroup.hidden = true;
      shareVideoGroup.hidden = false;
    } else {
      shareLinkGroup.hidden = false;
      shareVideoGroup.hidden = true;
    }
  }

  function syncBeatUi() {
    const theme = getTheme(state.theme);
    const beatObj = theme.beats.find((b) => b.id === currentBeat) || theme.beats[0];

    introOverlay.classList.toggle("visible", currentBeat === "start");
    revealOverlay.classList.toggle("visible", currentBeat === "reveal");
    creatorBar.classList.toggle("visible", currentBeat === "reveal");
    btnReplay.hidden = currentBeat === "start";

    if (beatObj.prompt) {
      beatPrompt.textContent = beatObj.prompt;
      beatPrompt.hidden = false;
    } else {
      beatPrompt.hidden = true;
    }
  }

  function advanceToBeat(nextBeat, { silent = false } = {}) {
    currentBeat = nextBeat;
    stage.setBeat(nextBeat, false);
    syncBeatUi();

    if (!silent) {
      if (nextBeat === "gift") {
        audio.playChime();
      } else if (nextBeat === "reveal") {
        audio.playGiftOpen();
        audio.startMelody(state.theme);
        stage.spawnCelebrationVolley();
      }
    }
  }

  function renderThemePicker() {
    themePicker.innerHTML = "";
    for (const theme of THEME_LIST) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-btn" + (theme.id === state.theme ? " active" : "");
      btn.dataset.themeId = theme.id;
      btn.textContent = theme.badge;
      btn.addEventListener("click", () => selectTheme(theme.id));
      themePicker.appendChild(btn);
    }
  }

  function renderCastPicker() {
    const secondLabel = getTheme(state.theme).guestSecondLabel;
    const secondBtn = castPicker.querySelector("button[data-cast='santa']");
    if (secondBtn && secondLabel) secondBtn.textContent = secondLabel;
    castPicker.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.cast === state.cast);
    });
  }

  function renderPhotoThumbs() {
    photoThumbs.innerHTML = "";
    photos.forEach((p, idx) => {
      const wrap = document.createElement("div");
      wrap.className = "photo-thumb";
      const img = document.createElement("img");
      img.src = p.thumbUrl;
      img.alt = "Photo " + (idx + 1);
      img.addEventListener("click", () => openLightbox(idx));
      const del = document.createElement("button");
      del.type = "button";
      del.className = "thumb-del";
      del.textContent = "×";
      del.ariaLabel = "Remove photo " + (idx + 1);
      del.addEventListener("click", () => {
        photos.splice(idx, 1);
        stage.setPhotos(photos, photosEnabled);
        renderPhotoThumbs();
        syncHudText();
      });
      wrap.appendChild(img);
      wrap.appendChild(del);
      photoThumbs.appendChild(wrap);
    });
  }

  function selectTheme(newThemeId) {
    if (!VALID_THEME_IDS.includes(newThemeId)) return;
    const prevDefault = THEME_DEFAULTS[state.theme] ? THEME_DEFAULTS[state.theme].defaultMessage : "";
    state.theme = newThemeId;
    if (state.msg === prevDefault || !state.msg.trim()) {
      state.msg = THEME_DEFAULTS[newThemeId].defaultMessage;
    }
    audio.stopMelody();
    currentBeat = "start";
    stage.loadTheme(getTheme(state.theme), state, photos, photosEnabled);
    renderThemePicker();
    renderCastPicker();
    syncHudText();
    syncBeatUi();
  }

  // Lightbox controls
  function openLightbox(idx) {
    if (!photos.length) return;
    activeLightboxIndex = ((idx % photos.length) + photos.length) % photos.length;
    const p = photos[activeLightboxIndex];
    lightboxImg.src = p.thumbUrl;
    lightboxCaption.textContent = "Photo " + (activeLightboxIndex + 1) + " of " + photos.length;
    btnLightboxPrev.hidden = photos.length < 2;
    btnLightboxNext.hidden = photos.length < 2;
    lightbox.hidden = false;
  }

  function closeLightbox() {
    lightbox.hidden = true;
    activeLightboxIndex = -1;
  }

  btnLightboxClose.addEventListener("click", closeLightbox);
  btnLightboxPrev.addEventListener("click", () => openLightbox(activeLightboxIndex - 1));
  btnLightboxNext.addEventListener("click", () => openLightbox(activeLightboxIndex + 1));
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  // Beat prompt button click (accessible & easy tap fallback!)
  beatPrompt.addEventListener("click", () => {
    if (currentBeat === "start") advanceToBeat("gift");
    else if (currentBeat === "gift") advanceToBeat("reveal");
  });

  // Mute / Unmute toggle
  function updateMuteUi() {
    const muted = audio.isMuted();
    btnMute.textContent = muted ? "🔇 Muted" : "🔊 Sound";
    btnMute.setAttribute("aria-pressed", String(muted));
  }
  btnMute.addEventListener("click", () => {
    audio.toggleMute();
    updateMuteUi();
  });
  updateMuteUi();

  // Replay button
  btnReplay.addEventListener("click", () => {
    audio.stopMelody();
    advanceToBeat("start", { silent: true });
  });

  // Creator Sheet open/close
  function openSheet() {
    creatorSheet.classList.add("open");
    creatorSheet.setAttribute("aria-hidden", "false");
  }
  function closeSheet() {
    creatorSheet.classList.remove("open");
    creatorSheet.setAttribute("aria-hidden", "true");
  }
  btnOpenSheet.addEventListener("click", openSheet);
  btnTopCustomize.addEventListener("click", openSheet);
  btnCloseSheet.addEventListener("click", closeSheet);

  // Quick name bar
  btnQuickApply.addEventListener("click", () => {
    const val = quickNameInput.value.trim();
    if (val) {
      state.from = val.slice(0, 32);
      stage.setFrom(state.from);
      syncHudText();
      openSheet();
    } else {
      openSheet();
    }
  });

  // Live form bindings
  inputFrom.addEventListener("input", () => {
    state.from = inputFrom.value.trim().slice(0, 32) || "Mike";
    stage.setFrom(state.from);
    syncHudText();
  });

  inputMsg.addEventListener("input", () => {
    state.msg = inputMsg.value.trim().slice(0, 180) || THEME_DEFAULTS[state.theme].defaultMessage;
    syncHudText();
  });

  castPicker.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.cast = btn.dataset.cast;
      stage.setCast(state.cast);
      renderCastPicker();
      syncHudText();
    });
  });

  // Photo ornaments toggle & upload
  togglePhotos.addEventListener("change", () => {
    photosEnabled = togglePhotos.checked;
    photoUploadArea.hidden = !photosEnabled;
    stage.setPhotos(photos, photosEnabled);
    syncHudText();
  });

  inputPhotos.addEventListener("change", async () => {
    const files = Array.from(inputPhotos.files || []);
    if (!files.length) return;
    const remaining = Math.max(0, 6 - photos.length);
    const toProcess = files.slice(0, remaining);
    for (const f of toProcess) {
      try {
        const photo = await fileToSquarePhoto(f);
        photos.push(photo);
      } catch (err) {
        console.warn("Could not load photo:", err);
      }
    }
    inputPhotos.value = "";
    if (!photosEnabled && photos.length > 0) {
      photosEnabled = true;
      togglePhotos.checked = true;
      photoUploadArea.hidden = false;
    }
    stage.setPhotos(photos, photosEnabled);
    renderPhotoThumbs();
    syncHudText();
    showToast("Added " + toProcess.length + " photo" + (toProcess.length === 1 ? "" : "s") + "!");
  });

  // Copy Link
  btnCopyLink.addEventListener("click", async () => {
    const url = shareUrlPreview.textContent;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Shareable link copied!");
    } catch (_) {
      showToast("Link ready in address bar!");
    }
  });

  // Native Share
  if (typeof navigator.share === "function") {
    btnNativeShare.hidden = false;
    btnNativeShare.addEventListener("click", async () => {
      try {
        await navigator.share({
          title: getTheme(state.theme).headline + " from " + state.from,
          text: state.msg,
          url: shareUrlPreview.textContent
        });
      } catch (_) {}
    });
  } else {
    btnNativeShare.hidden = true;
  }

  // Snapshot PNG (both buttons)
  const handleSnapshot = async () => {
    try {
      const res = await saveSnapshotPng(canvas, getCardInfo(), currentBeat);
      showToast("Saved " + res.filename);
    } catch (err) {
      showToast("Snapshot failed: " + err.message);
    }
  };
  btnSnapshotPng.addEventListener("click", handleSnapshot);
  btnSnapshotPngLink.addEventListener("click", handleSnapshot);

  // Client-side Video Export
  btnExportVideo.addEventListener("click", async () => {
    if (isExporting) return;
    if (!pickSupportedVideoMime()) {
      showToast("Video recording unavailable here — use Save Snapshot PNG!");
      return;
    }
    isExporting = true;
    exportAbort = new AbortController();
    btnExportVideo.disabled = true;
    exportProgressWrap.hidden = false;
    exportProgressBar.style.width = "0%";
    exportProgressText.textContent = "Recording card reveal… 0%";

    try {
      const res = await exportCardVideo({
        webglCanvas: canvas,
        cardInfo: getCardInfo(),
        setBeat: (b, instant) => {
          currentBeat = b;
          stage.setBeat(b, instant);
          syncBeatUi();
        },
        spawnVolley: () => stage.spawnCelebrationVolley(),
        onProgress: (pct) => {
          const whole = Math.round(pct * 100);
          exportProgressBar.style.width = whole + "%";
          exportProgressText.textContent = "Recording card reveal… " + whole + "%";
        },
        durationMs: 6000,
        signal: exportAbort.signal
      });
      showToast("Video ready: " + res.filename);
    } catch (err) {
      if (err.message !== "Video export cancelled") {
        showToast(err.message || "Export failed");
      } else {
        showToast("Video export cancelled");
      }
    } finally {
      isExporting = false;
      btnExportVideo.disabled = false;
      exportProgressWrap.hidden = true;
      exportAbort = null;
    }
  });

  btnCancelExport.addEventListener("click", () => {
    if (exportAbort) exportAbort.abort();
  });

  // Initial load
  renderThemePicker();
  renderCastPicker();
  stage.loadTheme(getTheme(state.theme), state, photos, photosEnabled);
  syncHudText();
  syncBeatUi();

  // Clean inspection hook for automated verification
  window.__holidayApp = {
    getState: () => ({ ...state, currentBeat, photosEnabled, photoCount: photos.length, muted: audio.isMuted() }),
    advanceToBeat,
    selectTheme,
    openLightbox,
    closeLightbox,
    closeSheet,
    openSheet,
    spawnCelebrationVolley: () => stage.spawnCelebrationVolley()
  };
}

window.addEventListener("DOMContentLoaded", initApp);
