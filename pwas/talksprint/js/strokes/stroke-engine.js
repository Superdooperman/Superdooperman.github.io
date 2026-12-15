// Stroke engine: language-agnostic stroke comparison + recognition. Pure functions, no DOM.
// Works on polylines in a generic glyph box (default 0..100, y down). Usable from Node for tests.
// © 2026 Superdooperman

export const N = 32;
export const DEFAULTS = {
  tolerance: 14,       // mean point distance (box units) for a stroke to count
  angleTol: 50,        // degrees: chord direction / mean local angle difference
  shortStroke: 22,     // strokes shorter than this skip the local-angle check (too noisy)
};

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  return L;
}

/** Resample a polyline to n points evenly spaced by arc length. */
export function resample(pts, n = N) {
  const src = (pts || []).filter((p) => p && isFinite(p[0]) && isFinite(p[1])).map((p) => [+p[0], +p[1]]);
  if (!src.length) return [];
  const L = pathLength(src);
  if (src.length === 1 || L === 0) return Array.from({ length: n }, () => [src[0][0], src[0][1]]);
  const step = L / (n - 1);
  const out = [[src[0][0], src[0][1]]];
  let acc = 0;
  let prev = src[0];
  let i = 1;
  while (i < src.length && out.length < n) {
    const cur = src[i];
    const d = dist(prev, cur);
    if (acc + d >= step && d > 0) {
      const t = (step - acc) / d;
      const q = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])];
      out.push(q);
      prev = q;
      acc = 0;
    } else {
      acc += d;
      prev = cur;
      i++;
    }
  }
  const last = src[src.length - 1];
  while (out.length < n) out.push([last[0], last[1]]);
  out[n - 1] = [last[0], last[1]];
  return out;
}

export function centroid(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return [x0, y0, x1, y1];
}

/** Translate to centroid and scale so the larger bbox side is `size` (keeps aspect). */
export function normalize(pts, size = 100) {
  if (!pts.length) return [];
  const c = centroid(pts);
  const b = bbox(pts);
  const s = Math.max(b[2] - b[0], b[3] - b[1], 1e-6);
  return pts.map((p) => [(p[0] - c[0]) / s * size, (p[1] - c[1]) / s * size]);
}

export function meanDistance(a, b) {
  const n = Math.min(a.length, b.length);
  if (!n) return Infinity;
  let s = 0;
  for (let i = 0; i < n; i++) s += dist(a[i], b[i]);
  return s / n;
}

/** Signed area (shoelace). In y-down screen coords a negative value means counter-clockwise on screen. */
export function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

const angleOf = (v) => Math.atan2(v[1], v[0]);
function angleDiff(a, b) {
  let d = Math.abs(a - b) % (2 * Math.PI);
  return d > Math.PI ? 2 * Math.PI - d : d;
}
const deg = (r) => r * 180 / Math.PI;

/** Mean absolute difference of local segment directions on a coarse resampling (robust to jitter). */
export function localAngleDiff(a, b, segs = 8) {
  const ra = resample(a, segs + 1), rb = resample(b, segs + 1);
  let s = 0, n = 0;
  for (let i = 1; i <= segs; i++) {
    const va = [ra[i][0] - ra[i - 1][0], ra[i][1] - ra[i - 1][1]];
    const vb = [rb[i][0] - rb[i - 1][0], rb[i][1] - rb[i - 1][1]];
    if (Math.hypot(...va) < 1e-6 || Math.hypot(...vb) < 1e-6) continue;
    s += angleDiff(angleOf(va), angleOf(vb));
    n++;
  }
  return n ? deg(s / n) : 0;
}

/** Direction test: chord angle within angleTol and start nearer the expected start than its end.
 *  Closed / curly expected strokes (small chord) compare orientation (signed area) instead. */
export function directionOk(user, expected, angleTol = DEFAULTS.angleTol) {
  const L = pathLength(expected);
  const es = expected[0], ee = expected[expected.length - 1];
  const us = user[0], ue = user[user.length - 1];
  const chord = dist(es, ee);
  if (chord >= 0.3 * L) {
    const va = [ue[0] - us[0], ue[1] - us[1]], vb = [ee[0] - es[0], ee[1] - es[1]];
    if (Math.hypot(...va) < 1e-6) return false;
    if (deg(angleDiff(angleOf(va), angleOf(vb))) > angleTol) return false;
    return dist(us, es) <= dist(us, ee);
  }
  // closed shape (e.g. a circle drawn from the top): orientation must match
  const ae = signedArea(expected), au = signedArea(user);
  if (Math.abs(ae) > 1e-6 && Math.abs(au) > 0.05 * Math.abs(ae) && Math.sign(ae) !== Math.sign(au)) return false;
  // and the first quarter must head the same way
  const re = resample(expected, 5), ru = resample(user, 5);
  const v1 = [ru[1][0] - ru[0][0], ru[1][1] - ru[0][1]], v2 = [re[1][0] - re[0][0], re[1][1] - re[0][1]];
  return deg(angleDiff(angleOf(v1), angleOf(v2))) <= 75;
}

/**
 * Compare one user stroke to one expected stroke (same coordinate box).
 * Returns {ok, reason:"ok"|"direction"|"shape"|"position", score 0..1, dist, distRev, angle}.
 */
export function compareStroke(user, expected, opts = {}) {
  const tol = opts.tolerance || DEFAULTS.tolerance;
  const angleTol = opts.angleTol || DEFAULTS.angleTol;
  const u = resample(user, N), e = resample(expected, N);
  if (!u.length || !e.length) return { ok: false, reason: 'shape', score: 0, dist: Infinity, distRev: Infinity, angle: 180 };
  const eRev = e.slice().reverse();
  const d = meanDistance(u, e);
  const dRev = meanDistance(u, eRev);
  const longStroke = pathLength(e) >= (opts.shortStroke || DEFAULTS.shortStroke);
  const ang = longStroke ? localAngleDiff(u, e) : 0;
  const angRev = longStroke ? localAngleDiff(u, eRev) : 0;
  const dirOk = directionOk(u, e, angleTol);
  const score = Math.max(0, Math.min(1, 1 - d / (2.5 * tol)));
  const res = (ok, reason) => ({ ok, reason, score: ok ? Math.max(score, 0.5) : Math.min(score, 0.49), dist: d, distRev: dRev, angle: ang });

  if (d <= tol && ang <= angleTol && dirOk) return res(true, 'ok');
  // drawn the other way round?
  if (dRev <= tol && dRev < d && angRev <= angleTol) return res(false, 'direction');
  if (d <= tol && !dirOk) return res(false, 'direction');
  if (d <= tol) return res(false, 'shape'); // close, but the bends don't match
  // right shape, wrong place?
  const lu = pathLength(u), le = pathLength(e);
  const sizeU = (() => { const b = bbox(u); return Math.max(b[2] - b[0], b[3] - b[1]); })();
  const sizeE = (() => { const b = bbox(e); return Math.max(b[2] - b[0], b[3] - b[1]); })();
  const similarSize = lu > 0.6 * le && lu < 1.6 * le && sizeU > 0.6 * sizeE && sizeU < 1.6 * sizeE;
  if (similarSize && longStroke) {
    const sd = meanDistance(normalize(u), normalize(e));
    const sdRev = meanDistance(normalize(u), normalize(eRev));
    if (sd <= 12 && ang <= angleTol) return res(false, 'position');
    if (sdRev <= 12 && angRev <= angleTol) return res(false, 'direction');
  }
  return res(false, 'shape');
}

/**
 * Check the user's k-th stroke of a glyph ({strokes:[{points}]}) with order logic.
 * If it fails stroke k but matches a later stroke -> "order"; reversed -> "direction".
 * Returns {ok, reason, score, expected:k, matched}.
 */
export function checkStroke(user, glyph, k, opts = {}) {
  const strokes = glyph.strokes || [];
  const exp = strokes[k];
  if (!exp) return { ok: false, reason: 'order', score: 0, expected: k, matched: -1 };
  const r = compareStroke(user, exp.points, opts);
  if (r.ok) {
    // passes, but is it clearly a later stroke (near-duplicate strokes)?
    for (let j = k + 1; j < strokes.length; j++) {
      const rj = compareStroke(user, strokes[j].points, opts);
      if (rj.ok && rj.dist < r.dist * 0.45) return { ok: false, reason: 'order', score: r.score * 0.5, expected: k, matched: j, dist: r.dist };
    }
    return Object.assign({ expected: k, matched: k }, r);
  }
  if (r.reason !== 'direction') {
    for (let j = k + 1; j < strokes.length; j++) {
      const rj = compareStroke(user, strokes[j].points, opts);
      if (rj.ok) return { ok: false, reason: 'order', score: r.score, expected: k, matched: j, dist: r.dist };
    }
  }
  return Object.assign({ expected: k, matched: r.reason === 'direction' ? k : -1 }, r);
}

/** Check a whole drawing stroke by stroke. Returns {ok, results[], score}. */
export function checkGlyph(userStrokes, glyph, opts = {}) {
  const exp = glyph.strokes || [];
  const results = exp.map((_, k) => (userStrokes[k] ? checkStroke(userStrokes[k], glyph, k, opts) : { ok: false, reason: 'shape', score: 0, expected: k, matched: -1 }));
  const extra = Math.max(0, userStrokes.length - exp.length);
  const ok = results.every((r) => r.ok) && !extra;
  const score = results.length ? results.reduce((a, r) => a + r.score, 0) / (results.length + extra) : 0;
  return { ok, results, score, extra };
}

/**
 * Rank candidate glyphs for a whole drawing. glyphSet: {key: glyph} or [glyph] (glyph.char or key used).
 * Same stroke count first, then shape similarity. Returns [{glyph:key, score, countMatch}].
 */
export function recognize(strokes, glyphSet, opts = {}) {
  const entries = Array.isArray(glyphSet) ? glyphSet.map((g, i) => [g.char || g.id || String(i), g]) : Object.entries(glyphSet || {});
  const user = (strokes || []).filter((s) => s && s.length).map((s) => resample(s, N));
  if (!user.length) return [];
  const flatUser = resample([].concat(...strokes.filter((s) => s && s.length)), 64);
  const out = [];
  for (const [key, g] of entries) {
    const exp = (g.strokes || []).map((s) => s.points || s);
    if (!exp.length) continue;
    const countMatch = exp.length === user.length;
    let d;
    if (countMatch) {
      let s = 0;
      for (let k = 0; k < exp.length; k++) {
        const e = resample(exp[k], N);
        s += Math.min(meanDistance(user[k], e), meanDistance(user[k], e.slice().reverse()) * 1.15);
      }
      d = s / exp.length;
    } else {
      d = meanDistance(flatUser, resample([].concat(...exp), 64)) + 6 * Math.abs(exp.length - user.length);
    }
    const score = Math.max(0, 1 - d / (opts.scale || 45));
    out.push({ glyph: key, score, countMatch, dist: d });
  }
  out.sort((a, b) => (b.countMatch - a.countMatch) || (b.score - a.score));
  return out;
}

// ---------- geometry helpers for slots ----------
/** Map glyph-box points (0..box) into a rect [x0,y0,x1,y1] (any units). */
export function toRect(pts, rect, box = 100) {
  const [x0, y0, x1, y1] = rect;
  return pts.map((p) => [x0 + p[0] / box * (x1 - x0), y0 + p[1] / box * (y1 - y0)]);
}
/** Inverse of toRect: points inside rect -> glyph-box coords (0..box). */
export function fromRect(pts, rect, box = 100) {
  const [x0, y0, x1, y1] = rect;
  const w = (x1 - x0) || 1, hgt = (y1 - y0) || 1;
  return pts.map((p) => [(p[0] - x0) / w * box, (p[1] - y0) / hgt * box]);
}
/** Tolerance for a slot occupying `rect` (fractions of the writing box): small slots get looser. */
export function slotTolerance(rect, base = DEFAULTS.tolerance) {
  const s = Math.sqrt(Math.max(0.01, (rect[2] - rect[0]) * (rect[3] - rect[1])));
  return base / Math.sqrt(Math.min(1, s));
}

/** Deterministic PRNG (tests / simulation). */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Densify + jitter a polyline (simulated hand input). */
export function jitter(pts, amount = 2, rand = Math.random, offset = null) {
  const dense = resample(pts, Math.max(12, Math.round(pathLength(pts) / 3)));
  const off = offset || [(rand() - 0.5) * amount * 1.5, (rand() - 0.5) * amount * 1.5];
  return dense.map((p) => [p[0] + off[0] + (rand() - 0.5) * amount, p[1] + off[1] + (rand() - 0.5) * amount]);
}
