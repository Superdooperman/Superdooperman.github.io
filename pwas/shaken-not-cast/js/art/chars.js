// Character art drawn in code from the locked palette. Big-head caricatures.
// Portraits are 32x32; figures are ~16x28 with feet at (x, y).
import * as C from '../engine/palette.js';

const TONE = { light: [C.SK3, C.SK2], mid: [C.SK2, C.SK1], deep: [C.SK1, C.SK0] };

export const CHARS = {
  rob: { name: 'ROB (007)', tone: 'light', jaw: 'sharp', hair: 'fringe', hc: [C.HR0, C.SK0], outfit: 'tux', brows: 'brood', lids: true, stubble: true, nameC: C.GD2 },
  quentin: { name: 'QUENTIN', tone: 'mid', jaw: 'round', hair: 'balding', hc: [C.GY1, C.WH0], outfit: 'cardigan', oc: [C.GD0, C.GD1], glasses: true, brows: 'annoyed', nameC: C.TB2 },
  n: { name: 'N', tone: 'mid', jaw: 'soft', hair: 'crop', hc: [C.GY1, C.WH0], outfit: 'suit', oc: [C.NV0, C.NV1], earrings: true, brows: 'neutral', nameC: C.GY1 },
  penny: { name: 'PENNY MONEYFEATHER', tone: 'deep', jaw: 'soft', hair: 'bun', hc: [C.HR0, C.SK0], outfit: 'cardigan', oc: [C.PU1, C.PK1], glasses: true, quill: true, lids: true, brows: 'neutral', nameC: C.PK1 },
  mono: { name: 'DR. MONOLOGUE', tone: 'light', jaw: 'round', hair: 'bald', outfit: 'nehru', oc: [C.GY1, C.WH0], monocle: true, brows: 'annoyed', nameC: C.RD2 },
  brim: { name: 'BRIM', tone: 'mid', jaw: 'square', hair: 'bowler', hc: [C.SIL, C.GY1], outfit: 'suit', oc: [C.NV0, C.NV1], brows: 'annoyed', nameC: C.GY1 },
  gnasher: { name: 'GNASHER', tone: 'light', jaw: 'square', hair: 'buzz', hc: [C.HR0, C.SK0], outfit: 'suit', oc: [C.OL0, C.NV0], teeth: true, brows: 'annoyed', nameC: C.GY1 },
  viva: { name: 'VIVA GAMBIT', tone: 'light', jaw: 'soft', hair: 'long', hc: [C.GD0, C.GD1], outfit: 'collar', oc: [C.CG1, C.CG2], bigEyes: true, brows: 'raised', nameC: C.CG2, pin: true },
  dunya: { name: 'DUNYA SANDS', tone: 'mid', jaw: 'soft', hair: 'braid', hc: [C.HR0, C.SK0], outfit: 'flight', oc: [C.GD0, C.WH0], goggles: true, brows: 'neutral', nameC: C.GD2 },
  flo: { name: 'FLO NIGHTSHADE', tone: 'light', jaw: 'soft', hair: 'pixie', hc: [C.HR1, C.GD2], outfit: 'racing', oc: [C.RD1, C.WH0], freckles: true, brows: 'happy', nameC: C.RD2 },
  marlowe: { name: 'MARLOWE QUILL', tone: 'mid', jaw: 'soft', hair: 'ponytail', hc: [C.HR0, C.SK0], outfit: 'turtleneck', oc: [C.PU1, C.PK1], lids: true, brows: 'neutral', nameC: C.PK1 },
  zee: { name: 'ZEE STARLING', tone: 'deep', jaw: 'soft', hair: 'puff', hc: [C.HR0, C.SK0], outfit: 'bomber', oc: [C.TB1, C.TB2], headphones: true, brows: 'happy', nameC: C.TB2 },
  cat: { name: 'THE CAT', nameC: C.WH0 },
};

const JAW = {
  sharp: [5, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 7, 6, 5, 4, 3],
  round: [5, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 7, 6, 5, 3],
  square: [7, 8, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 9, 9, 8, 7, 6],
  soft: [5, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 7, 6, 5, 4, 3, 2],
};

// Draw fn twice: 4 offset passes in OL0 (outline), then real colours.
export function outlined(g, fn) {
  if (!g.sil) {
    g.sil = C.OL0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.push(dx, dy); fn(); g.pop(); }
    g.sil = null;
  }
  fn();
}

function head(g, jaw, skin, shade) {
  const t = JAW[jaw];
  t.forEach((hw, r) => {
    const y = 5 + r;
    g.rect(16 - hw, y, hw * 2, 1, skin);
    g.rect(16 + hw - 2, y, 2, 1, shade); // right-side shade
  });
}

function hairBack(g, s) {
  const [h, hl] = s.hc || [C.HR0, C.SK0];
  if (s.hair === 'long') { g.rect(5, 8, 22, 18, h); g.rect(4, 14, 3, 12, h); g.rect(25, 14, 3, 12, h); }
  if (s.hair === 'ponytail') { g.rect(23, 7, 4, 4, h); g.rect(25, 9, 3, 12, h); g.px(26, 10, hl); }
  if (s.hair === 'braid') { g.rect(23, 12, 4, 13, h); [14, 17, 20, 23].forEach(y => g.rect(24, y, 2, 1, hl)); }
  if (s.hair === 'puff') { g.circle(16, 6, 10, h); }
  if (s.hair === 'bun') { g.circle(16, 3, 4, h); }
}

function hairFront(g, s, t = 0) {
  const [h, hl] = s.hc || [C.HR0, C.SK0];
  switch (s.hair) {
    case 'fringe': // Rob: tall messy quiff, moody jagged fringe falling over the brow
      g.ellipse(16, 7, 10, 4, h);
      g.ellipse(17, 3, 8, 4, h);
      g.rect(11, -1, 3, 2, h); g.rect(18, -2, 4, 2, h); g.rect(23, 0, 2, 2, h);
      g.rect(6, 7, 3, 7, h); g.rect(23, 7, 3, 6, h);
      g.tri(6, 6, 13, 6, 8, 14, h); g.tri(11, 6, 18, 6, 13, 12, h); g.tri(16, 6, 22, 6, 19, 10, h); g.tri(20, 6, 26, 6, 24, 11, h);
      g.rect(14, 1, 6, 1, hl); g.rect(12, 3, 3, 1, hl); g.px(19, -1, hl); g.px(9, 8, hl); g.px(10, 9, hl); g.px(14, 8, hl);
      break;
    case 'balding':
      g.rect(6, 8, 3, 7, h); g.rect(23, 8, 3, 7, h); g.rect(9, 5, 3, 2, h); g.rect(20, 5, 3, 2, h);
      g.px(7, 9, hl); break;
    case 'crop':
      g.ellipse(16, 7, 10, 4, h); g.rect(6, 7, 3, 6, h); g.rect(23, 7, 3, 6, h); g.rect(10, 4, 6, 1, hl); break;
    case 'bun':
      g.ellipse(16, 7, 10, 4, h); g.rect(6, 7, 2, 7, h); g.rect(24, 7, 2, 7, h); g.rect(12, 5, 5, 1, hl); g.px(14, 1, hl); break;
    case 'bald':
      g.px(11, 7, C.WH0); g.px(12, 6, C.WH0); g.rect(6, 12, 2, 4, C.GY1); g.rect(24, 12, 2, 4, C.GY1); break;
    case 'bowler':
      g.ellipse(16, 5, 8, 4, C.SIL); g.rect(8, 3, 16, 5, C.SIL); g.rect(4, 7, 24, 2, C.GY1); g.rect(9, 6, 14, 1, C.NV0); g.px(10, 4, C.NV1); break;
    case 'buzz':
      g.rect(7, 5, 18, 4, h); g.rect(9, 4, 14, 1, h); g.rect(10, 5, 2, 1, hl); g.rect(14, 5, 2, 1, hl); g.rect(18, 5, 2, 1, hl); break;
    case 'long':
      g.ellipse(16, 7, 11, 5, h); g.tri(5, 7, 15, 6, 6, 15, h); g.tri(17, 6, 27, 7, 26, 15, h);
      g.rect(9, 4, 6, 1, hl); g.px(8, 6, hl); g.px(7, 8, hl); g.rect(24, 16, 1, 6, hl); g.rect(6, 16, 1, 6, hl); break;
    case 'braid':
      g.ellipse(16, 7, 10, 4, h); g.rect(6, 7, 2, 7, h); g.rect(24, 7, 2, 8, h); g.rect(11, 4, 6, 1, hl); break;
    case 'pixie':
      g.ellipse(16, 6, 10, 4, h); g.rect(6, 6, 3, 7, h); g.rect(23, 6, 3, 5, h);
      g.tri(8, 6, 16, 6, 9, 11, h); g.tri(16, 6, 21, 6, 19, 10, h);
      g.px(9, 3, h); g.px(13, 2, h); g.px(20, 2, h); g.rect(11, 4, 5, 1, hl); g.px(18, 4, hl); break;
    case 'ponytail':
      g.ellipse(16, 7, 10, 4, h); g.rect(6, 7, 2, 6, h); g.rect(24, 7, 2, 6, h); g.rect(10, 4, 7, 1, hl); g.rect(17, 5, 4, 1, hl); break;
    case 'puff':
      g.ellipse(16, 8, 10, 3, h); g.rect(6, 8, 2, 5, h); g.rect(24, 8, 2, 5, h);
      for (let i = 0; i < 7; i++) g.px(9 + i * 2 + (t & 1), -1 + ((i * 5) % 4), hl);
      break;
  }
}

function outfit(g, s) {
  const [o1, o2] = s.oc || [C.NV0, C.NV1];
  g.rect(5, 26, 22, 6, o1); g.rect(7, 25, 18, 1, o1);
  switch (s.outfit) {
    case 'tux':
      g.rect(5, 26, 22, 6, C.SIL); g.rect(7, 25, 18, 1, C.SIL);
      g.tri(12, 25, 20, 25, 16, 31, C.WH0);
      g.tri(13, 26, 16, 27, 13, 28, C.SIL); g.tri(19, 26, 16, 27, 19, 28, C.SIL); g.px(16, 27, C.NV0);
      g.px(8, 27, C.NV0); g.px(23, 27, C.NV0); break;
    case 'cardigan': g.tri(13, 25, 19, 25, 16, 31, C.WH0); g.rect(15, 28, 2, 4, o2); g.px(15, 30, C.GD2); break;
    case 'suit': g.tri(12, 25, 20, 25, 16, 31, C.WH0); g.rect(15, 26, 2, 6, C.RD0); break;
    case 'nehru': g.rect(13, 25, 6, 2, o2); g.rect(16, 27, 1, 5, C.NV1); g.px(16, 28, C.GD2); g.px(16, 30, C.GD2); break;
    case 'collar': g.rect(12, 24, 8, 3, o2); g.rect(13, 25, 6, 1, o1); if (s.pin) { g.px(20, 28, C.WH0); g.px(20, 27, C.WH0); g.px(19, 29, C.WH0); g.px(21, 29, C.WH0); } break;
    case 'flight': g.rect(10, 24, 12, 3, o2); g.rect(15, 27, 2, 5, C.GD1); g.px(9, 28, C.GD2); break;
    case 'racing': g.rect(13, 26, 6, 6, o2); g.rect(14, 26, 4, 6, o1); g.rect(6, 28, 3, 1, o2); g.rect(23, 28, 3, 1, o2); g.rect(12, 24, 8, 2, o1); break;
    case 'turtleneck': g.rect(12, 22, 8, 4, o1); g.rect(12, 23, 8, 1, o2); break;
    case 'bomber': g.rect(11, 24, 10, 2, C.GD1); g.rect(16, 26, 1, 6, C.GD2); g.rect(8, 28, 3, 2, C.GD2); g.px(22, 28, C.PK1); break;
  }
}

function brows(g, kind, c) {
  const B = {
    neutral: [[9, 11], [10, 11], [11, 11], [12, 11]],
    brood: [[9, 10], [10, 10], [11, 11], [12, 12]],
    annoyed: [[9, 10], [10, 11], [11, 11], [12, 12]],
    raised: [[9, 10], [10, 9], [11, 9], [12, 10]],
    happy: [[9, 11], [10, 10], [11, 10], [12, 11]],
    shock: [[9, 9], [10, 9], [11, 9], [12, 9]],
  }[kind] || [];
  for (const [x, y] of B) { g.px(x, y, c); g.px(31 - x, y, c); }
}

const MOOD_BROW = { annoyed: 'annoyed', happy: 'happy', shock: 'shock', smug: 'raised', sad: 'brood', brood: 'brood', eyebrow: 'eyebrow' };

// portrait(g, x, y, id, {mood, talk, t, scale, sparkle})
export function portrait(g, x, y, id, o = {}) {
  const s = CHARS[id];
  if (!s) return;
  g.push(x, y, o.scale || 1);
  if (id === 'cat') { catFace(g, o); g.pop(); return; }
  const [skin, shade] = TONE[s.tone];
  outlined(g, () => {
    hairBack(g, s);
    g.rect(13, 21, 6, 5, shade); // neck
    outfit(g, s);
    head(g, s.jaw, skin, shade);
    g.rect(6, 13, 2, 4, skin); g.rect(24, 13, 2, 4, shade); // ears
    hairFront(g, s, o.t ? Math.floor(o.t * 2) : 0);
    if (s.headphones) { g.rect(4, 11, 4, 7, C.GY1); g.rect(24, 11, 4, 7, C.GY1); g.rect(7, 2, 18, 2, C.GY1); }
  });
  if (g.sil) { g.pop(); return; }
  // face
  const mood = o.mood || 'neutral';
  const browC = s.hair === 'bald' || s.hair === 'balding' ? C.GY1 : (s.hc ? s.hc[0] : C.HR0);
  if (mood === 'eyebrow') { brows(g, 'brood', browC); g.px(19, 8, browC); g.px(20, 7, browC); g.px(21, 7, browC); g.px(22, 8, browC); g.rect(19, 10, 4, 2, skin); }
  else brows(g, MOOD_BROW[mood] || s.brows, browC);
  const eyeY = 13;
  for (const ex of [10, 19]) {
    g.rect(ex, eyeY, 3, 2, C.WH0);
    g.rect(ex + 1, eyeY, 1, 2, C.SIL);
    if (s.bigEyes) { g.rect(ex, eyeY - 1, 3, 1, C.WH0); g.px(ex + 1, eyeY - 1, C.SIL); g.px(ex + 2, eyeY - 1, C.WH0); }
    if (s.lids && mood !== 'shock') g.rect(ex, eyeY, 3, 1, shade);
  }
  if (s.glasses) { for (const ex of [9, 18]) { g.rect(ex, 12, 5, 1, C.GY1); g.rect(ex, 15, 5, 1, C.GY1); g.rect(ex, 12, 1, 4, C.GY1); g.rect(ex + 4, 12, 1, 4, C.GY1); } g.rect(14, 13, 4, 1, C.GY1); g.px(10, 13, C.TB3); g.px(19, 13, C.TB3); }
  if (s.monocle) { g.ring(20, 14, 3, C.GD1); g.px(20, 13, C.TB3); g.line(23, 15, 25, 22, C.GD1); }
  if (s.goggles) { g.rect(8, 6, 16, 4, C.GD1); g.rect(9, 7, 5, 2, C.TB2); g.rect(18, 7, 5, 2, C.TB2); g.px(10, 7, C.TB3); g.px(19, 7, C.TB3); }
  // nose
  g.rect(16, 15, 1, 3, shade); g.px(15, 18, shade);
  if (s.freckles) { for (const [fx, fy] of [[10, 16], [12, 17], [20, 16], [22, 17], [11, 18], [21, 18]]) g.px(fx, fy, shade); }
  if (s.stubble) { g.rect(11, 22, 10, 1, shade); g.px(10, 21, shade); g.px(21, 21, shade); } // jawline shadow
  if (s.earrings) { g.px(6, 17, C.GD2); g.px(25, 17, C.GD2); }
  if (s.quill) { g.line(22, 5, 28, -2, C.WH0); g.line(23, 5, 29, -1, C.PK1); }
  // mouth
  const talk = o.talk && Math.floor((o.t || 0) * 9) % 2 === 0;
  if (s.teeth) {
    g.rect(11, 19, 10, 3, C.GY1); for (let xx = 11; xx < 21; xx += 2) g.px(xx, 20, C.WH0); g.rect(11, 19, 10, 1, C.OL0);
    if (talk) g.rect(11, 22, 10, 1, C.OL0);
  } else if (talk || mood === 'shock') {
    g.rect(14, 19, 4, 3, C.RD0); g.rect(14, 19, 4, 1, C.OL0); g.rect(15, 21, 2, 1, C.RD2);
  } else if (mood === 'happy' || mood === 'smug') {
    g.rect(14, 20, 4, 1, C.OL0); g.px(13, 19, C.OL0); if (mood === 'happy') g.px(18, 19, C.OL0);
  } else if (mood === 'brood') {
    g.rect(14, 20, 3, 1, C.OL0); g.px(17, 19, C.OL0);
  } else if (mood === 'sad' || mood === 'annoyed') {
    g.rect(14, 20, 4, 1, C.OL0); g.px(13, 21, C.OL0); g.px(18, 21, C.OL0);
  } else {
    g.rect(14, 20, 4, 1, C.OL0);
  }
  if (o.sparkle) sparkles(g, o.t || 0, 32, 32);
  g.pop();
}

export function sparkles(g, t, w, h) {
  const f = Math.floor(t * 6);
  for (let i = 0; i < 6; i++) {
    const sx = (i * 37 + f * 13) % w, sy = (i * 23 + f * 7) % h;
    if ((i + f) % 3 === 0) { g.px(sx, sy - 1, C.WH0); g.px(sx - 1, sy, C.WH0); g.px(sx + 1, sy, C.WH0); g.px(sx, sy + 1, C.WH0); }
    g.px(sx, sy, C.TB3);
  }
}

function catFace(g, o) {
  outlined(g, () => {
    g.rect(6, 24, 20, 8, C.WH0);
    g.tri(6, 5, 12, 10, 6, 13, C.WH0); g.tri(26, 5, 20, 10, 26, 13, C.WH0);
    g.ellipse(16, 16, 10, 8, C.WH0);
  });
  if (g.sil) return;
  g.px(7, 8, C.PK1); g.px(25, 8, C.PK1);
  g.rect(22, 20, 3, 3, C.GY1); g.rect(10, 13, 3, 2, C.TB2); g.rect(19, 13, 3, 2, C.TB2);
  g.px(11, 13, C.SIL); g.px(11, 14, C.SIL); g.px(20, 13, C.SIL); g.px(20, 14, C.SIL);
  if (o.mood !== 'happy') { g.rect(10, 12, 3, 1, C.WH0); g.rect(19, 12, 3, 1, C.WH0); }
  g.rect(15, 17, 2, 1, C.PK1); g.px(15, 19, C.OL0); g.px(16, 19, C.OL0); g.px(14, 20, C.OL0); g.px(17, 20, C.OL0);
  g.rect(3, 17, 6, 1, C.GY1); g.rect(23, 17, 6, 1, C.GY1); g.rect(3, 19, 6, 1, C.GY1); g.rect(23, 19, 6, 1, C.GY1);
  g.rect(12, 26, 8, 2, C.RD1); g.px(16, 28, C.GD2); // little collar + bell
}

// ---------- Figures (gameplay & audition bodies) ----------
// figure(g, x, y, id, {pose, t, flip, sparkle}); (x,y) = feet centre
export function figure(g, x, y, id, o = {}) {
  const s = CHARS[id];
  if (!s) return;
  if (id === 'cat') { catSprite(g, x, y, o); return; }
  const [skin, shade] = TONE[s.tone];
  const [o1, o2] = id === 'rob' ? [C.SIL, C.NV0] : s.oc || [C.NV0, C.NV1];
  const [h, hl] = s.hc || [C.HR0, C.SK0];
  const pose = o.pose || 'stand';
  const t = o.t || 0;
  const step = Math.floor(t * 8) % 2;
  g.push(x, y, 1, !!o.flip);
  outlined(g, () => {
    // legs
    const legC = id === 'rob' ? C.SIL : ['marlowe'].includes(id) ? o1 : id === 'zee' ? C.NV0 : id === 'flo' ? C.OL0 : o1;
    if (pose === 'walk' || pose === 'run') {
      g.rect(-4, -6, 3, 6 - step, legC); g.rect(1, -6, 3, 5 + step, legC);
    } else if (pose === 'sit') {
      g.rect(-4, -6, 8, 3, legC); g.rect(2, -6, 3, 6, legC);
    } else if (pose === 'ski') {
      g.rect(-4, -6, 3, 5, legC); g.rect(1, -6, 3, 5, legC);
    } else {
      g.rect(-4, -6, 3, 6, legC); g.rect(1, -6, 3, 6, legC);
    }
    if (id === 'zee') { g.rect(-5, -1, 4, 2, C.GD2); g.rect(1, -1, 4, 2, C.GD2); } // skates
    else { g.rect(-5, -1, 4, 1, C.SIL); g.rect(1, -1, 4, 1, C.SIL); }
    // torso
    g.rect(-5, -15, 10, 10, o1);
    if (id === 'rob') { g.tri(-2, -15, 2, -15, 0, -10, C.WH0); g.px(0, -14, C.SIL); }
    else if (s.outfit === 'racing') { g.rect(-1, -15, 2, 10, C.WH0); }
    else if (s.outfit === 'bomber') { g.rect(-5, -15, 10, 2, C.GD1); g.px(-3, -11, C.GD2); }
    else if (s.outfit === 'flight') { g.rect(-5, -15, 10, 2, C.WH0); }
    else if (s.outfit === 'collar') { g.rect(-2, -15, 4, 2, o2); }
    else if (s.outfit === 'nehru') { g.rect(0, -15, 1, 10, C.NV1); }
    else if (s.outfit === 'suit') { g.tri(-2, -15, 2, -15, 0, -11, C.WH0); }
    // arms
    if (pose === 'cheer') { g.rect(-8, -22, 3, 8, o1); g.rect(5, -22, 3, 8, o1); g.rect(-8, -24, 3, 2, skin); g.rect(5, -24, 3, 2, skin); }
    else if (pose === 'point') { g.rect(-7, -15, 2, 7, o1); g.rect(5, -14, 7, 2, o1); g.rect(12, -14, 2, 2, skin); }
    else if (pose === 'ski') { g.rect(-8, -14, 3, 6, o1); g.rect(5, -14, 3, 6, o1); }
    else { const sw = pose === 'walk' || pose === 'run' ? step : 0; g.rect(-7, -15 + sw, 2, 8, o1); g.rect(5, -15 + (1 - sw), 2, 8, o1); g.rect(-7, -8 + sw, 2, 2, skin); g.rect(5, -8 + (1 - sw), 2, 2, skin); }
    // head (big!) with a little Rob hunch forward
    const hx = id === 'rob' ? 1 : 0;
    if (s.hair === 'long') g.rect(-6 + hx, -23, 12, 11, h);
    if (s.hair === 'puff') g.circle(hx, -26, 7, h);
    if (s.hair === 'ponytail') g.rect(5 + hx, -24, 3, 9, h);
    if (s.hair === 'braid') g.rect(5 + hx, -21, 2, 8, h);
    g.rect(-1 + hx, -17, 3, 3, shade);
    g.ellipse(hx, -22, 6, 6, skin);
    g.rect(hx + 3, -24, 2, 6, shade);
    // hair top
    switch (s.hair) {
      case 'fringe': g.ellipse(hx, -26, 6, 3, h); g.rect(hx - 1, -31, 6, 3, h); g.tri(hx - 6, -26, hx + 5, -26, hx - 5, -20, h); g.rect(hx + 1, -30, 3, 1, hl); break;
      case 'balding': g.rect(hx - 6, -24, 2, 4, h); g.rect(hx + 5, -24, 2, 4, h); break;
      case 'bald': break;
      case 'bowler': g.rect(hx - 5, -31, 10, 4, C.SIL); g.rect(hx - 8, -27, 16, 2, C.GY1); break;
      case 'buzz': g.rect(hx - 5, -28, 10, 3, h); break;
      case 'bun': g.ellipse(hx, -26, 6, 2, h); g.circle(hx, -30, 2, h); break;
      case 'puff': g.ellipse(hx, -27, 6, 2, h); break;
      case 'pixie': g.ellipse(hx, -26, 6, 3, h); g.tri(hx - 6, -26, hx + 1, -26, hx - 5, -22, h); g.px(hx - 3, -30, h); break;
      default: g.ellipse(hx, -26, 6, 3, h); g.rect(hx - 6, -26, 2, 5, h);
    }
    if (s.headphones) { g.rect(hx - 7, -24, 2, 4, C.GY1); g.rect(hx + 6, -24, 2, 4, C.GY1); }
  });
  if (!g.sil) {
    const hx = id === 'rob' ? 1 : 0;
    const blink = Math.floor(t * 2.3) % 9 === 0;
    if (!blink) { g.px(hx - 2, -22, C.SIL); g.px(hx + 2, -22, C.SIL); }
    if (s.lids || id === 'rob') { g.px(hx - 2, -23, s.hc ? s.hc[0] : C.HR0); g.px(hx + 2, -23, s.hc ? s.hc[0] : C.HR0); }
    if (s.glasses) { g.rect(hx - 4, -23, 3, 1, C.GY1); g.rect(hx + 1, -23, 3, 1, C.GY1); }
    if (s.goggles) { g.rect(hx - 5, -27, 10, 2, C.GD1); g.px(hx - 3, -27, C.TB2); g.px(hx + 2, -27, C.TB2); }
    if (s.teeth) g.rect(hx - 2, -19, 4, 1, C.GY1);
    else if (pose === 'cheer' || o.mood === 'happy') { g.rect(hx - 1, -19, 3, 1, C.OL0); }
    else g.rect(hx - 1, -19, 2, 1, C.OL0);
    if (s.monocle) g.px(hx + 2, -22, C.GD2);
    if (o.sparkle) { g.push(-8, -32); sparkles(g, t, 16, 32); g.pop(); }
  }
  g.pop();
}

export function catSprite(g, x, y, o = {}) {
  const t = o.t || 0;
  const tail = o.tail || 'idle'; // 'up' | 'down' | 'idle'
  g.push(x, y, 1, !!o.flip);
  outlined(g, () => {
    g.ellipse(0, -4, 6, 3, C.WH0);
    g.circle(-6, -8, 3, C.WH0);
    g.tri(-9, -11, -7, -11, -8, -14, C.WH0); g.tri(-5, -11, -3, -11, -4, -14, C.WH0);
    // tail
    const wig = Math.floor(t * 6) % 2;
    if (tail === 'up') { g.rect(5, -12 - wig, 2, 9, C.WH0); g.rect(6, -14 - wig, 3, 2, C.WH0); }
    else if (tail === 'down') { g.rect(5, -4, 6, 2, C.WH0); g.rect(10, -3, 2, 4 + wig, C.WH0); }
    else { g.rect(5, -5, 5, 2, C.WH0); g.rect(9, -7 - wig, 2, 3, C.WH0); }
    g.rect(-4, -2, 2, 2, C.WH0); g.rect(2, -2, 2, 2, C.WH0);
  });
  if (!g.sil) { g.px(-7, -9, C.TB2); g.px(-5, -9, C.TB2); g.px(-6, -7, C.PK1); g.rect(1, -5, 4, 2, C.GY1); }
  g.pop();
}
