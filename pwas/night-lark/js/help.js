// The controls / help panel (nl-lark): the button map for the current layout and device, plus the
// Lark Mode lines in the compact layout. Drawn on the pause screen (campaign and dev rooms) and
// the title's CONTROLS page. Every string is drawable with font.js (prompts.js controlsRows).
import { VIEW_W } from './config.js';
import { PALETTE as P, PLACEHOLDER as C } from './art.js';
import { drawText } from './font.js';
import { controlsRows, larkHelpLines, movesRows, RINGS_HELP } from './prompts.js';

export const HELP_TITLE = Object.freeze({ compact: 'CONTROLS', classic: 'CONTROLS: CLASSIC' });
const DEVICE_NAME = Object.freeze({ key: 'KEYBOARD', pad: 'PAD', touch: 'TOUCH' });

/** Every string the panel can draw, for the font tests. */
export function helpStrings() {
  const out = [...Object.values(HELP_TITLE), ...Object.values(DEVICE_NAME)];
  for (const lay of ['compact', 'classic']) for (const dev of ['key', 'pad', 'touch']) {
    for (const [a, b] of controlsRows(lay, dev)) out.push(a, b);
    if (lay === 'compact') out.push(...larkHelpLines(dev, lay));
    for (const [a, b] of movesRows(lay, dev)) out.push(a, b);
  }
  out.push(MOVES_TITLE, ...RINGS_HELP);
  return out;
}

/** Draw the panel with its top-left at (x, y). Returns the rows it drew (tests). */
export function drawControlsHelp(ctx, layout, device = 'key', x = 252, y = 58, opts = {}) {
  const lay = layout === 'classic' ? 'classic' : 'compact';
  const rows = controlsRows(lay, device);
  const lark = lay === 'compact' && opts.lark !== false ? larkHelpLines(device, lay) : [];
  const w = opts.w ?? 212;
  const h = 18 + rows.length * 10 + (lark.length ? 6 + lark.length * 9 : 0);
  ctx.fillStyle = P.UI1; ctx.fillRect(x - 6, y - 6, w, h + 6);
  ctx.fillStyle = C.overlay; ctx.fillRect(x - 5, y - 5, w - 2, h + 4);
  drawText(ctx, HELP_TITLE[lay], x, y, C.hud, 1);
  const dn = DEVICE_NAME[device] || DEVICE_NAME.key;
  drawText(ctx, dn, x + w - 12 - dn.length * 4, y, C.hudDim, 1);
  rows.forEach(([a, b], i) => {
    const ry = y + 14 + i * 10;
    drawText(ctx, a, x, ry, C.hudDim, 1);
    drawText(ctx, b, x + 64, ry, a === 'LARK MOVES' ? P.LG3 : C.hud, 1);
  });
  const ly = y + 18 + rows.length * 10;
  lark.forEach((l, i) => drawText(ctx, l, x, ly + i * 9, i === 0 ? P.LG3 : C.hudDim, 1));
  return { rows, lark, x, y, w, h, right: Math.min(VIEW_W, x + w) };
}

export const MOVES_TITLE = 'MOVES';
/** nl-lark r5: the MOVES panel (every move, the double rope / tightrope / run / sneak / Soft Soles
 *  / towers included) for the controls page. Returns the rows drawn (tests). */
export function drawMovesHelp(ctx, layout, device = 'key', x = 252, y = 24, opts = {}) {
  const rows = movesRows(layout, device);
  const w = opts.w ?? 220;
  const h = 18 + rows.length * 9 + 6 + RINGS_HELP.length * 9;
  ctx.fillStyle = P.UI1; ctx.fillRect(x - 6, y - 6, w, h + 6);
  ctx.fillStyle = C.overlay; ctx.fillRect(x - 5, y - 5, w - 2, h + 4);
  drawText(ctx, MOVES_TITLE, x, y, C.hud, 1);
  rows.forEach(([a, b], i) => {
    const ry = y + 14 + i * 9;
    drawText(ctx, a, x, ry, C.hudDim, 1);
    drawText(ctx, b, x + 60, ry, C.hud, 1);
  });
  const ly = y + 18 + rows.length * 9;
  RINGS_HELP.forEach((l, i) => drawText(ctx, l, x, ly + i * 9, i === 2 ? P.LG3 : C.hudDim, 1));
  return { rows, x, y, w, h, right: x + w, bottom: y + h };
}
