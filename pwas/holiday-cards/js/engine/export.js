/**
 * Client-side Video Export (MediaRecorder MP4/WebM) & Snapshot PNG fallback.
 * Composites WebGL stage + 2D HUD greeting overlay onto an offscreen canvas.
 * © 2026 Superdooperman
 */

export function pickSupportedVideoMime() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return null;
  }
  const candidates = [
    { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm;codecs=vp8", ext: "webm" },
    { mime: "video/webm", ext: "webm" }
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    } catch (_) {}
  }
  return null;
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawCompositeFrame(targetCtx, webglCanvas, cardInfo, width, height, beatId = "reveal") {
  // Draw WebGL canvas scaled cleanly to cover target dimensions
  targetCtx.fillStyle = "#071024";
  targetCtx.fillRect(0, 0, width, height);
  try {
    targetCtx.drawImage(webglCanvas, 0, 0, width, height);
  } catch (_) {}

  // Top subtle readability gradient
  const topGrad = targetCtx.createLinearGradient(0, 0, 0, height * 0.42);
  topGrad.addColorStop(0, "rgba(4, 10, 26, 0.58)");
  topGrad.addColorStop(0.6, "rgba(4, 10, 26, 0.18)");
  topGrad.addColorStop(1, "rgba(4, 10, 26, 0)");
  targetCtx.fillStyle = topGrad;
  targetCtx.fillRect(0, 0, width, height * 0.42);

  targetCtx.save();
  targetCtx.textAlign = "center";

  const scale = Math.min(width, height) / 400;

  if (beatId === "start") {
    targetCtx.shadowColor = "rgba(255, 196, 60, 0.7)";
    targetCtx.shadowBlur = 18 * scale;
    targetCtx.fillStyle = "#ffe388";
    targetCtx.font = "italic 700 " + Math.round(44 * scale) + "px Georgia, serif";
    targetCtx.fillText(cardInfo.from || "Mike", width / 2, height * 0.14);

    targetCtx.shadowBlur = 8 * scale;
    targetCtx.shadowColor = "rgba(0, 0, 0, 0.8)";
    targetCtx.fillStyle = "#ffffff";
    targetCtx.font = "600 " + Math.round(18 * scale) + "px system-ui, sans-serif";
    targetCtx.fillText(cardInfo.introSubtitle || "left you a holiday surprise", width / 2, height * 0.19);
  } else if (beatId === "reveal") {
    // Gold italic serif greeting
    targetCtx.shadowColor = "rgba(255, 185, 40, 0.75)";
    targetCtx.shadowBlur = 20 * scale;
    targetCtx.fillStyle = "#ffe184";
    targetCtx.font = "italic 700 " + Math.round(38 * scale) + "px Georgia, serif";
    targetCtx.fillText(cardInfo.headline || "Merry Christmas!", width / 2, height * 0.105);

    // Custom message
    targetCtx.shadowColor = "rgba(0, 0, 0, 0.85)";
    targetCtx.shadowBlur = 10 * scale;
    targetCtx.fillStyle = "#f4f8ff";
    targetCtx.font = "600 " + Math.round(17 * scale) + "px system-ui, sans-serif";
    const lines = wrapLines(targetCtx, cardInfo.msg || "", width * 0.84);
    let y = height * 0.155;
    for (const ln of lines.slice(0, 3)) {
      targetCtx.fillText(ln, width / 2, y);
      y += 23 * scale;
    }

    // Signoff + glowing signature
    targetCtx.fillStyle = "rgba(235, 244, 255, 0.9)";
    targetCtx.font = "italic 500 " + Math.round(16 * scale) + "px Georgia, serif";
    targetCtx.fillText(cardInfo.signoff || "with love,", width / 2, y + 6 * scale);

    targetCtx.shadowColor = "rgba(255, 190, 60, 0.95)";
    targetCtx.shadowBlur = 26 * scale;
    targetCtx.fillStyle = "#ffe694";
    targetCtx.font = "italic 700 " + Math.round(46 * scale) + "px Georgia, serif";
    targetCtx.fillText(cardInfo.from || "Mike", width / 2, y + 52 * scale);
  }

  // Subtle footer credit
  targetCtx.shadowBlur = 4;
  targetCtx.shadowColor = "rgba(0,0,0,0.8)";
  targetCtx.fillStyle = "rgba(255, 255, 255, 0.55)";
  targetCtx.font = "500 " + Math.round(11 * scale) + "px system-ui, sans-serif";
  targetCtx.fillText("© 2026 Superdooperman", width / 2, height - 14 * scale);

  targetCtx.restore();
}

export function triggerFileDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function saveSnapshotPng(webglCanvas, cardInfo, beatId = "reveal") {
  const w = webglCanvas.width || 780;
  const h = webglCanvas.height || 1688;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  drawCompositeFrame(ctx, webglCanvas, cardInfo, w, h, beatId);

  const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Failed to encode snapshot PNG");

  const safeName = (cardInfo.from || "card").replace(/[^a-z0-9_-]/gi, "-").toLowerCase();
  const filename = "holiday-card-" + (cardInfo.theme || "christmas") + "-" + safeName + ".png";
  triggerFileDownload(blob, filename);
  return { blob, filename, width: w, height: h };
}

export async function exportCardVideo({
  webglCanvas,
  cardInfo,
  setBeat,
  spawnVolley,
  onProgress,
  durationMs = 6800,
  signal
}) {
  const chosen = pickSupportedVideoMime();
  if (!chosen) {
    throw new Error("MediaRecorder video export is not supported in this browser. Use Save Snapshot PNG instead.");
  }

  const aspect = (webglCanvas.width || 390) / Math.max(1, webglCanvas.height || 844);
  const outW = aspect < 1 ? 540 : 960;
  const outH = Math.round(outW / aspect);

  const comp = document.createElement("canvas");
  comp.width = outW;
  comp.height = outH;
  const ctx = comp.getContext("2d");

  const stream = comp.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: 2_500_000
  });

  const chunks = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise((resolve, reject) => {
    recorder.onerror = (ev) => reject(ev.error || new Error("Video recording error"));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chosen.mime });
      const safeName = (cardInfo.from || "card").replace(/[^a-z0-9_-]/gi, "-").toLowerCase();
      const filename = "holiday-card-" + (cardInfo.theme || "christmas") + "-" + safeName + "." + chosen.ext;
      resolve({ blob, mimeType: chosen.mime, ext: chosen.ext, filename });
    };
  });

  // Start automated 3-beat choreography
  let activeBeat = "start";
  setBeat("start", true);
  recorder.start(250);

  const startTime = performance.now();
  let triggeredGift = false;
  let triggeredReveal = false;
  let triggeredVolley2 = false;

  await new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== "inactive") {
        try { recorder.stop(); } catch (_) {}
      }
      resolve();
    };
    if (signal) {
      signal.addEventListener("abort", finish, { once: true });
    }
    const tick = () => {
      if (finished || (signal && signal.aborted)) {
        finish();
        return;
      }
      const elapsed = performance.now() - startTime;
      const pct = Math.min(1, elapsed / durationMs);
      if (onProgress) onProgress(pct);

      if (elapsed >= 1300 && !triggeredGift) {
        triggeredGift = true;
        activeBeat = "gift";
        setBeat("gift", false);
      }
      if (elapsed >= 2700 && !triggeredReveal) {
        triggeredReveal = true;
        activeBeat = "reveal";
        setBeat("reveal", false);
        if (spawnVolley) spawnVolley();
      }
      if (elapsed >= 4700 && !triggeredVolley2) {
        triggeredVolley2 = true;
        if (spawnVolley) spawnVolley();
      }

      drawCompositeFrame(ctx, webglCanvas, cardInfo, outW, outH, activeBeat);

      if (elapsed >= durationMs) {
        finish();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

  if (signal && signal.aborted) {
    throw new Error("Video export cancelled");
  }

  const result = await donePromise;
  triggerFileDownload(result.blob, result.filename);
  return result;
}
