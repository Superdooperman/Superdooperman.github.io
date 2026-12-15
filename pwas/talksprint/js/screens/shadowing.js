// Shadowing: play native, record yourself, compare waveforms, self-rate. © 2026 Superdooperman
import { h, btn, topbar, toast, asrAvailable, listen, similarity, registerBadge, put, swap, tl, langName, jt } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { micSupported, startRecording, decode, drawWave } from '../recorder.js';

function pickLines(mod) {
  const p = store.progress();
  // most recently introduced first (2–3 lines you just learned); fall back to the first unit
  const recent = Object.entries(p.introduced).sort((a, b) => b[1] - a[1]).map(([id]) => mod.sentenceById.get(id)).filter(Boolean)
    .filter((s) => s.register !== 'banmal');
  const lines = recent.slice(0, 3);
  if (lines.length < 3) for (const s of mod.sentencesOrdered) { if (lines.length >= 3) break; if (!lines.includes(s) && s.register !== 'banmal') lines.push(s); }
  return lines;
}

export function render(app) {
  const mod = app.mod;
  const p = store.progress();
  const rom = store.settings().romanization;
  const lines = pickLines(mod);
  const root = h('div.screen.shadowing');
  put(root, topbar('Shadowing', { close: true, parent: 'today' }));
  if (!lines.length) { put(root, h('div.card.empty', null, h('p', null, 'No lines available yet.'))); return root; }

  let idx = 0, recorder = null, takeUrl = null, nativeBuf = null, rated = 0;
  const cleanups = [];
  const chips = h('div.chips');
  const stage = h('div.card.shadow-card', { 'data-test': 'shadow-card' });
  const nativeCanvas = h('canvas.wave.native', { 'data-test': 'wave-native', 'aria-label': 'Native waveform' });
  const mineCanvas = h('canvas.wave.mine', { 'data-test': 'wave-mine', 'aria-label': 'Your waveform' });
  const takeSlot = h('div.take', { 'data-test': 'take' });
  const status = h('p.muted.small.center', { 'data-test': 'rec-status' });
  const asrOut = h('div.heard');
  const recBtn = btn('⏺ Record', () => toggleRec(), 'primary big', { 'data-test': 'record' });
  const rateRow = h('div.rates3');

  const drawNative = async (s) => {
    nativeBuf = null;
    drawWave(nativeCanvas, null, '#1FA39A');
    const path = audio.pick(s.audio);
    if (!path) return;
    try { nativeBuf = await decode(await audio.fetchArrayBuffer(path)); drawWave(nativeCanvas, nativeBuf, '#1FA39A'); } catch (e) { /* missing audio: keep flat line */ }
  };

  const select = (i) => {
    idx = i;
    if (recorder) { recorder.cancel(); recorder = null; }
    if (takeUrl) { URL.revokeObjectURL(takeUrl); takeUrl = null; }
    const s = lines[idx];
    [...chips.children].forEach((c, k) => c.classList.toggle('sel', k === idx));
    swap(takeSlot, h('p.muted.small', null, 'Your recording will appear here.'));
    drawWave(mineCanvas, null, '#FF6B4A');
    asrOut.textContent = '';
    status.textContent = micSupported() ? 'Play the native line, then record yourself saying it the same way.' : '🎙️ No microphone recording in this browser — shadow aloud along with the audio instead.';
    recBtn.disabled = !micSupported();
    recBtn.textContent = '⏺ Record';
    swap(rateRow, ...[['Nailed it', 3, 'good'], ['Close', 2, 'mid'], ['Again', 1, 'again']].map(([label, v, cls]) => btn(label, () => rate(v), 'rate3 ' + cls, { 'data-test': 'self-' + v })));
    swap(stage, 
      h('div.ko.big', { lang: tl() }, jt(s)),
      rom && s.romanization ? h('div.rom', null, s.romanization) : null,
      h('div.tr', null, s.translation),
      h('div.badges', null, registerBadge(s.register)),
      h('div.wave-wrap', null, h('small', null, 'Native'), nativeCanvas, h('small', null, 'You'), mineCanvas),
      h('div.row.center', null, btn('▶ Native', () => audio.play(s.audio, { text: s.text }), 'ghost', { 'data-test': 'play-native' }), recBtn),
      status, takeSlot, asrOut,
      asrAvailable() ? btn('🎤 Check with speech recognition', async () => {
        asrOut.textContent = 'Listening…';
        const alts = await listen(mod.tts.fallbackLocale);
        if (!alts || !alts.length) { asrOut.textContent = 'Didn’t catch that.'; return; }
        const best = alts.map((a) => ({ a, s: similarity(a, s.text) })).sort((x, y) => y.s - x.s)[0];
        swap(asrOut, 'Heard: ', h('span', { lang: tl() }, best.a), best.s >= 0.8 ? h('span.ok', null, ' ✓ matches') : h('span.warn', null, ' — not quite the same words'));
      }, 'ghost small') : null,
      h('p.muted.small.center', null, 'How close was it?'), rateRow);
    requestAnimationFrame(() => { drawWave(nativeCanvas, null, '#1FA39A'); drawWave(mineCanvas, null, '#FF6B4A'); drawNative(s); });
    audio.play(s.audio, { text: s.text });
  };

  const toggleRec = async () => {
    if (recorder) {
      const r = recorder; recorder = null;
      recBtn.classList.remove('rec');
      recBtn.textContent = '⏺ Record again';
      status.textContent = 'Compare: play native, then yours.';
      const blob = await r.stop();
      if (takeUrl) URL.revokeObjectURL(takeUrl);
      takeUrl = URL.createObjectURL(blob);
      const s = lines[idx];
      const mine = h('audio.my-take', { controls: true, src: takeUrl, 'data-test': 'my-take' });
      swap(takeSlot, mine, h('div.row.center', null,
        btn('▶ Native', () => audio.play(s.audio, { text: s.text }), 'ghost small'),
        btn('▶ Mine', () => { audio.stop(); mine.currentTime = 0; mine.play().catch(() => {}); }, 'ghost small', { 'data-test': 'play-mine' }),
        btn('▶ Both', async () => { await audio.play(s.audio, { text: s.text }); mine.currentTime = 0; mine.play().catch(() => {}); }, 'ghost small')));
      try { const buf = await decode(await blob.arrayBuffer()); drawWave(mineCanvas, buf, '#FF6B4A'); }
      catch (e) { drawWave(mineCanvas, null, '#FF6B4A'); mineCanvas.dataset.drawn = 'unavailable'; }
      return;
    }
    audio.stop();
    try {
      recorder = await startRecording();
      recBtn.classList.add('rec');
      recBtn.textContent = '⏹ Stop';
      status.textContent = 'Recording… say the line now.';
    } catch (e) {
      status.textContent = '🎙️ ' + e.message + ' You can still shadow aloud with the native audio.';
      toast(e.message);
    }
  };

  const rate = (v) => {
    const s = lines[idx];
    const cur = p.shadow[s.id] || { n: 0 };
    p.shadow[s.id] = { n: cur.n + 1, last: store.now(), rating: v };
    rated++;
    store.save();
    if (v === 1) { toast('Again — listen once more, then record.'); select(idx); return; }
    if (idx < lines.length - 1) select(idx + 1);
    else showEnd();
  };

  let ended = false;
  const showEnd = () => {
    ended = true;
    if (recorder) { recorder.cancel(); recorder = null; }
    swap(stage, h('div.end-card', { 'data-test': 'shadow-done' }, h('div.big-emoji', null, '🎙️'), h('h2', null, 'Shadowing done'),
      h('p.muted', null, rated + ' take' + (rated === 1 ? '' : 's') + ' rated. Shadowing trains rhythm and intonation — the stuff that makes you understandable.'),
      btn(app.sprint ? 'Continue sprint →' : 'Done', () => app.finish('shadowing'), 'primary big', { 'data-test': 'finish' })));
  };

  lines.forEach((s, i) => put(chips, h('button.chip', { type: 'button', lang: tl(), 'data-test': 'line-chip', onclick: () => select(i) }, s.text.length > 14 ? s.text.slice(0, 13) + '…' : s.text)));
  put(root, h('p.muted', null, 'Pick a line · play native · record · compare.'), chips, stage,
    h('div.actions', null, btn('Finish', () => showEnd(), 'ghost', { 'data-test': 'shadow-finish' })));
  select(0);
  cleanups.push(() => { if (recorder) recorder.cancel(); if (takeUrl) URL.revokeObjectURL(takeUrl); });
  // mid-recording (or an unrated take) -> confirm; ratings given so far are already saved
  return { el: root, inProgress: () => !ended && (!!recorder || !!takeUrl), savePartial() { store.flush(); }, destroy() { cleanups.forEach((f) => f()); } };
}
