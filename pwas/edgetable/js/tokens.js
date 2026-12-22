/* EdgeTable token art: original, generic cyberpunk role glyphs as inline SVG. © 2026 Superdooperman
 * Drawn on a 24x24 grid in a single stroke style so they stay crisp at any zoom. */

export const ROLE_LABELS = {
  solo: 'Solo', netrunner: 'Netrunner', techie: 'Techie', medtech: 'Medtech', fixer: 'Fixer',
  nomad: 'Nomad', rocker: 'Rocker', corp: 'Corp', mook: 'Mook', drone: 'Drone',
};

const G = {
  // crosshair reticle
  solo: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  // node graph inside a hexagon
  netrunner: '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><circle cx="12" cy="8" r="1.4"/><circle cx="8.2" cy="14.5" r="1.4"/><circle cx="15.8" cy="14.5" r="1.4"/><path d="M12 9.4v2.4l-3 1.6M12 11.8l3 1.6"/>',
  // wrench
  techie: '<path d="M14.6 4.2a4.6 4.6 0 0 0-5.3 6.2L3.8 15.9a1.9 1.9 0 0 0 2.7 2.7l5.5-5.5a4.6 4.6 0 0 0 6.2-5.3l-2.7 2.7-2.6-.5-.5-2.6z"/>',
  // cross with a pulse line
  medtech: '<path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z"/><path d="M5 12h3l1.5-2 2 4 1.5-2h6" stroke-width="1.2"/>',
  // briefcase with a diamond clasp
  fixer: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.2h6v2.3"/><path d="M3.5 12.5h17"/><path d="M12 10.8l1.7 1.7-1.7 1.7-1.7-1.7z" fill="currentColor"/>',
  // wheel with spokes
  nomad: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v6M12 14.6v5.9M3.5 12h6M14.6 12h5.9M6 6l4.2 4.2M13.8 13.8L18 18M18 6l-4.2 4.2M10.2 13.8L6 18"/>',
  // note with a lightning bolt
  rocker: '<path d="M9 18.2V5.5l10-2v12.2"/><circle cx="6.6" cy="18.2" r="2.4"/><circle cx="16.6" cy="15.7" r="2.4"/><path d="M14.5 6.8l-2 3h2.4l-2 3"/>',
  // tower block
  corp: '<path d="M6 21V5.5L12 3l6 2.5V21"/><path d="M3.5 21h17"/><path d="M9 8h1.6M13.4 8H15M9 11.5h1.6M13.4 11.5H15M9 15h1.6M13.4 15H15"/><path d="M11 21v-3h2v3"/>',
  // visored helmet
  mook: '<path d="M4.5 13a7.5 7.5 0 0 1 15 0v4.5h-15z"/><path d="M6.5 12.2h11v2.6h-11z" fill="currentColor"/><path d="M8 17.5v3M16 17.5v3"/>',
  // quadcopter
  drone: '<rect x="9" y="9" width="6" height="6" rx="1.4"/><path d="M9 9L6.3 6.3M15 9l2.7-2.7M9 15l-2.7 2.7M15 15l2.7 2.7"/><circle cx="5.2" cy="5.2" r="2.4"/><circle cx="18.8" cy="5.2" r="2.4"/><circle cx="5.2" cy="18.8" r="2.4"/><circle cx="18.8" cy="18.8" r="2.4"/>',
};

export function roleSVG(name, color = 'currentColor', size = 24) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" color="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${G[name] || G.solo}</svg>`;
}
export function roleIcon(name, cls = '') {
  return roleSVG(name).replace('<svg ', `<svg class="ic ${cls}" aria-hidden="true" `);
}
export function roleDataURL(name, color = '#e8edff', size = 96) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(roleSVG(name, color, size))}`;
}
