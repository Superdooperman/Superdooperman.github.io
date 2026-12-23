/* EdgeTable Field Guide: Chrome Harbor SRD. © 2026 Superdooperman
 * A built-in, 100% original starter reference (rules, roles, combat, gear, chrome, hacking, city and
 * GM kit) so anyone without rulebooks can play a full session. Ships with the app as plain data:
 * it is never written to IndexedDB and never mixed into the user's private imported packs.
 * Pure data + pure functions (no DOM). */

export const FIELD_GUIDE_NAME = 'EdgeTable Field Guide — Chrome Harbor SRD';
export const FIELD_GUIDE_ID = 'builtin-field-guide';

export const FIELD_GUIDE_CATEGORIES = [
  { id: 'core', label: 'Core Rules' },
  { id: 'roles', label: 'Runner Roles' },
  { id: 'combat', label: 'Combat & Wounds' },
  { id: 'arsenal', label: 'Street Arsenal' },
  { id: 'chrome', label: 'Chrome & Gear' },
  { id: 'hacking', label: 'Quick Hacking' },
  { id: 'harbor', label: 'Chrome Harbor & GM Kit' },
];

const E = (id, category, title, tags, body) => ({ id, category, title, tags, body: body.trim() });

export const FIELD_GUIDE_ENTRIES = [
  /* ---------------- Core Rules ---------------- */
  E('checks', 'core', 'How Checks Work: Stat + Skill + 1d10', ['check', 'roll', 'dice', 'beginner'], `
Whenever a runner tries something risky and the outcome is in doubt, roll a check:

**Stat + Skill + 1d10**

- **Stat** is raw ability, from 2 to 10. 5 is average, 8 is great.
- **Skill** is training, from 0 to 10. 0 means untrained but still allowed to try.
- **1d10** is the luck of the moment.

Compare the total to the **Target Difficulty (DV)** the GM sets. Equal or higher succeeds.

*Example:* Kestrel sneaks past a guard with COOL 8, Stealth 4, and rolls a 6: 8 + 4 + 6 = **18**, which beats an Average DV of 15.

If nobody is opposing you, the GM picks a DV. If someone is opposing you, both sides roll and the higher total wins (ties go to the defender, or the GM can call a stalemate).`),

  E('difficulty', 'core', 'Target Difficulties', ['dv', 'difficulty', 'check', 'gm'], `
Pick a DV that matches how hard the job is:

- **Easy: DV 10.** Almost routine; a trained runner rarely fails.
- **Average: DV 15.** A real challenge that needs skill or a good roll.
- **Hard: DV 20.** Needs a skilled runner and some luck.
- **Extreme: DV 25.** Only experts pull this off, and usually not on the first try.
- **Legendary: DV 30.** The stuff of street legends. Luck, help and chrome all matter.

New GM tip: when in doubt, say **Average 15** and adjust by 5 up or down if the situation is clearly harder or easier.`),

  E('exploding', 'core', 'Exploding 10s & Fumble 1s', ['exploding', 'critical', 'crit', 'fumble', 'dice'], `
The d10 can swing wildly at both ends:

- **Natural 10: critical success.** Roll the d10 again and **add** it. If that roll is also a 10, keep rolling and adding.
- **Natural 1: fumble.** Roll the d10 again and **subtract** it. If that roll is also a 1, keep rolling and subtracting.
- Any other first roll counts as-is.

*Example:* Glitch rolls a 10, then a 10, then a 3. The die counts as 10 + 10 + 3 = 23. A legendary moment!

EdgeTable does this automatically: exploding dice glow, fumbles are flagged, and every die shows in the shared log.`),

  E('luck', 'core', 'Spending Luck', ['luck', 'beginner'], `
Every runner has a **Luck** pool equal to their LUCK stat. Before you roll, you may spend Luck points, one at a time, adding **+1 per point** to that roll.

- You choose how much to spend before the die is rolled.
- Spent Luck stays spent until the crew takes a solid rest or the session ends (the GM decides).
- Luck is perfect for the roll that really matters: the last shot, the lock that must open, the lie that must land.

In EdgeTable, tap **+** next to Luck on the Dice panel before you roll. The spent points show on the result.`),

  E('modifiers', 'core', 'Modifiers & Helping', ['modifier', 'mods', 'help', 'teamwork', 'opposed'], `
The GM can adjust a check for the situation:

- **+1 to +3** for good conditions: the right tools, surprise, a clever plan, high ground.
- **−1 to −3** for bad conditions: darkness, rain, wounds, being rushed, poor tools.
- **−4 or worse** for truly awful conditions: pitch black, a broken arm, a moving vehicle at speed.

**Helping:** if another runner can realistically assist, the helper rolls their own relevant check. Success gives the main roller **+2** (or +3 if the GM says the help was excellent). Only one helper bonus applies.

**Wounds:** a badly hurt runner may take a penalty; see the Wound Track entry.`),

  E('humanity', 'core', 'Humanity & Chrome Cost', ['humanity', 'chrome', 'empathy', 'cyberware'], `
Chrome makes you stronger, but every piece costs a little of what makes you human.

- **Humanity maximum = EMP × 10.** A runner with EMP 7 starts with 70 Humanity.
- Each piece of cyberware lists a **Humanity cost**. Subtract it when the chrome is installed.
- **Humanity below 20:** the runner grows cold and detached; social checks with EMP take −2.
- **Humanity at 0 or below:** the runner snaps and becomes an NPC under the GM's control, unless the table agrees on a long recovery arc.

Street Medics and good therapy can restore some Humanity over downtime. Keep a little of yourself.`),

  /* ---------------- Runner Roles ---------------- */
  E('roles-overview', 'roles', 'The Ten Runner Roles', ['roles', 'archetype', 'class', 'beginner'], `
Each role has a **special ability** that only that role gets. Pick what sounds fun; every role can fight, sneak and talk.

- **Solo** (Combat Sense): hired muscle and bodyguard. Best at fighting and staying alive. *Tip:* add Combat Sense to initiative, and you spot ambushes first.
- **Netrunner** (Interface): hacker who slips into cameras, locks and networks. *Tip:* run the Quick Hacking loop while the crew handles the guards.
- **Techie** (Jury Rig): builder and repairer of machines, weapons and chrome. *Tip:* fix broken gear mid-gig, or improvise a gadget from junk.
- **Fixer** (Street Contacts): deal-maker who knows everyone. *Tip:* roll Contacts to find gear, information or a way in.
- **Medtech** (Medical Tech): street medic who patches the crew. *Tip:* keep someone alive long enough for Rapid Med-Evac.
- **Rocker** (Charismatic Lead): performer who moves crowds. *Tip:* turn a bar, a protest or a gang into allies.
- **Nomad** (Family Ties): road-family driver and scout. *Tip:* call on relatives for rides, supplies or backup.
- **Media** (Credibility): reporter chasing the truth. *Tip:* convince people to talk, and make powerful enemies scared of exposure.
- **Exec** (Resources): corporate climber with money and influence. *Tip:* get access, funds or a company team when it counts.
- **Law Enforcer** (Authority): cop or hired security. *Tip:* flash a badge, call backup, or lean on suspects.

Add your special ability level to the relevant roll, the same way you add a skill.`),

  E('roles-crew', 'roles', 'Building a Balanced Crew', ['crew', 'party', 'roles', 'gm'], `
A crew of three to five works best. A handy mix:

- **One fighter** (Solo or Law Enforcer) to handle trouble.
- **One hacker or tech** (Netrunner or Techie) to open doors and shut down alarms.
- **One face** (Fixer, Rocker, Media or Exec) to talk, bribe and bluff.
- **One support** (Medtech or Nomad) to heal and get everyone out.

Smaller crews can double up: a Solo with First Aid, or a Fixer who drives. Every runner should have at least one non-combat skill they are proud of.`),

  /* ---------------- Combat & Wounds ---------------- */
  E('initiative', 'combat', 'Turn Order: REF + 1d10', ['initiative', 'turn', 'combat'], `
When a fight starts, everyone rolls **initiative**:

**REF + 1d10** (+ Combat Sense for Solos, + chrome bonuses such as Reflex Wire)

- Highest total acts first, then down the list.
- Ties: the higher REF goes first; if still tied, reroll the tie.
- One full pass through the list is a **round**, roughly 3 seconds of action.

In EdgeTable, the GM adds combatants on the Scene panel and taps **Next** to move the turn marker.`),

  E('turn', 'combat', 'Your Turn: Move + Action', ['turn', 'action', 'move', 'combat'], `
On your turn you get:

1. **Move:** up to your MA × 3 meters (about MA squares on a 2 m grid), or half that while staying careful and quiet.
2. **One main action:** attack, aim, reload, use an item, hack, help an ally, or sprint (move again instead of acting).

Quick free things (shout a warning, drop something) do not use your action. The GM can allow a second attack at −3 to both.`),

  E('range', 'combat', 'Range Bands & Attack Checks', ['range', 'bands', 'attack', 'dv', 'ruler'], `
Attacks are checks: **REF + Weapon Skill + 1d10** against a DV set by range. EdgeTable's default bands (editable in Settings):

- **Point-Blank** (touching to 2 m): DV 10
- **Close** (up to 10 m): DV 15
- **Medium / Mid** (up to 30 m): DV 20
- **Long** (up to 60 m): DV 25
- **Far / Extreme** (up to 120 m): DV 30

Each weapon lists its best band. Outside it, add +5 DV per band away. Melee attacks are Point-Blank and opposed by the target's REF + dodge or brawling skill + 1d10.

Use the map **range ruler** to measure between minis and read the band.`),

  E('hit-location', 'combat', 'Hit Locations (1d10)', ['hit location', 'location', 'damage'], `
When an attack hits, roll **1d10** to see where:

- **1:** Head
- **2–4:** Torso
- **5:** Right Arm
- **6:** Left Arm
- **7–8:** Right Leg
- **9–10:** Left Leg

**Aimed shots** pick the location but take −4 to the attack.

- **Head hits** double the damage that gets through armor.
- A **limb** that takes heavy damage is disabled until treated.

EdgeTable rolls the hit location for you on attack rolls and shows it in the log.`),

  E('armor', 'combat', 'Armor SP & Ablation', ['armor', 'sp', 'ablation', 'damage', 'beginner'], `
Armor is rated in **Stopping Power (SP)** for each body location.

1. Roll the weapon's damage.
2. Subtract the SP of the location that was hit.
3. If anything is left, that much marks **wounds**.
4. If the armor was pierced (damage got through), it takes **ablation**: that location's SP drops by **1**. Tap the **−1** button next to that location on the Sheet.

*Example:* A Kestrel-9 hits the torso for 9 damage. The target wears a Street Kevlar Vest (SP 12). 9 − 12 = 0, so no wound and no ablation. The next shot rolls 14: 14 − 12 = 2 wounds, and the vest drops to SP 11.

Armor-piercing weapons halve SP (round down) before subtracting.`),

  E('wounds', 'combat', 'Wound Track & Lethality', ['wounds', 'wound track', 'stun', 'death save', 'lethality', 'hp'], `
The default track has **40 boxes** in groups of four: **Light, Serious, Critical, Mortal 0 to Mortal 6**.

- **Light (1–4):** scratched and sore, no penalty.
- **Serious (5–8):** −2 to checks.
- **Critical (9–12):** −4 to checks, half Move.
- **Mortal (13+):** down and dying; make death saves.

**Stun save:** after a damaging hit, roll 1d10 at or under BODY, minus a penalty that grows with the wound state. Fail and you lose your next turn.
**Death save:** while Mortal, roll 1d10 at or under BODY minus the Mortal level. Fail and the runner dies.

**Cinematic (forgiving):** stun saves on big hits only, and death saves when it matters; Luck, retreats, deals or a medic can save a runner.
**Classic:** stun save every time you take damage, death save every turn while Mortal. No safety net.

The HP rulesets use hit points instead (40 HP, Seriously Wounded at half).`),

  E('cover-healing', 'combat', 'Cover, Healing & Med-Evac', ['cover', 'healing', 'medic', 'first aid', 'med-evac'], `
**Cover:** hiding behind something solid means attacks against you take +4 DV if you are half covered, or miss entirely if you are fully covered, unless the attacker moves around it. Light cover (crates, car doors) can be shot through, but it adds its own SP.

**Healing:**
- **First Aid** (DV 15) stops bleeding and restores 1d6 wound boxes once per injury.
- A **Med-Patch** restores 1d6 boxes and needs no roll.
- A **Medtech** with Medical Tech treats Serious or worse wounds: 2d6 boxes per hour of care.
- Rest heals 1 box per full day for Light wounds, slower for worse ones.

**Rapid Med-Evac:** in Chrome Harbor, anyone with a med-evac subscription can call an armored ambulance crew. They arrive in about 7 minutes and stabilize anyone still breathing.`),

  /* ---------------- Street Arsenal ---------------- */
  E('weapons-ranged', 'arsenal', 'Ranged Weapons', ['weapons', 'guns', 'kestrel-9', 'viper', 'shotgun', 'carbine', 'arsenal'], `
Original EdgeTable starter weapons. Damage is rolled when you hit.

- **Kestrel-9 Sidearm:** 2d6+1 · best at Close · 12 rounds · 150 eb. *Reliable, concealable, every runner's first gun.*
- **Viper Micro-SMG:** 2d6 · best at Close · 30 rounds · 300 eb. *Spray: once per turn, fire a burst at up to 3 targets in Close range at −2 each.*
- **Harbor Enforcer Shotgun:** 4d6 · best at Close · 6 shells · 450 eb. *Point-Blank hits add +1d6; −1d6 at Mid range and beyond.*
- **Pulse Carbine:** 5d6 · best at Mid · 25 rounds · 900 eb. *Armor-piercing: halves the target's SP.*

Reload takes one action. Keep track of ammo on the Sheet weapon row.`),

  E('weapons-melee', 'arsenal', 'Melee Weapons', ['weapons', 'melee', 'monowire', 'baton', 'arsenal'], `
- **Monowire Blade:** 3d6 · Point-Blank · 600 eb. *Armor-piercing: halves SP. Concealable in a belt buckle or glove.*
- **Shock Baton:** 1d6 + stun · Point-Blank · 120 eb. *Non-lethal: a target damaged by it must make a stun save at −2, even on a Light wound.*
- **Heavy Knife / Improvised:** 1d6+2 · Point-Blank · cheap or free.

Melee attacks are opposed by the defender's REF + dodge or brawling + 1d10. Unarmed strikes do 1d6 − 2, plus 1 at BODY 7 or higher.`),

  E('armor-catalog', 'arsenal', 'Armor Catalog', ['armor', 'sp', 'hoodie', 'vest', 'jacket', 'riot', 'arsenal'], `
SP by location. Prices in eb (Chrome Harbor street cash).

- **Ballistic Hoodie:** Torso 7, Arms 7 · 100 eb. *Looks like streetwear; passes casual searches.*
- **Street Kevlar Vest:** Torso 12 · 200 eb. *Cheap torso protection, worn under a coat.*
- **Armored Moto Jacket:** Head 10, Torso 11, Arms 10 · 350 eb. *The courier classic; also helps in crashes.*
- **Tactical Riot Rig:** Head 14, Torso 16, Arms 14, Legs 14 · 1,200 eb. *Heavy and obvious; −1 REF while worn.*

Armor ablates: −1 SP at a location each time damage gets through there.`),

  /* ---------------- Chrome & Gear ---------------- */
  E('cyberware', 'chrome', 'Cyberware (Chrome)', ['chrome', 'cyberware', 'reflex wire', 'optic', 'weave', 'smart-link'], `
Original EdgeTable chrome. Humanity cost is paid when installed by a Street Medic.

- **Reflex Wire:** 500 eb · Humanity 7. *+2 to initiative.*
- **Optic Zoom Suite:** 300 eb · Humanity 3. *Ignore the range penalty for one band farther; +1 to Awareness checks that rely on sight.*
- **Subdermal Weave:** 800 eb · Humanity 7. *Skin acts as SP 7 on every location; worn armor over it uses the higher SP, not both.*
- **Smart-Link Interface:** 400 eb · Humanity 3. *+1 to attacks with a smart-linked gun.*

Installing chrome takes a day per piece and full price. Second-hand chrome is half price, but the GM rolls 1d10: on a 1 it carries a glitch.`),

  E('street-gear', 'chrome', 'Street Gear', ['gear', 'deck', 'med-patch', 'scrambler', 'grapple'], `
- **Deck-Zero Portable:** 700 eb. *Pocket cyberdeck for Netrunners. Lets you run the Quick Hacking loop remotely; without it you must plug in physically.*
- **Med-Patch Kit:** 50 eb · 3 patches. *Each patch restores 1d6 wound boxes, no roll needed.*
- **Signal Scrambler:** 250 eb. *For 10 minutes, nearby civilian cameras and cheap listening devices record only static. Military gear is unaffected.*
- **Grapple Line:** 80 eb. *Wrist launcher with 30 m of line. Athletics DV 15 to climb it quickly.*
- **Flashlight, burner phone, lockpick set, zip ties:** 10–40 eb each.`),

  /* ---------------- Quick Hacking ---------------- */
  E('hacking-loop', 'hacking', 'Quick Hacking: The 3-Step Net-Ops Loop', ['hacking', 'net', 'netrunner', 'interface', 'beginner'], `
Any first-time GM can run hacking in about 30 seconds:

1. **Breach Node.** The Netrunner rolls **INT + Interface + 1d10** against the node's DV (cheap lock DV 10, office network DV 15, corporate core DV 20, hardened vault DV 25). Failure means an alarm or ICE notices.
2. **Take Control.** Once inside, each device action (loop a camera, unlock a door, turn a turret, copy files) is another Interface check, usually one step easier than the breach.
3. **Jack Out.** Leaving safely is free if no ICE is chasing. If ICE is active, roll Interface against its DV to slip away clean; failure costs 1d6 Humanity or leaves a trace the owners can follow.

Hacking takes one action per step. A Netrunner without a deck must plug in with a cable at the node.`),

  E('ice', 'hacking', 'ICE Obstacles', ['ice', 'hacking', 'security', 'gm'], `
**ICE** (Intrusion Countermeasure Electronics) is defensive software. Pick one per secured node:

- **Watchdog ICE** (DV 12): spots intruders. On a failed breach, it alerts security.
- **Clamp ICE** (DV 15): locks the deck. The Netrunner is stuck until they beat DV 15 to break free.
- **Sting ICE** (DV 17): feedback shock, 2d6 damage straight to the Netrunner (armor does not help).
- **Maze ICE** (DV 20): scrambles the connection; the Netrunner loses their next turn finding the way out.
- **Hunter ICE** (DV 22): traces the Netrunner's real location and calls in a strike team.

Tip: describe ICE as a creature or a mood ("a cold blue hound sniffing the data") so it feels alive at the table.`),

  /* ---------------- Chrome Harbor & GM Kit ---------------- */
  E('harbor-overview', 'harbor', 'Chrome Harbor: City Overview', ['setting', 'chrome harbor', 'city', 'lore'], `
**Chrome Harbor** is a port city built on old shipyards, where megacorp towers rise over neon docks and rusting freight yards. Rain is frequent, rent is cruel, and everyone owes somebody.

- The **Harbor Authority** runs the police, underfunded and often bought.
- The **Tidewater Combine**, a shipping megacorp, owns half the waterfront and wants the other half.
- Street crews, dock unions and data pirates keep the balance of power messy.

Runners take **gigs** from fixers: theft, escort, rescue, sabotage, or finding out who really pulled the trigger. Money is counted in **eb**.`),

  E('district-docks', 'harbor', 'District: The Neon Docks', ['district', 'neon docks', 'setting'], `
Container stacks, noodle barges and night markets under holographic billboards. Loud, crowded and full of smugglers.

- **Who's here:** dock crews, smugglers, fixers, street racers.
- **Landmarks:** the *Glass Lantern* noodle barge (fixer meetups), Pier 19 (black-market chrome), the broken lighthouse.
- **Trouble:** smuggling runs gone wrong, missing couriers, gang turf wars.
- **Good for:** chases on foot across containers, deals in crowded markets.`),

  E('district-towers', 'harbor', 'District: Mid-Tier Towers', ['district', 'mid-tier towers', 'setting'], `
Glass office towers and tidy apartment blocks for corporate middle managers. Clean streets, lots of cameras, private security.

- **Who's here:** Execs, corporate security, off-duty office workers.
- **Landmarks:** Combine Plaza, the Skyline Clinic (legal chrome), the monorail loop.
- **Trouble:** data theft, corporate espionage, whistleblowers who need escorting.
- **Good for:** infiltration, hacking, social scenes where violence draws a quick response.`),

  E('district-rust', 'harbor', 'District: Rust Belt Yard', ['district', 'rust belt', 'setting'], `
Abandoned dry docks and factories at the city's edge, now home to squatters, Nomad camps and illegal fight pits.

- **Who's here:** Nomad families, scavengers, outlaw crews, unlicensed Street Medics.
- **Landmarks:** the *Iron Lung* fight pit, Crane 7 (a lookout with a city-wide view), the chop-shop row.
- **Trouble:** hostage swaps, stolen vehicles, salvage wars.
- **Good for:** ambushes, vehicle scenes, hideouts.`),

  E('enemy-tough', 'harbor', 'Enemy: Alley Tough', ['enemy', 'statblock', 'npc', 'mook'], `
Street mugger or gang lookout. Dangerous in groups.

- **REF** 6 · **BODY** 5 · **COOL** 4
- **Skills:** Sidearm 3, Brawling 4, Intimidate 3
- **Gear:** Shock Baton (1d6 + stun) or Kestrel-9 (2d6+1), Ballistic Hoodie (SP 7)
- **Stays up** until 20 wound boxes are marked
- **Morale:** flees when Serious or when half the gang is down.`),

  E('enemy-security', 'harbor', 'Enemy: Tower Security', ['enemy', 'statblock', 'npc', 'security'], `
Trained corporate guard with backup on speed dial.

- **REF** 7 · **BODY** 6 · **COOL** 6
- **Skills:** Sidearm 5, Brawling 4, Awareness 4
- **Gear:** Viper Micro-SMG (2d6, burst), Street Kevlar Vest (SP 12), radio
- **Stays up** until 28 wound boxes are marked
- **Tactics:** calls for help on the first shot, fights from cover.`),

  E('enemy-drone', 'harbor', 'Enemy: Patrol Drone', ['enemy', 'statblock', 'npc', 'drone'], `
Hovering camera with a light gun, common over the Mid-Tier Towers.

- **REF** 6 · **BODY** 4 (machine)
- **Skills:** Gunnery 4, Awareness 6
- **Gear:** light pulse gun (3d6), armor SP 10 all over
- **Destroyed** after 15 boxes of damage
- **Hackable:** Interface DV 15 to take control or loop its camera feed.`),

  E('enemy-merc', 'harbor', 'Enemy: Chrome Merc', ['enemy', 'statblock', 'npc', 'boss'], `
Professional killer with military chrome. A serious boss for a starting crew.

- **REF** 8 · **BODY** 8 · **COOL** 8
- **Skills:** Rifle 6, Sidearm 6, Brawling 5, Awareness 5
- **Gear:** Pulse Carbine (5d6, armor-piercing), Monowire Blade (3d6), Armored Moto Jacket (SP 11), Reflex Wire, Subdermal Weave
- **Stays up** until 32 wound boxes are marked
- **Tactics:** opens from Long range, closes with the blade when hurt.`),

  E('gig-courier', 'harbor', 'Gig Hook: The Missing Courier', ['gig', 'hook', 'adventure', 'one-shot'], `
**The Missing Courier.** A courier named Pell vanished on a Neon Docks run carrying a sealed data chip. The fixer Vex pays 500 eb each to find Pell and the chip.

- **Lead:** Pell's bike is still chained at Pier 19, and the lock was cut.
- **Twist:** Pell is hiding in the Rust Belt Yard, because the chip proves the Tidewater Combine sank a union boat.
- **Opposition:** two Alley Toughs watching the bike; later a Tower Security pair sent to recover the chip.
- **Choices:** deliver the chip, sell it to the union, or leak it to a Media contact.`),

  E('gig-blackout', 'harbor', 'Gig Hook: Blackout at Crane 7', ['gig', 'hook', 'adventure', 'one-shot'], `
**Blackout at Crane 7.** Someone cut power to the Rust Belt Yard, and a Nomad family asks the crew to find out why before nightfall brings scavengers.

- **Lead:** the yard's power relay shows signs of a remote hack, not sabotage by hand.
- **Twist:** a Patrol Drone is guarding the relay, and a Netrunner from the Combine is using the blackout to strip a buried server.
- **Opposition:** one Patrol Drone, two Alley Toughs, the rival Netrunner.
- **Choices:** restore power, steal the server data, or cut a deal with the rival.`),

  E('gig-clinic', 'harbor', 'Gig Hook: The Skyline Clinic Job', ['gig', 'hook', 'adventure', 'one-shot'], `
**The Skyline Clinic Job.** A Street Medic needs a crate of legit medical supplies from the Skyline Clinic in the Mid-Tier Towers, to treat kids in the Docks for free.

- **Lead:** the clinic's delivery schedule is on its office network (Quick Hacking, DV 15).
- **Twist:** the crate also holds experimental chrome that a Chrome Merc has been hired to collect tonight.
- **Opposition:** Tower Security, Watchdog ICE on the network, one Chrome Merc at the end.
- **Choices:** take only the supplies, grab the chrome too, or expose the clinic.`),
];

/** The built-in guide shaped like a reference pack (see packs.js). Always a fresh copy. */
export function fieldGuidePack() {
  return {
    id: FIELD_GUIDE_ID,
    name: FIELD_GUIDE_NAME,
    builtIn: true,
    source: 'builtin',
    schemaVersion: 1,
    entries: FIELD_GUIDE_ENTRIES.map((e) => ({ ...e, tags: [...e.tags] })),
  };
}

export function categoryLabel(id) {
  const c = FIELD_GUIDE_CATEGORIES.find((x) => x.id === id);
  return c ? c.label : '';
}

export function guideEntry(id) {
  return FIELD_GUIDE_ENTRIES.find((e) => e.id === id) || null;
}

/** Entries in a category ('' or 'all' = every category), optionally filtered by a search query. */
export function filterGuide(query = '', category = 'all') {
  const list = FIELD_GUIDE_ENTRIES.filter((e) => !category || category === 'all' || e.category === category);
  const q = String(query || '').toLowerCase().trim();
  if (!q) return list;
  const words = q.split(/\s+/).filter(Boolean);
  const scored = [];
  for (const e of list) {
    const title = e.title.toLowerCase();
    const tags = e.tags.join(' ').toLowerCase();
    const body = e.body.toLowerCase();
    let score = 0;
    let all = true;
    for (const w of words) {
      let s = 0;
      if (title.includes(w)) s += 8;
      if (tags.includes(w)) s += 5;
      if (body.includes(w)) s += 1;
      if (!s) { all = false; break; }
      score += s;
    }
    if (all) scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.e);
}
