// Round 4: rotten boards ('w') and skylight glass ('W'), the tiles a zip smashes (zip.js). Drawn in palette
// ids a tile at a time, by both the 16-bit scene (scene16.js, into its chunks) and the plain renderer.
// Boards read as loose: pale split planks, daylight between them, a crossed brace and pulled nails. Glass is
// an iron frame with a cracked pane. Hard pixels, no alpha: the scene relights them with the stone round them.
import { PALETTE as P } from './art.js';
import { tileAt, isBoard } from './level.js';

const same = (level, c, r, ch) => tileAt(level, c, r) === ch;
const px = (g, id, x, y, w, h) => { g.fillStyle = P[id]; g.fillRect(x, y, w, h); };

/** One tile at (x, y) px, 16 wide. Returns the look it drew ('floor' | 'wall' | 'glass') or null. */
export function drawBoardTile(g, level, c, r, x, y) {
  const ch = tileAt(level, c, r); if (!isBoard(ch)) return null;
  x = Math.round(x); y = Math.round(y);
  const L = same(level, c - 1, r, ch); const R = same(level, c + 1, r, ch); const U = same(level, c, r - 1, ch); const D = same(level, c, r + 1, ch);
  const odd = (c + r) & 1;
  if (ch === 'W') {
    px(g, 'SL3', x, y, 16, 16); px(g, 'FX1', x + 1, y + 1, 14, 13); px(g, 'MN0', x + 2, y + 2, 12, 11); // pane
    for (let i = 0; i < 6; i++) { px(g, 'MN1', x + 3 + i, y + 9 - i, 2, 1); if (i < 4) px(g, 'MN1', x + 8 + i, y + 11 - i, 1, 1); } // sheen
    const crack = odd ? [[8, 2], [7, 3], [7, 4], [6, 5], [8, 5], [5, 6], [9, 6], [10, 7], [4, 7], [11, 8]] : [[4, 12], [5, 11], [6, 10], [6, 9], [7, 8], [8, 9], [9, 9], [10, 10], [8, 7], [9, 6]];
    for (const [i, j] of crack) px(g, 'SL0', x + i, y + j, 1, 1);
    px(g, 'SL5', x, y, 16, 1); px(g, 'SL0', x, y + 15, 16, 1);
    if (!L) px(g, 'SL0', x, y, 1, 16); if (!R) px(g, 'SL0', x + 15, y, 1, 16);
    return 'glass';
  }
  if (!U && !D && (L || R)) { // a floor or a ceiling of planks: long boards, one snapped
    px(g, 'TB0', x, y, 16, 16);
    px(g, 'TB3', x, y, 16, 6); px(g, 'TB4', x, y, 16, 1); px(g, 'TB2', x, y + 5, 16, 1);
    px(g, 'TB2', x, y + 7, 16, 5); px(g, 'TB3', x, y + 7, 16, 1); px(g, 'TB1', x, y + 11, 16, 1);
    px(g, 'TB1', x + (odd ? 3 : 10), y + 1, 1, 4); px(g, 'TB0', x + (odd ? 4 : 11), y + 2, 2, 3); // split end
    px(g, 'TB1', x + (odd ? 11 : 5), y + 8, 1, 3);
    px(g, 'GD3', x + (odd ? 7 : 2), y + 2, 1, 1); px(g, 'GD3', x + (odd ? 1 : 13), y + 9, 1, 1); // nails
    px(g, 'TB2', x + (odd ? 5 : 8), y + 12, 2, 3); px(g, 'TB1', x + (odd ? 6 : 9), y + 14, 1, 2); // a splinter hanging
    return 'floor';
  }
  px(g, 'TB0', x, y, 16, 16); // a boarded-up opening: upright planks, gaps between, a brace across each other tile
  for (const [i, w, a, b] of [[0, 4, 'TB2', 'TB3'], [5, 5, 'TB3', 'TB4'], [11, 5, 'TB2', 'TB3']]) { px(g, a, x + i, y, w, 16); px(g, b, x + i, y, 1, 16); }
  px(g, 'TB1', x + 2, y + (odd ? 3 : 9), 1, 4); px(g, 'TB1', x + 8, y + (odd ? 8 : 2), 1, 5); px(g, 'TB1', x + 13, y + (odd ? 1 : 11), 1, 3);
  if (!U) { px(g, 'TB0', x + 5, y, 5, 2); px(g, 'TB0', x, y, 2, 1); } // ragged top
  if (!D) { px(g, 'TB0', x + 11, y + 13, 5, 3); px(g, 'TB0', x + 1, y + 15, 3, 1); }
  if (odd || (!U && !D)) for (let i = 0; i < 16; i++) { const j = 10 - (i >> 1); px(g, 'TB4', x + i, y + j, 1, 1); px(g, 'TB3', x + i, y + j + 1, 1, 2); px(g, 'TB0', x + i, y + j + 3, 1, 1); if (i === 2 || i === 13) px(g, 'GD3', x + i, y + j + 1, 1, 1); }
  return 'wall';
}
