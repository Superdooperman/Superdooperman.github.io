// Original line art, drawn for this app. 48x48 grid, coloured with currentColor.
const ART = {
  shrimp: '<path d="M36 13C24 6 9 12 9 26c0 9 7 15 15 15 4 0 7-1 9-4-8 1-13-4-13-10 0-7 7-10 16-8 4 0 6-3 0-6z"/><path d="M36 13c3-4 6-6 10-7M37 15c4-2 6-2 9-1M33 37l6 5M33 37l7 0" class="ln"/><path d="M14 17l6 5M10 26h9M13 35l7-4M21 40l2-6" class="cut"/><circle cx="33" cy="15.500" r="1.600" class="hole"/>',
  cod: '<path d="M3 25c6-9 14-13 23-12 5 1 9 4 12 8l8-7c-2 7-2 13 0 20l-8-7c-4 6-9 9-15 9C14 36 7 32 3 25z"/><path d="M18 13l7-7 5 8zM19 36l5 6 4-7z"/><path d="M15 17c3 5 3 10 0 15M22 21c3 2 3 5 0 7M29 20c3 2 3 6 0 9" class="cut"/><circle cx="10" cy="23" r="1.800" class="hole"/>',
  lobster: '<path d="M24 14c5 0 7 4 7 9s-2 9-3 12l4 8H16l4-8c-1-3-3-7-3-12s2-9 7-9z"/><path d="M17 18C10 17 7 13 7 9c-4-4-3-7 0-8 0 3 2 4 4 4 1-2 3-3 5-2 2 5-1 8-4 8 1 2 3 3 6 4zM31 18c7-1 10-5 10-9 4-4 3-7 0-8 0 3-2 4-4 4-1-2-3-3-5-2-2 5 1 8 4 8-1 2-3 3-6 4z"/><path d="M17 24l-8 2M18 29l-8 4M31 24l8 2M30 29l8 4M22 14l-2-7M26 14l2-7" class="ln"/><path d="M18 26h12M19 31h10M20 36h8" class="cut"/>',
  swordfish: '<path d="M1 21l17 0c5-3 10-4 15-2l6 2 7-8c-1 6-1 11 1 18l-9-6c-6 5-15 7-23 2-3-1-4-3-4-5z"/><path d="M19 19c1-6 4-9 8-11-1 4 0 7 3 11zM22 29l-3 8 9-8z"/><circle cx="17" cy="23" r="1.400" class="hole"/><path d="M22 21c1 2 1 4 0 7" class="cut"/>',
  oyster: '<path d="M8 32C2 22 8 9 21 7c12-2 22 6 21 17-1 8-7 11-12 14-8 5-17 2-22-6z"/><path d="M13 30c-3-8 1-16 10-17 8-1 14 4 13 10-1 5-5 7-9 9-5 3-11 2-14-2z" class="cut"/><path d="M19 27c-2-5 1-8 5-8 4-1 7 2 6 5" class="cut"/><circle cx="25" cy="26" r="3.200" class="hole"/>',
  crab: '<path d="M24 17c9 0 14 4 14 10s-6 10-14 10-14-4-14-10 5-10 14-10z"/><path d="M12 21C5 19 3 14 5 7c2 3 4 4 6 3 1-2 3-3 5-2 1 6-1 8-5 9 0 2 2 3 4 3zM36 21c7-2 9-7 7-14-2 3-4 4-6 3-1-2-3-3-5-2-1 6 1 8 5 9 0 2-2 3-4 3z"/><path d="M11 27l-8 1-2 6M12 32l-6 4v6M36 27l9 1 2 6M36 32l6 4v6M20 18l-2-5M28 18l2-5" class="ln"/><path d="M18 30c4 3 8 3 12 0" class="cut"/>',
  harbor: '<circle cx="24" cy="9" r="5" class="ln"/><path d="M24 14v28M15 20h18M7 28c1 9 8 14 17 14s16-5 17-14" class="ln thick"/><path d="M2 32l6-9 6 8zM46 32l-6-9-6 8z"/>',
  wharf: '<path d="M6 44V24l10-8 10 8v20zM29 44l2-27h8l2 27z"/><path d="M30 9h10v6H30z"/><path d="M28 8l7-6 7 6z"/><path d="M12 44V33h8v11M31 26h9M30 34h11" class="cut"/><path d="M1 45h46" class="ln"/>',
  market: '<path d="M6 6h36l4 13H2z"/><path d="M2 19c0 6 8 6 9 0 1 6 8 6 9 0 1 6 8 6 8 0 1 6 8 6 9 0 1 6 9 6 9 0z"/><path d="M7 27v17h34V27" class="ln"/><path d="M8 33h32v5H8z"/><path d="M14 7l-3 12M24 7v12M34 7l3 12" class="cut"/>',
  coin: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="14" class="cut"/><path d="M24 15v18M18 20h12M17 27c1 5 4 6 7 6s6-1 7-6" class="cut"/>',
  coins: '<circle cx="13" cy="15" r="10"/><circle cx="13" cy="15" r="6" class="cut"/><circle cx="35" cy="15" r="10"/><circle cx="35" cy="15" r="6" class="cut"/><circle cx="24" cy="34" r="10"/><circle cx="24" cy="34" r="6" class="cut"/>',
  star: '<path d="M24 3l6.200 13.400 14.600 1.700-10.800 10 2.900 14.400L24 35.300 11.100 42.500 14 28.100 3.200 18.100l14.600-1.700z"/>',
  fish: '<path d="M4 24c5-8 12-11 19-10 5 1 9 4 12 7l9-7c-2 7-2 13 0 20l-9-7c-4 5-8 8-13 8C14 35 8 31 4 24z"/>',
  wheel: '<circle cx="24" cy="24" r="13" class="ln thick"/><circle cx="24" cy="24" r="4"/><path d="M24 2v44M2 24h44M8.500 8.500l31 31M39.500 8.500l-31 31" class="ln"/>',
  undo: '<path d="M8 20h20a11 11 0 0 1 0 22H16M8 20l10-10M8 20l10 10" class="ln thick"/>',
  menu: '<path d="M7 13h34M7 24h34M7 35h34" class="ln thick"/>',
  check: '<path d="M8 25l11 11L41 11" class="ln thick"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ART[name] || ''}</svg>`;

const HULLS = {
  boat: '<path d="M3 19h54l-7 13H11z"/><path d="M19 9h15v10H19zM38 3h2.500v16H38z"/><path d="M22 12h4v3h-4zM28 12h4v3h-4z" class="cutfill"/>',
  canoe: '<path d="M4 14c3 4 8 6 26 6s23-2 26-6c0 9-7 15-26 15S4 23 4 14z"/><path d="M14 8l9 14" class="ln"/>',
  barge: '<path d="M2 17h56l-5 15H7z"/><path d="M42 5h11v12H42zM8 12h28v5H8z"/><path d="M45 8h5v3h-5z" class="cutfill"/>',
  liner: '<path d="M2 20h56l-8 12H9z"/><path d="M10 14h38v6H10zM15 8h26v5H15zM30 2h6v5h-6z"/>',
};
export const hull = (kind, cls = '') => `<svg class="hull ${cls}" viewBox="0 0 60 34" aria-hidden="true">${HULLS[kind]}</svg>`;

export const compass = `<svg class="compass" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="100" cy="100" r="92"/><circle cx="100" cy="100" r="86" stroke-dasharray="1.500 6" stroke-width="5"/><circle cx="100" cy="100" r="58"/></g><g fill="currentColor"><path d="M100 4l13 83-13 13zM196 100l-83 13-13-13zM100 196l-13-83 13-13zM4 100l83-13 13 13z"/><path opacity=".45" d="M100 4L87 87l13 13zM196 100l-83-13-13 13zM100 196l13-83-13-13zM4 100l83 13 13-13z"/><path opacity=".6" d="M157 43l-35 48-13 0zM157 157l-48-35 0-13zM43 157l35-48 13 0zM43 43l48 35 0 13z"/></g></svg>`;
