// CLN-21 · the royal court, moved verbatim out of data/npcs.ts's NPCS array (roster.ts reassembles it in order).
import { placeAt } from '../worlds';
import type { NpcDef } from './types';

export const COURT_NPCS: NpcDef[] = [
  {
    id: 'king',
    name: 'King Leo',
    title: 'Sovereign of the Realm',
    config: {
      name: 'King Leo', headDonor: 'minifigkingleo00', bodyDonor: 'minifigkingleo00',
      armColor: 26, handColor: 18, legColor: 38, hipColor: 38,
    },
    ...placeAt('template-01', 'king'),
    // Wave 53 (E5) · the court holds by day; see NpcDef.courtHours' own doc.
    courtHours: true,
    greetSound: 'greeting_king',
    // G-09 · the bank's own random and collision lines (snd043, snd017; game/courtBarks.ts)
    randomSound: 'random_king',
    collisionSound: 'collision_king',
    portrait: '/assets/minifigs/minifigkingleo00.png',
    lines: [
      'Serve the realm well and you shall be knighted! Your quest log ({quests}) marks the path.',
      'A kingdom is built one brick at a time. Yours is coming along nicely.',
      'The night grows dangerous of late. Walls, torches and a strong arm will see you through.',
    ],
    loreLines: [
      { text: 'I am King Leo. Do you like my castle? Richard tells me you want to become a knight.', sound: 'lore_leo_castle' },
      { text: "My land is a wonderful place, but for Cedric and his gang. He's always trying to get his hands on my Kingdom... and his bottom on my throne!", sound: 'lore_leo_cedric1' },
      { text: 'For now though, Cedric still lives in the woods!', sound: 'lore_leo_cedric2' },
      // Wave 64.4 (F-12) · the clip is c1s04t1a, from Leo's scene; the id keeps its old name (assetManifest.json names it). Its text
      // was Richard's c1s01t4a. Every line here is checked against its clip's transcript (loreTranscripts.test.ts).
      { text: "Ignore Cedric! Let me see Richard's new recruit!", sound: 'lore_richard_cedric' },
    ],
    revealAfterQuest: 'knights_arms',
    // kingdom-scale levies, befitting the crown's own seat (Phase 20 4b)
    sideQuests: [
      // Wave 34 (G6.8) · both used to be `kind: 'gather'`, but iron_bar/
      // bread are craft-only recipe outputs (recipes.ts) — the raw-harvest
      // path that feeds a `gather`-kind counter (gameStore.ts) never
      // produces either, so neither objective could ever actually complete.
      // Every craft already bumps `kind: 'craft'` counters with
      // `target: recipe.id`, which equals these targets exactly — a pure
      // relabel, no new wiring.
      {
        id: 'k_iron_levy', kind: 'craft', target: 'iron_bar', need: 3,
        label: 'The crown levies 3 iron bars for the armory',
        xpSkill: 'smithing', xp: 40, rewardItems: { gold: 22 },
      },
      {
        id: 'k_feast', kind: 'craft', target: 'bread', need: 3,
        label: 'Provision the royal table with 3 loaves',
        xpSkill: 'farming', xp: 30, rewardItems: { gold: 16 },
      },
    ],
  },
  {
    id: 'queen',
    name: 'Queen Leonora',
    title: 'Patron of the Homestead',
    config: {
      name: 'Queen Leonora', headDonor: 'minifigqueenleonora00', bodyDonor: 'minifigqueenleonora00',
      armColor: 24, handColor: 18, legColor: 150, hipColor: 24,
    },
    ...placeAt('template-01', 'queen'),
    // Wave 53 (E5) · the court holds by day; see NpcDef.courtHours' own doc.
    courtHours: true,
    greetSound: 'greeting_queen',
    // G-09 · the bank's own random and collision lines (snd035, snd010; game/courtBarks.ts)
    randomSound: 'random_queen',
    collisionSound: 'collision_queen',
    portrait: '/assets/minifigs/minifigqueenleonora00.png',
    lines: [
      'A homestead should be beautiful as well as strong, don’t you agree?',
      'Fresh flowers brighten even the darkest keep.',
    ],
    loreLines: [
      { text: "You've met my husband. He can be a bit pompous you know! A fine king though!", sound: 'lore_queen_husband' },
      { text: 'I am Queen Leonora and I advise Leo on tactics.', sound: 'lore_queen_self' },
      { text: 'Have you met my daughter Princess Storm? Maybe later. Few can match her skills with a sword.', sound: 'lore_queen_daughter' },
    ],
    repTitles: [
      { min: 0, title: 'Patron of the Homestead' },
      { min: 30, title: 'Friend of the Court' },
      { min: 80, title: 'Trusted of the Queen' },
      { min: 160, title: 'Confidante of the Crown' },
    ],
    revealAfterQuest: 'squires_errand',
    sideQuests: [
      {
        id: 'q_flowers', kind: 'gather', target: 'flowers', need: 2,
        label: 'Gather 2 bundles of wildflowers for the court',
        xpSkill: 'woodcutting', xp: 30, rewardItems: { plank: 4, gold: 8 },
      },
      {
        id: 'q_decor', kind: 'build', target: 'flowerbed', need: 2,
        label: 'Plant 2 flower beds around the homestead',
        xpSkill: 'building', xp: 45, rewardItems: { stone: 4, gold: 16 },
      },
      {
        id: 'q_barrels', kind: 'build', target: 'barrel', need: 2,
        label: 'Set out 2 storage barrels for the pantry',
        xpSkill: 'building', xp: 40, rewardItems: { flowers: 2, gold: 14 },
      },
    ],
  },
  {
    id: 'richard',
    name: 'Richard the Strong',
    title: 'Master-at-Arms',
    config: {
      name: 'Richard', headDonor: 'minifigrichardstrong00', bodyDonor: 'minifigrichardstrong00',
      armColor: 34, handColor: 18, legColor: 38, hipColor: 34,
    },
    ...placeAt('template-02', 'richard'),
    greetSound: 'greeting_richard',
    // G-09 · the bank's own random and collision lines (snd037, snd011; game/courtBarks.ts)
    randomSound: 'random_richard',
    collisionSound: 'collision_richard',
    portrait: '/assets/minifigs/minifigrichardstrong00.png',
    lines: [
      'A knight trains every day. The quintain never complains!',
      'Skeletons fear a ready blade. Be that blade.',
    ],
    loreLines: [
      { text: "Greetings! I am Richard the Strong, and I welcome you to LEGO Creator Knights' Kingdom.", sound: 'lore_richard_greet' },
      { text: "Don't worry. I'll be here to help you throughout.", sound: 'lore_richard_reassure' },
      { text: "I'll introduce you to some friends and foes along the way!", sound: 'lore_richard_friendsfoes' },
      // I42 · the line that used to sit here (`lore_richard_cedric`) is KING
      // LEO's voice, not Richard's. It was playing in Richard's run with his
      // portrait over it. Moved to Leo, where the recording actually belongs.
      // Its text, "Did you keep up alright? … the evil Cedric the Bull", was
      // Richard's own c1s01t4a, never imported; wave 64.4 gave Leo's line the
      // words his clip speaks.
      { text: 'Farewell, my good Knight!', sound: 'lore_richard_farewell' },
    ],
    repTitles: [
      { min: 0, title: 'Master-at-Arms' },
      { min: 30, title: 'Sparring Partner' },
      { min: 80, title: 'Richard’s Trusted Blade' },
      { min: 160, title: 'Champion of the Yard' },
    ],
    revealAfterQuest: 'forge_ahead',
    sideQuests: [
      {
        id: 'r_slay2', kind: 'kill', target: 'any', need: 2,
        label: 'Defeat 2 of the creatures that stalk the night',
        xpSkill: 'combat', xp: 60, rewardItems: { iron_bar: 1, gold: 14 },
      },
      {
        id: 'r_slay4', kind: 'kill', target: 'any', need: 4,
        label: 'Drive back 4 raiders or skeletons',
        xpSkill: 'combat', xp: 120, rewardItems: { iron_bar: 2, gold: 24 },
      },
      // location-bound (Phase 20 4b): landing a joust pass is only possible
      // here at his own Tourney Grounds
      {
        id: 'r_lists', kind: 'joust', target: 'any', need: 3,
        label: 'Land 3 solid passes at the lists',
        xpSkill: 'combat', xp: 90, rewardItems: { gold: 18 },
      },
      // Wave 25 · Tam's recruitment errand — gated on actual knighthood
      // ('knights_arms', the real knighting moment: see data/quests.ts),
      // not merely on Richard being revealed. `need: 2` matches r_slay2's
      // own precedent, the smallest kill count already offered here — a
      // recruitment quest should read as a real, short proving errand, not
      // a multi-stage saga.
      {
        id: 'r_squire', kind: 'kill', target: 'any', need: 2,
        needsQuest: 'knights_arms',
        label: 'Prove you can lead as well as fight — put down 2 more foes',
        xpSkill: 'combat', xp: 70, rewardItems: { gold: 20 },
      },
    ],
  },
  {
    id: 'john',
    name: 'John of Mayne',
    title: 'Quartermaster',
    config: {
      name: 'John', headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigjohnmayne00',
      armColor: 30, handColor: 18, legColor: 38, hipColor: 38,
    },
    // with the court: the original's own King's Approach has him in the King's train, the River Landing does not
    ...placeAt('template-01', 'john'),
    greetSound: 'greeting_john',
    // G-09 · the bank's own random and collision lines (snd031, snd007; game/courtBarks.ts)
    randomSound: 'random_john',
    collisionSound: 'collision_john',
    portrait: '/assets/minifigs/minifigjohnmayne00.png',
    lines: [
      'The stores always want for more. Wood, stone, fish — bring what you can.',
      'An army marches on its stomach, and a kingdom builds on its warehouse.',
    ],
    repTitles: [
      { min: 0, title: 'Quartermaster' },
      { min: 30, title: 'Reliable Supplier' },
      { min: 80, title: "John's Right Hand" },
      { min: 160, title: 'Warden of the Stores' },
    ],
    revealAfterQuest: 'cozy_beginnings',
    sideQuests: [
      {
        id: 'j_wood', kind: 'gather', target: 'wood', need: 6,
        label: 'Deliver 6 wood logs to the stores',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { stone: 3, gold: 10 },
      },
      {
        id: 'j_fish', kind: 'gather', target: 'fish', need: 3,
        label: 'Catch 3 fish for the kitchens',
        xpSkill: 'fishing', xp: 50, rewardItems: { plank: 5, gold: 14 },
      },
      {
        id: 'j_planks', kind: 'craft', target: 'plank', need: 6,
        label: 'Mill 6 planks for the carpenters',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { flowers: 1, gold: 12 },
      },
    ],
  },
  {
    id: 'storm',
    name: 'Princess Storm',
    title: 'Blade of the Battle Dome',
    config: {
      name: 'Princess Storm', headDonor: 'minifigprincessstorm00', bodyDonor: 'minifigprincessstorm00',
      armColor: 24, handColor: 18, legColor: 150, hipColor: 24,
    },
    // at her own small arena (BattleDome.tsx), as her mother has it: "Few can match her skills with a sword."
    ...placeAt('template-06', 'storm'),
    greetSound: 'greeting_storm',
    // G-09 · the bank's own random and collision lines (snd048, snd046; game/courtBarks.ts)
    randomSound: 'random_storm',
    collisionSound: 'collision_storm',
    portrait: '/assets/minifigs/minifigprincessstorm00.png',
    lines: [
      "My mother talks up my swordplay to every traveler who'll listen. Care to see for yourself?",
      'First blood wins here — no grudges, win or lose.',
      'Richard trains knights for the battlefield. I train them for the single, decisive moment.',
    ],
    repTitles: [
      { min: 0, title: 'Blade of the Battle Dome' },
      { min: 10, title: 'Worthy Opponent' },
      { min: 40, title: "Storm's Rival" },
      { min: 100, title: "Storm's Equal" },
    ],
    // no first-person lines survive for her in the 371-line challenge bank
    // (unlike Leo/Leonora/Richard) — only her mother's line above exists —
    // so she keeps flavor-line-only dialogue, same as John of Mayne.
    revealAfterQuest: 'squires_errand',
    // location-bound (Phase 20 4b): first-blood duels only happen in her
    // own ring at The Sister Keep
    sideQuests: [
      {
        id: 's_firstblood', kind: 'duel', target: 'any', need: 2,
        label: 'Take first blood off her twice in the ring',
        xpSkill: 'combat', xp: 110, rewardItems: { gold: 20 },
      },
      // Wave 56 (F3): her repTitles tiers were real, tracked standing with
      // nothing gating on them before this wave (confirmed live: only
      // DialoguePanel's cosmetic title display read `rep` for her). These
      // two reuse the one mechanic her content model supports (kind:'duel',
      // target:'any') at higher `need` counts and richer rewards, gated on
      // the tiers she already has — no new gate shape invented, same
      // SideQuestDef/needsRep plumbing GuildErrands-style errands already
      // use for their own rank gates. Her top tier (100, "Storm's Equal")
      // deliberately gets no third quest — an honest stopping point.
      {
        id: 's_ringveteran', kind: 'duel', target: 'any', need: 4, needsRep: 10,
        label: 'Best her four times on the bridge',
        xpSkill: 'combat', xp: 180, rewardItems: { gold: 40, iron_bar: 1 },
      },
      {
        id: 's_stormsrival', kind: 'duel', target: 'any', need: 6, needsRep: 40,
        label: "Prove you're her equal — six more duels won",
        xpSkill: 'combat', xp: 280, rewardItems: { gold: 70, iron_bar: 2 },
      },
    ],
  },
];
