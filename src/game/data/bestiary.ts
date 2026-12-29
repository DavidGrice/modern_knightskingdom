// Requested 2026-07-30: "journal entries about strengths, weaknesses, etc."
// for the Collection Book — real notes about how a fight actually goes, not
// just a Vigour number. Every line below describes a REAL mechanical hook
// already coded (`game/enemyAi/`'s own AI branches, `combat.ts`'s attack
// tables), not invented flavor — see each entry's own comment for where the
// mechanic it describes actually lives.
import type { EnemyKind } from '../combat';

interface BestiaryLore {
  /** who, or what, they are */
  about: string;
  /** what actually happens if this fight goes badly for THEM */
  strength: string;
  /** what actually happens if this fight goes badly for YOU */
  weakness: string;
}

export const BESTIARY_LORE: Record<EnemyKind, BestiaryLore> = {
  // lowest Vigour in the book (KIND_HP.skeleton = 5); never spawns solo —
  // the night timer and the dusk-raid roll both seed several at once
  skeleton: {
    about: 'Rises after dark and goes back to the earth at dawn. It breaks easily, but it never comes alone.',
    strength: 'It is seldom alone for long. At night up to three rise near you, one after another.',
    weakness: 'No foe has less Vigour. One or two good hits are often enough, and it cannot outrun you.',
  },
  // ~40% roll ranged at spawn (combat.ts's spawn()); the rest carry the
  // halberd. Both variants break and flee once battered to 2 HP or less
  // (game/enemyAi/movement.ts's own morale check)
  bandit: {
    about: 'A robber of the roads, who carries whatever the last traveler had.',
    strength: 'About two in five carry a crossbow. They keep their distance and shoot.',
    weakness: 'It runs away when it has 2 Vigour or less.',
  },
  // KIND_HP.gilbert = 14, ATTACK_DMG.gilbert = 2 — both meaningfully above a
  // plain bandit's 8/1.5, and he is absent from the morale-break condition
  // entirely (only 'bandit' and 'cedric' ever flee), so he fights to the end
  gilbert: {
    about: "Cedric's right hand, who leads the bandits when nobody better does. He has a better axe than his men, and he knows it.",
    strength: 'He is tougher than his men and hits harder. He never runs away.',
    weakness: 'He has no crossbow, so he has to come close to you.',
  },
  // KIND_HP.cedric = 45 (tier-scaled past his own unlock tier, see
  // bossEncounter.ts's bossTierScale), by far the highest base in the
  // roster. Flees below CEDRIC_FLEE_HP everywhere except his own sanctioned
  // final stand (`finalStand`, see Cedric's Siege) — the one fight he does
  // not walk away from. Wave 38 (A1): winning it jails rather than
  // permanently ends him — a jailbreak can put him right back in this fight
  // for a scaling rematch (gameStore.ts's freeCedric).
  cedric: {
    about: 'Cedric the Bull himself, who wants the crown, and the kingdom with it.',
    strength: 'He is the toughest foe in the realm. He has 45 Vigour or more, and he hits very hard.',
    weakness: 'He runs away when he is badly hurt. He fights to the end only in his own camp, and only after his war party has attacked your homestead.',
  },
  // KIND_HP.royal = 12, always sword and shield, never rolls
  // ranged and is absent from the flee condition — stands its ground
  royal: {
    about: "One of the crown's knights. They ride against you only if you swore to Cedric.",
    strength: 'It fights with a sword and a shield, as you do, and never runs away.',
    weakness: 'It has no crossbow, so it has to come close to you.',
  },
  // Wave 36 (A3) · KIND_HP.mountedRaider = 16, ATTACK_DMG = 2.2 — tougher and
  // harder-hitting than a plain bandit, and (like gilbert/royal) absent from
  // the morale-break condition, so it never breaks and runs. Rides at a real
  // horse's pace, well above every on-foot kind in the roster.
  mountedRaider: {
    about: "One of Cedric's own war party, on one of his own chargers.",
    strength: 'It rides a warhorse and is faster than any other foe. On foot you have to sprint to get away from it.',
    weakness: 'It fights with a spear, so it has to come close to you.',
  },
  // excluded from the Collection Book (KINDS in BestiaryPanel.tsx) — a duel,
  // not a scannable foe. Kept here only so the Record stays total.
  storm: { about: '', strength: '', weakness: '' },
  // Wave 37 (A3 remainder) · KIND_HP.caster = 6, the lowest Vigour in the
  // book after storm's own 1-hit duel — but CASTER_RANGE = 16 (game/enemyAi/engage.ts)
  // is the longest reach any raider has, and fireSpellBolt is a real,
  // visible travelling projectile rather than a silent hit-scan
  caster: {
    about: 'A witch who rides with the raiders. She needs no blade.',
    strength: 'It throws violet fire from up to 16 meters away. You can see the fire coming. Get close fast, before it throws again.',
    weakness: 'It has little Vigour, so two or three good hits are often enough. Step aside, and its fire misses you.',
  },
  // KIND_HP.shieldedElite = 18, and isFrontalHit (combat.ts) blocks 70% of
  // whatever lands on its front — melee AND ranged alike
  shieldedElite: {
    about: 'An old hand who plants a shield in your way and stays behind it.',
    strength: 'Its shield stops most of what hits it from the front, by sword or by bolt.',
    weakness: 'The shield covers only the front. Hit it from the side or from behind.',
  },
  // rides in with Cedric's War Party and mans a real oc6098b1 catapult
  // (game/enemyAi/) — never chases, but the d<1.8 melee branch still fires
  // first if you walk right up, so it is a real, killable fight
  siegeCrew: {
    about: "One of Cedric's own men, who came to throw stones at your homestead until somebody stops him.",
    strength: 'It works a stone thrower that fires at your homestead from far away.',
    weakness: 'It never leaves its stone thrower to chase you. Defeat it, and the stone thrower stops for good.',
  },
  // KIND_HP.captain = 14 and ATTACK_DMG = 2, as Gilbert's, a fifth and 8 in a hundred more with every rank
  // (game/captains.ts); runs at a quarter of its health (breakPoint), by the road and off the map (enemyAi/step.ts)
  captain: {
    about: 'Every band of outlaws has a captain with a name, and each fights in a way of their own. When one falls, the next takes over.',
    strength: 'A captain who gets away comes back a rank higher: tougher, harder to beat, and in time with more men.',
    weakness: 'Badly hurt, a captain runs for the road. That is the moment to be faster, because a captain who falls does not come back. In their own camp they do not run at all.',
  },
};
