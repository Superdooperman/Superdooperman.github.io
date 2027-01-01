import { CRAB_BONUS } from './rules.js';

export const CREDIT = 'Fan-made companion for Fleet: The Dice Game by Benjamin Pinchback &amp; Matthew D. Riddle (Eagle-Gryphon Games). Not affiliated.';
export const COPYRIGHT = '© 2026 Superdooperman';

const part = (title, body, isOpen) => `<details${isOpen ? ' open' : ''}><summary>${title}</summary>${body}</details>`;
const list = (...items) => `<ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;

export const helpHtml = () => `
<h2>How to play</h2>
${part('A round', list(
    '<b>Boat:</b> the first player rolls. Each captain takes one die, then everybody uses the one left.',
    '<b>Income:</b> 1 coin, plus Lobster and Ridback Canning bonuses. Ten at most.',
    '<b>Fishing:</b> even rounds only. Boats with room catch 1 fish; Oyster boats manage 2.',
    '<b>Town:</b> as the Boat Phase, but with town dice and a single boat die.',
  ) + '<p>Ten rounds, or eight solo. You always fill the highest open box in a section.</p>', true)}
${part('Using a die', list(
    'Species: next box in that column.', '3 Coins: three coins.', 'Harbor or Wharf: next box on any ship or building.',
    'Market: 2 to 7 coins. The more fish you hold, the better it pays.', 'Any die can be 1 coin instead.',
  ))}
${part('Licenses', list(
    '<b>Shrimp</b> (the die you choose): counts as any face. Level 2 adds a star action; level 3 uses the face twice as well.',
    '<b>Cod:</b> 1, 2 or 3 coins whenever you launch a boat, harbor boats included.',
    '<b>Lobster:</b> income goes up by 1, 2 or 3.',
    '<b>Swordfish:</b> after the Fishing Phase, a star; a star and a coin; or two stars.',
    '<b>Oyster:</b> trade a boat’s second fish for a coin. Boats hold 6, 8, then 10.',
  ) + '<p>A new level replaces the old one. Every second license pays 2 coins, and third licenses score 5, 6, 7, 4 and 3 VP in sheet order.</p>')}
${part('Coins and stars', '<p>Each coin moves you one box along the track. Land on a star and you may fill the next box in any section, which can set off more effects. Stars won while fishing wait until the nets are in.</p>')}
${part('Harbor', list(
    `<b>King Crab:</b> a 5 VP license and one scoring bonus nobody else can take (${Object.values(CRAB_BONUS).join('; ')}). It tops out at 10 VP.`,
    '<b>Captain’s Club:</b> three fishing trips just for you, without the Swordfish bonus.',
    '<b>Research Vessels:</b> 1 VP each. They never fish.',
    '<b>Barge:</b> before each fishing trip it takes 1 fish per full boat, up to 10.',
    '<b>Inuit:</b> two canoes holding 4 fish each.',
  ))}
${part('Wharf', list(
    '<b>Casino:</b> reroll your chosen die once. 2 VP.', '<b>Ama’s Bank &amp; Trust:</b> 2 VP a box.',
    '<b>Seafood Buffet:</b> boat dice can fill species hexes, for 1, 3, 6, 10 or 15 VP.',
    '<b>Salvage Yard:</b> three times, turn a die into a star action. 2 VP.', '<b>Fisherman’s Pub:</b> 10 VP once all four boxes are filled.',
    '<b>Bait Shop:</b> a die used as a coin pays 2. 2 VP.', '<b>Smokehouse:</b> Market pays 2 more. 3 VP.',
    '<b>Ridback Canning:</b> 1 more income per full boat. 1 VP.',
  ))}
${part('Solo', '<p>Captain Ruth drafts against you and crosses out boxes from the bottom of your sheet: two for her own die, one for the shared die. The ⚓ mark shows where she is headed.</p>')}
${part('Controls', '<p>Tap anything that glows. With a controller: D-pad or left stick moves, A confirms, B goes back, LB and RB change sheet tabs. Arrow keys, Enter and Escape work too.</p>')}
${part('About', `<p>${CREDIT}</p><p>${COPYRIGHT}</p><p>You still need the real game for the full rules. All artwork here is original.</p>`)}
`;
