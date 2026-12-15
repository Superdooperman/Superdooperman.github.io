// Microphone recording + waveform drawing helpers. © 2026 Superdooperman

export function micSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
}

/** Starts recording. Resolves to {stop(): Promise<Blob>, cancel()} or throws a friendly Error. */
export async function startRecording() {
  if (!micSupported()) throw new Error('Recording is not supported in this browser.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'Microphone permission was denied.' : 'No microphone available.'); }
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  const mimeType = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.start(250);
  const release = () => stream.getTracks().forEach((t) => t.stop());
  return {
    stream,
    stop() {
      return new Promise((resolve) => {
        rec.onstop = () => { release(); resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' })); };
        try { rec.requestData(); } catch (e) { /* ignore */ }
        try { rec.stop(); } catch (e) { release(); resolve(new Blob(chunks)); }
      });
    },
    cancel() { try { rec.stop(); } catch (e) { /* ignore */ } release(); },
  };
}

let actx = null;
export function audioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!actx) actx = new AC();
  return actx;
}

export async function decode(arrayBuffer) {
  const ctx = audioCtx();
  if (!ctx) throw new Error('No AudioContext');
  return await new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(arrayBuffer.slice(0), resolve, reject);
    if (p && p.then) p.then(resolve, reject);
  });
}

/** Draws min/max envelope of an AudioBuffer (or a flat line if null). */
export function drawWave(canvas, buffer, color) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 320, hgt = canvas.clientHeight || 64;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, hgt);
  g.fillStyle = color || '#FF6B4A';
  const mid = hgt / 2;
  if (!buffer) { g.fillRect(0, mid - 1, w, 2); canvas.dataset.drawn = 'empty'; return; }
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / w));
  let peak = 0.01;
  for (let i = 0; i < data.length; i += 16) peak = Math.max(peak, Math.abs(data[i]));
  const scale = (mid - 2) / peak;
  for (let x = 0; x < w; x++) {
    let mn = 0, mx = 0;
    const start = x * step;
    for (let j = 0; j < step && start + j < data.length; j++) { const v = data[start + j]; if (v < mn) mn = v; if (v > mx) mx = v; }
    const y1 = mid - mx * scale, y2 = mid - mn * scale;
    g.fillRect(x, y1, 1, Math.max(1, y2 - y1));
  }
  canvas.dataset.drawn = 'wave';
}
