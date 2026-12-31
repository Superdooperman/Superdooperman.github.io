// The 16-bit art sets, loaded on top of art/manifest.json's sprites: Wren (wren16.js), the scene
// (scene16.js), the title (title16.js), the docks' own scene (art/docks16), the neighbors (npc16.js) and the
// cutscenes (cutscene-draw.js, art/cut16). Each is all or nothing, so a missing file never mixes the
// two looks. They have their own manifests (art/wren16/wren.json, art/scene16/scene.json,
// art/title16/title.json) because the bakers write them.
import { loadArt } from './art.js';
import { loadWren16 } from './wren16.js';
import { loadScene16 } from './scene16.js';
import { loadTitle16 } from './title16.js';
import { loadNpc16 } from './npc16.js';
import { loadCut16 } from './cutscene-draw.js';

export async function loadArt16(sheets, baseUrl = './art/') {
  await Promise.all([loadWren16(sheets, baseUrl), loadScene16(sheets, baseUrl), loadTitle16(sheets, baseUrl), loadScene16(sheets, baseUrl, 'docks16'), loadNpc16(sheets, baseUrl), loadCut16(sheets, baseUrl)]);
  return sheets;
}
/** Everything the game draws with. */
export const loadAllArt = (baseUrl = './art/') => loadArt(baseUrl).then((s) => loadArt16(s, baseUrl));
