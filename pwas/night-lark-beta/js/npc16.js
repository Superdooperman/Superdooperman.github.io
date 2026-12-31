// The neighbors' sprites (art/npc16, baked by tools/art16/bake_npc.py): five people, four frames each, drawn
// 1:1 with their feet on the floor. Without the art a plain figure stands in, so a neighbor is never invisible.
import { PALETTE as P } from './art.js';

/** Drawn size of each, px: the bubble's tail points at the top of the head. */
export const NPC_BOX = Object.freeze({ pell: { w: 20, h: 40 }, tock: { w: 18, h: 40 }, ada: { w: 18, h: 30 }, peck: { w: 24, h: 39 }, odell: { w: 22, h: 40 } });

export async function loadNpc16(sheets, baseUrl) {
  try {
    const dir = `${baseUrl}npc16/`; const json = await (await fetch(`${dir}npc.json`)).json();
    const img = await new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error(json.image)); im.src = dir + json.image; });
    sheets.npc16 = { json, img }; return true;
  } catch { return false; }
}

/** x, y: the middle of the feet, screen px. face 1 right, -1 left. talk: this one is speaking. */
export function drawNpc(ctx, sheets, who, x, y, { face = 1, time = 0, still = false, talk = false } = {}) {
  const S = sheets && sheets.npc16; const box = NPC_BOX[who];
  if (!S) { ctx.fillStyle = P.UI0; ctx.fillRect(x - 7, y - box.h, 14, box.h); ctx.fillStyle = P.TB3; ctx.fillRect(x - 6, y - box.h + 9, 12, box.h - 10); ctx.fillStyle = P.WS1; ctx.fillRect(x - 4, y - box.h + 1, 8, 8); return; }
  const J = S.json; const set = talk ? J.talk : J.idle; const i = still ? 0 : Math.floor(time * (talk ? 5 : 1.4) + J.rows[who] * 0.37) % set.length;
  const sx = set[i] * J.frameW; const sy = J.rows[who] * J.frameH; const w = J.frameW; const h = J.frameH;
  if (face > 0) { ctx.drawImage(S.img, sx, sy, w, h, x - J.pivot[0], y - J.pivot[1], w, h); return; }
  ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(S.img, sx, sy, w, h, -J.pivot[0], y - J.pivot[1], w, h); ctx.restore();
}
