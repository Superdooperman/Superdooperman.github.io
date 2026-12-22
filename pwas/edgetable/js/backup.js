/* EdgeTable backups: campaign + single-character JSON with schemaVersion. © 2026 Superdooperman
 * Pure functions: build export objects and validate / normalize imports. */
import { normalizeCharacter, SCHEMA_VERSION } from './rules.js';
import { normalizeInitiative, normalizeScene, normalizeSpotlight, normalizeLogEntry } from './protocol.js';
import { normalizeMap, normalizeMapState } from './map.js';

export const BACKUP_SCHEMA_VERSION = 1; // v1.1 adds optional `maps` + `mapScene`; v1.0 backups still import

export function buildCampaignExport({ characters = [], settings = {}, log = [], initiative = null, scene = null, spotlight = null, rulings = '', packs = null, maps = null, mapScene = null } = {}) {
  const out = {
    app: 'EdgeTable',
    kind: 'edgetable-campaign',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: { ...settings },
    characters: characters.map(normalizeCharacter),
    log: log.map(normalizeLogEntry).filter(Boolean),
    initiative: normalizeInitiative(initiative),
    scene: normalizeScene(scene),
    spotlight: normalizeSpotlight(spotlight),
    rulings: String(rulings || ''),
  };
  if (packs) out.packs = packs;
  if (Array.isArray(maps)) out.maps = maps.map(normalizeMap).filter(Boolean);
  if (mapScene) { const ms = normalizeMapState(mapScene); delete ms.image; out.mapScene = ms; } // custom images stay on the device
  return out;
}

export function buildCharacterExport(character) {
  return { app: 'EdgeTable', kind: 'edgetable-character', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), character: normalizeCharacter(character) };
}

/** Parse any EdgeTable backup file. Returns {kind, ...normalized}. Throws on junk. */
export function parseBackup(text) {
  let d;
  try { d = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { throw new Error('Backup is not valid JSON'); }
  if (!d || typeof d !== 'object') throw new Error('Backup is empty');
  const v = Number(d.schemaVersion);
  if (!v) throw new Error('Backup is missing schemaVersion');
  if (v > BACKUP_SCHEMA_VERSION) throw new Error(`Backup schemaVersion ${v} is newer than this app supports`);
  if (d.kind === 'edgetable-character' || (d.character && !d.characters)) {
    return { kind: 'character', schemaVersion: v, character: normalizeCharacter(d.character) };
  }
  if (d.kind === 'edgetable-campaign' || Array.isArray(d.characters)) {
    return {
      kind: 'campaign',
      schemaVersion: v,
      settings: d.settings && typeof d.settings === 'object' ? { ...d.settings } : {},
      characters: (d.characters || []).map(normalizeCharacter),
      log: (Array.isArray(d.log) ? d.log : []).map(normalizeLogEntry).filter(Boolean),
      initiative: normalizeInitiative(d.initiative),
      scene: normalizeScene(d.scene),
      spotlight: normalizeSpotlight(d.spotlight),
      rulings: String(d.rulings || ''),
      packs: Array.isArray(d.packs) ? d.packs : null,
      maps: Array.isArray(d.maps) ? d.maps.map(normalizeMap).filter(Boolean) : [],
      mapScene: d.mapScene && typeof d.mapScene === 'object' ? normalizeMapState({ ...d.mapScene, image: null }) : null,
    };
  }
  throw new Error('Not an EdgeTable backup');
}
