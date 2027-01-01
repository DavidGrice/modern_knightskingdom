// The settlements while the player is elsewhere, and the guards whom they have sent there.
//
// Once a day somebody may attack a settlement that the player is not in: whoever would attack it if they were there
// (settlementRaid.ts), and the more likely the harder they press. The guards who keep watch there fight them by the same reckoning
// as a raid at home that is settled without the player (garrisonBalance.ts). If they hold it, it was only a bad night. If they do
// not, or there are none, the raiders lie around it: it pays nothing, no caravan gets through, and after two days, or
// more in a larger place (data/phases.ts), it is theirs. A raven brings word of each step (data/ravens.ts). The player lifts the siege, or takes the settlement back, by going there
// (settlementRaid.ts). Nobody who lives there is ever hurt, and nothing that stands there is lost.
//
// What a day brings is told by the day alone, so it is the same however often a save of the day before is loaded.
import { exposeDebug } from '@/lib/debugHooks';
import { hashId, mulberry32 } from '@/lib/rng';
import { leaderOf } from './captains';
import { courageOf } from './contentment';
import { comesThrough, guardWields } from './crafting/allies';
import { contestedPressure } from './data/allegiance';
import { PHASES, phaseOf } from './data/phases';
import { SETTLEMENT_FOUNDING } from './data/settlements';
import { placesIn } from './data/worlds';
import { onDayRollover, rollDay } from './dayRollover';
import { pressedFor } from './war';
import { defenderMaxHp, defenderStrike } from './defenders';
import { difficultyState } from './difficulty';
import { defenderFighter, garrisonFight, raidFighters, type Fighter } from './garrisonBalance';
import { worldEnv } from './env';
import { sampleTemplateGroundY } from './ground';
import { freed, garrisonOf, holdsFor, isFree, isWounded } from './garrisons';
import { hideoutOf, hideoutPressure, pressureShare, raidersCalled, type RaidSource } from './hideouts';
import { infirmaryIn } from './infirmary';
import { settlementRaidSource } from './settlementRaid';
import { hasRavenTower, helpComes } from './ravenTower';
import { useGameStore, type GameState } from './store/gameStore';
import type { Raven, Villager } from './types';

/** nobody attacks it again for so many days after an attack, or after it was founded */
export const CALM = 3;
/** how likely an attack is on a day after that: with hardly anybody against the player, and with somebody at their strongest */
const LEAST = 0.1, MOST = 0.35;
/** so many come, with their leader: the fewest, and at the strongest */
const FEWEST = 1, STRONGEST = 4;
/** the wounded are fit again after so many days, and one sooner where there is an infirmary */
const HEALS_IN = 2;

type Realm = Pick<GameState, 'settlements' | 'villagers' | 'buildings' | 'chronicle' | 'pieces' | 'gifts' | 'hideouts' | 'allegiance' | 'war' | 'destination' | 'landmarks'>;
type Threat = Parameters<typeof raidFighters>[1];

/** A guard as a fight without the player reckons him: with all that the great hall, his weapon and what he wears do. A wounded one
 *  has half his health. */
export function guardFighter(v: Villager, st: Pick<GameState, 'gifts' | 'pieces' | 'villagers' | 'buildings' | 'chronicle'>, day: number): Fighter {
  // (a fire that his weapon lights burns down to its end)
  const { guardTimes, guardMeleePlus, guardHealthPlus, guardHurtTimes } = st.gifts, arms = guardWields(st.pieces, v);
  return {
    hp: defenderMaxHp(v, guardHealthPlus) / guardHurtTimes * (isWounded(v, day) ? 0.5 : 1),
    dmg: defenderStrike(v, guardTimes * courageOf(v, st), guardMeleePlus) * (arms ? arms.times * (1 + arms.weapon.burn) : 1),
    cd: defenderFighter(v).cd * (arms?.pace ?? 1),
    hurt: comesThrough(st.pieces, v.id, { by: 'blows' }),
  };
}

const rollOf = (day: number, world: string) => mulberry32((hashId(`${world} attacked`) ^ Math.imul(day + 1, 0x9e3779b1)) >>> 0)();
/** how hard whoever would come presses, 0 to 1 */
const pressOf = (st: Pick<Realm, 'allegiance' | 'war' | 'hideouts'>) => Math.max(contestedPressure(pressedFor(st)), pressureShare(hideoutPressure(st.hideouts)));

/** Who attacks a settlement on `day`, if somebody does. */
export function attackerOn(st: Pick<Realm, 'settlements' | 'allegiance' | 'war' | 'hideouts'>, world: string, day: number): RaidSource | null {
  const s = st.settlements[world];
  if (!isFree(s) || day - (s.raidedOn ?? day) < CALM) return null;
  const source = settlementRaidSource(pressedFor(st), st.hideouts, day);
  return source && rollOf(day, world) < LEAST + (MOST - LEAST) * pressOf(st) ? source : null;
}

/** How it goes without the player: beaten back with nobody down, beaten back, or not. */
export function fightAway(st: Realm, world: string, source: RaidSource, day: number, threat: Threat) {
  const band = source.band && hideoutOf(st.hideouts, source.band), rank = band ? leaderOf(band).rank : 1;
  const many = Math.round(FEWEST + (STRONGEST - FEWEST) * pressOf(st)), guards = garrisonOf(st.villagers, world);
  if (!guards.length) return 'lost' as const;
  // (what stands round the place takes its part of every blow)
  const { walls } = phaseOf(world, st.settlements[world]?.growthTier);
  return garrisonFight(guards.map((v) => guardFighter(v, st, day)).map((g) => ({ ...g, hp: g.hp * walls })), raidFighters(many, threat, source.house === 'leo' ? 'royal' : 'captain', rank)).outcome;
}

/** What a new day brings the settlements that the player is not in. */
export interface NewDay {
  settlements: Realm['settlements'];
  villagers: Villager[];
  ravens: Omit<Raven, 'day'>[];
  /** the settlements that were held, for the Chronicle and for what their guards have learned; and those that are lost */
  held: string[];
  fallen: string[];
}

/** The settlements as `day` dawns; null when there is nothing new. `now`: in epoch ms, from when one that is surrounded pays nothing. */
export function newDay(st: Realm, day: number, now: number, threat: Threat): NewDay | null {
  const settlements = { ...st.settlements }, out: NewDay = { settlements, villagers: st.villagers, ravens: [], held: [], fallen: [] };
  let isNew = false;
  const guardsOf = (world: string, change: (v: Villager) => Villager) => {
    out.villagers = out.villagers.map((v) => (v.job === 'defender' && v.garrison === world ? change(v) : v));
  };
  const wounded = (world: string | null) => day + HEALS_IN - (infirmaryIn(st.buildings, world) || infirmaryIn(st.buildings) ? 1 : 0);
  for (const [world, s] of Object.entries(st.settlements)) {
    if (s.raidedOn === undefined) { settlements[world] = { ...s, raidedOn: day }; isNew = true; continue; }
    if (s.lost || world === st.destination) continue;
    if (s.siege && helpComes(st.landmarks, world, day)) {
      settlements[world] = freed(s, day, now);
      out.ravens.push({ kind: 'relieved', world, name: raidersCalled(s.siege, st.hideouts) });
      isNew = true;
      continue;
    }
    if (s.siege) {
      const { house, band } = s.siege, name = raidersCalled({ house, band }, st.hideouts), left = holdsFor(world, s) - (day - s.siege.day);
      isNew = true;
      if (left > 0) { if (left === 1) out.ravens.push({ kind: 'lastDay', world, name }); continue; }
      const { siege, ...rest } = s;
      settlements[world] = { ...rest, lost: { ...siege, day } };
      guardsOf(world, ({ garrison: _, ...v }) => ({ ...v, hurtUntil: wounded(null) }));
      out.ravens.push({ kind: 'fallen', world, name });
      out.fallen.push(world);
      continue;
    }
    const source = attackerOn(st, world, day);
    if (!source) {
      // (with a tower for them at home the ravens know a day before)
      const next = hasRavenTower(st.buildings) && attackerOn(st, world, day + 1);
      if (next) { out.ravens.push({ kind: 'coming', world, name: raidersCalled(next, st.hideouts) }); isNew = true; }
      continue;
    }
    isNew = true;
    const name = raidersCalled(source, st.hideouts), how = fightAway(st, world, source, day, threat);
    settlements[world] = { ...s, raidedOn: day, ...(how === 'lost' && { siege: { day, at: now, house: source.house, band: source.band } }) };
    if (how !== 'held') guardsOf(world, (v) => ({ ...v, hurtUntil: wounded(world) }));
    if (how !== 'lost') out.held.push(world);
    out.ravens.push({ kind: how === 'lost' ? 'besieged' : how, world, name, ...(how === 'lost' && { days: holdsFor(world, s) }) });
  }
  return isNew ? out : null;
}

// (the store cannot reach what a fight is reckoned with, which reads the store itself: so the day is told here, and applied there)
onDayRollover((day) => {
  const st = useGameStore.getState(), it = st.character && newDay(st, day, Date.now(), difficultyState);
  if (it) st.settlementsTurn(it);
});

// (for whoever tests it: raiders around a settlement at once, and a day over at once)
exposeDebug('__kksettlements', {
  besiege: (world: string) => useGameStore.setState(({ settlements }) => (settlements[world] ? { settlements: { ...settlements, [world]: { ...settlements[world], siege: { day: worldEnv.dayCount, at: Date.now(), house: null, band: null } } } } : {})),
  nextDay: rollDay,
  // founds one for nothing where it belongs (whoever does it has to be there, for the ground)
  found: (world: string) => {
    const st = useGameStore.getState(), { plot } = placesIn(world), { cost, requiredQuestId } = SETTLEMENT_FOUNDING[world];
    st.addItems(cost, 'grant');
    useGameStore.setState({ completedSideQuests: [...new Set([...st.completedSideQuests, requiredQuestId])] });
    st.foundSettlement(world, plot.x, plot.z, sampleTemplateGroundY(plot.x, plot.z));
  },
  // one phase further, for nothing: whoever is there sees its sites, and the next day it all stands (growing.ts)
  grow: (world: string) => useGameStore.setState(({ settlements }) => {
    const s = settlements[world], to = (s?.growthTier ?? 0) + 1;
    return s && !s.growing && to < PHASES.length ? { settlements: { ...settlements, [world]: { ...s, growing: { to, day: worldEnv.dayCount } } } } : {};
  }),
});
