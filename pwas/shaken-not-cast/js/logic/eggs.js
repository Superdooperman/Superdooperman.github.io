// Easter egg catalogue + tracker. Pure.
export const EGGS = [
  { id: 'eyebrow', name: 'The Eyebrow', where: 'Title: click Rob\'s eyebrow', caption: 'One eyebrow, raised. A classic. Rob strains a muscle.' },
  { id: 'sparkle', name: 'Sparkle Mode', where: 'Title: type SPARKLE or tap Rob 5 times', caption: 'Rob sparkles in sunlight now. He is not thrilled about it.' },
  { id: 'statue', name: 'Golden Statue', where: 'Monte Carlo: click the gold statue', caption: '"It\'s fine," says the statue. "Just very expensive paint."' },
  { id: 'martini', name: 'Give A Damn', where: 'Monte Carlo: click the martini', caption: '"Shaken or stirred?" Rob: "Do I look like I... um. Either. Sorry."' },
  { id: 'watch', name: 'Wristwatch Laser', where: 'Monte Carlo: press X (or tap X)', caption: 'The watch laser slices the deck in half. Quentin: "THAT WAS A LOAN."' },
  { id: 'bowler', name: 'Golden Bowler', where: 'Swiss Alps: ski through the gold bowler hat', caption: 'Brim\'s spare hat. Steel brim. Do NOT frisbee it at statues.' },
  { id: 'cello', name: 'Cello Sled', where: 'Swiss Alps: grab the cello case', caption: 'A cello case makes a fine toboggan. Ask the man with the serious face.' },
  { id: 'shaker', name: 'Shaken, Not Stirred', where: 'Swiss Alps: collect 10 martinis in one run', caption: 'Ten martinis, all shaken by the moguls. None stirred. None spilled.' },
  { id: 'ejector', name: 'Ejector Seat', where: 'London: use EJECT 5 times in one chase', caption: 'Five suitcases ejected. Quentin\'s whole holiday wardrobe is on the A4.' },
  { id: 'invisible', name: 'Invisible Car', where: 'London: use SMOKE 3 times in one chase', caption: 'So much smoke the car went invisible. Very early two-thousands.' },
  { id: 'tenet', name: 'TENET', where: 'London: click the TENET billboard', caption: 'TENET. Reads the same both ways. So does Rob\'s expression.' },
  { id: 'shell', name: 'The Seashell', where: 'Lair Lagoon: swim to the seashell', caption: 'A seashell! Someone should walk out of the sea holding this. Iconically.' },
  { id: 'teeth', name: 'Steel Teeth', where: 'Lair Lagoon: click Gnasher on his boat', caption: 'Gnasher grins. *PING*. Dental plan: extremely comprehensive.' },
  { id: 'carsub', name: 'Car-Submarine', where: 'Lair Lagoon: touch the white car on the sea floor', caption: 'This car is also a submarine. Quentin: "Return it DRY, please."' },
  { id: 'lasertable', name: 'Laser Table', where: 'Volcano Lair: fly low over the laser table', caption: '"No, Mr Pattinson, I expect you to—" "...dust it? Sure."' },
  { id: 'jetpack', name: 'Original Jetpack', where: 'World map: click the little jetpack flyer', caption: 'A jetpack. Still the most practical way to leave a party.' },
  { id: 'safari', name: 'Safari Suit', where: 'World map: click the tourist', caption: 'A safari suit with flared trousers. Bold. Iconic. Washable.' },
  { id: 'batcloud', name: 'Bat Cloud', where: 'World map: click the odd cloud', caption: 'A bat-shaped signal on a cloud. Rob: "...wrong job. Probably."' },
  { id: 'sandworm', name: 'Sandworm', where: 'World map: click the desert', caption: 'The desert rumbles. Something BIG says hello. Rob waves. Calmly.' },
  { id: 'cup', name: 'A Familiar Cup', where: 'Casting Call: click the trophy cup', caption: 'Rob: "I\'ve held one of these before. It didn\'t... end great."' },
  { id: 'otherfellow', name: 'The Other Fellow', where: 'Fail any mission twice', caption: '"This never happened to the other fellow." It did. Constantly.' },
];
export const EGG_IDS = EGGS.map(e => e.id);
export const EGG_TOTAL = EGGS.length;
export const eggById = id => EGGS.find(e => e.id === id);

export const eggCount = save => EGG_IDS.filter(id => save.eggs[id]).length;
export const hasEgg = (save, id) => !!save.eggs[id];

// Returns the egg record if newly found, null if already found or unknown.
export function findEgg(save, id) {
  const egg = eggById(id);
  if (!egg || save.eggs[id]) return null;
  save.eggs[id] = true;
  return egg;
}

export function findAll(save) {
  for (const id of EGG_IDS) save.eggs[id] = true;
  return EGG_TOTAL;
}

// Text-code detector for typed codes (e.g. SPARKLE on the title screen).
export function matchCode(buffer, code) {
  return String(buffer).toUpperCase().endsWith(code.toUpperCase());
}
