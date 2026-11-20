// Casting call choices -> endings. Pure.
export const CANDIDATES = ['viva', 'dunya', 'flo', 'marlowe', 'zee'];
export const ENDINGS = [
  { id: 'viva', choice: 'viva', title: 'THE CHECKMATE CUT', secret: false },
  { id: 'dunya', choice: 'dunya', title: 'COLD SAND', secret: false },
  { id: 'flo', choice: 'flo', title: 'JAM SESSION', secret: false },
  { id: 'marlowe', choice: 'marlowe', title: 'ESCAPE ACT', secret: false },
  { id: 'zee', choice: 'zee', title: 'SKY WRITING', secret: false },
  { id: 'ensemble', choice: 'ensemble', title: 'IT\'S AN ENSEMBLE', secret: true },
  { id: 'cat', choice: 'cat', title: 'CAST THE CAT', secret: true },
];
export const ENDING_IDS = ENDINGS.map(e => e.id);
export const ENDING_TOTAL = ENDINGS.length;

// The ensemble option appears when you click the headshot pile OR have found 10+ eggs.
export const ENSEMBLE_EGG_THRESHOLD = 10;

export function availableChoices({ ensembleRevealed = false, catRevealed = false, eggs = 0 } = {}) {
  const out = [...CANDIDATES];
  if (ensembleRevealed || eggs >= ENSEMBLE_EGG_THRESHOLD) out.push('ensemble');
  if (catRevealed) out.push('cat');
  return out;
}

export function endingFor(choice) {
  const e = ENDINGS.find(x => x.choice === choice);
  if (!e) throw new Error('unknown choice ' + choice);
  return e;
}

export function recordEnding(save, id) {
  const isNew = !save.endings[id];
  save.endings[id] = true;
  return isNew;
}
export const endingCount = save => ENDING_IDS.filter(id => save.endings[id]).length;
