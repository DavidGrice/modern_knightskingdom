// What there is to talk about with somebody: each a line of its own among the answers. One either does something there and then, or
// leads to a page of words with what one can say to that. No window is known here (Talk.tsx shows them).
import { sampleTemplateGroundY } from '@/game/ground';
import { isFree } from '@/game/garrisons';
import { hideoutPressure } from '@/game/hideouts';
import { playerState } from '@/game/playerState';
import { audio } from '@/lib/audio';
import type { MarkName } from '@/lib/marks';
import { capital, counted, inSentence, listed } from '@/lib/words';
import { canChallengeStorm, useEnemyStore } from '@/game/combat';
import { CARAVAN_MARKUP, CARAVAN_ROUTES, caravanPartnersOf, caravanRiskQuote, caravanRouteKey } from '@/game/data/caravan';
import { HOUSE_NAME } from '@/game/data/allegiance';
import { amountOf } from '@/game/data/items';
import { giverInSentence, isNpcRevealed, NPC_BY_ID, sideQuestOffers, errandById, isCarried, type NpcDef, type SideQuestDef } from '@/game/data/npcs';
import { hasMarket } from '@/game/data/markets';
import { besidesOf, PHASES, type Drawing } from '@/game/data/phases';
import { realmErrandOf, timeLeft } from '@/game/data/realmErrands';
import { SETTLEMENT_FOUNDING } from '@/game/data/settlements';
import { CEDRIC_WORLD } from '@/game/data/world';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { canGrow, hasFor, knows, nextPhase, whatItIs } from '@/game/growing';
import { settlementRaidSource } from '@/game/settlementRaid';
import { pressedFor } from '@/game/war';
import { tiltOffer } from '@/game/tilt/lists';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { givesFor } from '../quests/errandBook';
import { anErrand, type Step } from '../taskWords';
import { ask } from '../../ui/kit';

export interface Reply { words: string; mark: MarkName; act: () => void; /** it cannot be done now */ not?: boolean }
/** what is said once one has asked */
export interface Said {
  words: string;
  more?: string[];
  steps?: Step[];
  replies: Reply[];
}
export interface Topic {
  id: string;
  words: string;
  mark: MarkName;
  /** done at once, without another page */
  act?: () => void;
  said?: Said;
  /** the caravan's desk: from where to where */
  caravan?: { from: string; to: string };
}

const game = () => useGameStore.getState();
const leave = () => game().setPanel('none');
const placeName = (world: string) => inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? world);
const goodsSteps = (cost: Partial<Record<ItemId, number>>, { inventory }: Pick<GameState, 'inventory'>): Step[] => (
  Object.entries(cost).map(([id, need]) => ({ id, words: amountOf(id as ItemId, need), have: inventory[id as ItemId] ?? 0, need }))
);

// ---- errands ----------------------------------------------------------------

/** what is asked, what it brings, and where it goes */
const aboutErrand = (def: SideQuestDef, st: GameState): string[] => [
  `You get ${givesFor(def, false, st)} for it.`,
  ...(def.allegiance ? [`It brings you ${Math.abs(def.allegiance)} nearer to ${def.allegiance > 0 ? 'King Leo' : 'Cedric the Bull'}.`] : []),
  ...(timeLeft(def, st.dayCount) ? [timeLeft(def, st.dayCount)!] : []),
  ...(def.kind === 'deliver' ? [`It is to be carried to ${placeName(def.deliverTo ?? '')}.`] : []),
];

/** The errands of somebody: the one in hand, if it is theirs or is to be brought to where they are (`world`), or those they have to give. */
export function errandTopics(giver: string, st: GameState, world?: string): Topic[] {
  const { sideQuest } = st, def = sideQuest && errandById(sideQuest.npcId, sideQuest.questId);
  if (sideQuest) {
    const brought = !!def && isCarried(def) && !!world && def.deliverTo === world;
    if (!def || (sideQuest.npcId !== giver && !brought)) return [];
    const ready = sideQuest.have >= def.need && (!isCarried(def) || brought);
    const handIn: Reply = { words: 'Hand it in.', mark: 'check', act: () => game().turnInSideQuest() };
    return [{
      id: 'yours', mark: ready ? 'check' : 'scroll', words: `${ready ? 'It is done' : 'My errand'}: ${def.label}`,
      said: {
        words: def.says ?? def.label, steps: anErrand({ errand: def, giver: sideQuest.npcId, have: sideQuest.have }).steps, more: aboutErrand(def, st),
        replies: [...(ready ? [handIn] : []), { words: 'I give it up.', mark: 'close', act: () => void giveUp(def) }],
      },
    }];
  }
  return offersOf(giver, st).map((offer) => ({
    id: offer.id, mark: 'scroll' as const, words: `An errand: ${offer.label}`,
    said: { words: offer.says ?? offer.label, more: [...(offer.says ? [`${offer.label}.`] : []), ...aboutErrand(offer, st)], replies: [{ words: 'I will do it.', mark: 'check' as const, act: () => game().acceptSideQuest(giver, offer.id) }] },
  }));
}

/** (none from one of the court whom one meets at a challenge ground before they come to court: they are gone again afterwards, and
 *  could not take it back) */
const offersOf = (giver: string, st: GameState): SideQuestDef[] => {
  const ofTheRealm = realmErrandOf(giver, giver === 'cedric' ? CEDRIC_WORLD : NPC_BY_ID[giver]?.world, st, st.dayCount);
  return [...(ofTheRealm ? [ofTheRealm] : []), ...theirOwn(giver, st)];
};
const theirOwn = (giver: string, st: GameState) => (
  !NPC_BY_ID[giver] || isNpcRevealed(NPC_BY_ID[giver], st.completedQuests) ? sideQuestOffers(giver, st.completedSideQuests, st.completedQuests, st.allegiance, st.alliance, st.reputation[giver] ?? 0) : []
);

async function giveUp({ label }: SideQuestDef) {
  if (await ask({ title: 'Give it up?', words: `"${label}" is forgotten then, and how far you have got with it.`, yes: 'Give it up', no: 'Keep it', danger: true })) game().abandonSideQuest();
}

/** why there is no errand to be had here, for whoever would have one to give */
export function busyWith(giver: string, st: GameState, world?: string): string | null {
  const { sideQuest } = st;
  if (!sideQuest || errandTopics(giver, st, world).length || !offersOf(giver, st).length) return null;
  return `You have an errand for ${giverInSentence(sideQuest.npcId)} in hand. Finish that one first, and there is another to be had here.`;
}

// ---- the court --------------------------------------------------------------

function duelWithStorm({ x, z }: NpcDef) {
  if (useEnemyStore.getState().enemies.some(({ kind }) => kind === 'storm')) return leave();
  if (!canChallengeStorm()) return game().notify('Princess Storm has to catch her breath. Ask again in a moment.');
  useEnemyStore.getState().spawn('storm', x, z, false);
  audio.playVoice('greeting_storm', 0.8);
  game().notify('Princess Storm draws her sword: "First blood wins. Ready?"', true, 'swords');
  leave();
}

const swearToLeo = ({ betrayedLeo, betrayedCedric }: GameState): Topic => ({
  id: 'oath', mark: 'crown', words: 'I want to be your sworn knight.',
  // (Cedric takes nobody back either)
  said: betrayedLeo ? { words: 'You broke your oath to me once. I will not hear another.', replies: [] } : {
    words: `Swear to serve me, and you ride under the lion. Cedric and his men will be your enemies for good.${betrayedCedric ? '' : ' Or wait. He has an offer of his own for knights who have sworn to nobody.'}`,
    replies: [{ words: 'I swear it.', mark: 'crown', act: () => game().pledgeAlliance('leo') }],
  },
});

/** Alric and Beda live here already: they come for a few goods, and need no bed. */
const WELCOMES: Readonly<Record<string, { cost: Partial<Record<ItemId, number>>; words: string }>> = {
  farmer_alric: { cost: { wood: 6 }, words: 'Bring me 6 wood, and I will help you with your harvest. I have worked fields for longer than you have been alive.' },
  miller_beda: { cost: { stone: 6 }, words: 'Bring me 6 stone, and I will break rock for your homestead, as I always have.' },
};
function welcome(id: string, name: string, st: GameState): Topic[] {
  const it = WELCOMES[id];
  if (!it || st.villagers.some((v) => v.id === id)) return [];
  const come: Reply = { words: 'Come and live with us.', mark: 'keep', not: !st.canAfford(it.cost), act: () => { game().recruitVillageFolk(id as 'farmer_alric' | 'miller_beda'); leave(); } };
  return [{ id: 'welcome', mark: 'people', words: `${name}, will you live at my homestead?`, said: { words: it.words, steps: goodsSteps(it.cost, st), replies: [come] } }];
}

/** where one finds out how such a thing is built */
const DRAWN: Readonly<Record<Drawing, string>> = { fort: "The First Builders' riddles solved, which tell how a wall stands for good", harbor: "A trade with the captain in the Lantern Harbor, who knows how a quay is built", castle: "Cedric's castle taken, for there one sees how such a thing is built" };
/** How the settlement can grow: what the next phase brings, and what it takes. */
function growth(world: string, st: GameState): Topic[] {
  const s = st.settlements[world], next = nextPhase(world, s);
  if (s.growing) return [{ id: 'grow', mark: 'hammer', words: 'How is the building going?', said: { words: `We have marked out all of it. By tomorrow this is ${PHASES[s.growing.to].name}. If you have your hammer with you, it goes faster.`, replies: [] } }];
  if (!next) return [];
  const { needs: { folk, goods, building, drawing }, name, brings } = next.phase, has = hasFor(world, st), besides = besidesOf(world, next.tier);
  const steps: Step[] = [
    { id: 'folk', words: `${counted(folk, 'person', 'people')} here, with the guards`, have: has.folk, need: folk },
    ...(building ? [{ id: 'building', words: `Level ${building} in building`, have: has.building, need: building }] : []),
    ...(drawing ? [{ id: 'drawing', words: DRAWN[drawing], have: knows(drawing, st) ? 1 : 0, need: 1 }] : []),
    ...goodsSteps(goods, st),
  ];
  const build: Reply = { words: 'Take it, and build.', mark: 'hammer', not: !canGrow(world, st), act: () => { game().growSettlement(world); leave(); } };
  return [{ id: 'grow', mark: 'hammer', words: 'How can this place grow?', said: { words: `This is ${whatItIs(world, s)}. It could be ${name}, with ${brings}${besides ? `; and here with ${besides} too` : ''}. Here is what it takes.`, steps, replies: [build] } }];
}

/** The place that one can found, or has founded, where they live: its deed, its gold and its caravans. */
function settlement(world: string, st: GameState): Topic[] {
  const { cost, residents, requiredQuestId } = SETTLEMENT_FOUNDING[world], who = listed(residents.map(({ name }) => name));
  if (st.settlements[world]) {
    if (!isFree(st.settlements[world])) return [{ id: 'yield', mark: 'warn', words: 'What has happened here?', said: { words: st.settlements[world].lost ? 'They have taken the settlement. Beat them, and it is yours again.' : 'Raiders are all around us. Drive them off, or they take the settlement.', replies: [] } }];
    return [{ id: 'yield', mark: 'coin', words: 'What has the settlement earned?', act: () => game().collectSettlementYield(world) }, ...growth(world, st), ...caravans(world, st)];
  }
  if (!st.completedSideQuests.includes(requiredQuestId)) return [{ id: 'deed', mark: 'flag', words: 'May I start a settlement here?', said: { words: 'There is more to be done before I can see about that. Ask me for errands first.', replies: [] } }];
  const found: Reply = {
    words: 'I pay for the deed.', mark: 'flag', not: !st.canAfford(cost),
    act: () => { game().foundSettlement(world, playerState.x, playerState.z, sampleTemplateGroundY(playerState.x, playerState.z)); leave(); },
  };
  return [{ id: 'deed', mark: 'flag', words: 'May I start a settlement here?', said: { words: `You have done all it takes. Pay for the deed, and ${who} will come and live here.`, steps: goodsSteps(cost, st), replies: [found] } }];
}

const minutes = (ms: number) => counted(Math.max(1, Math.round(ms / 60_000)), 'minute');
/** where a caravan can go from here: only between two settlements of one's own */
const roadsFrom = (world: string, { settlements }: GameState) => (isFree(settlements[world]) ? caravanPartnersOf(world).filter((to) => isFree(settlements[to])) : []);
const isBack = ({ etaMs, departedAt }: GameState['caravans'][string]) => Date.now() - departedAt >= etaMs;

const caravans = (world: string, st: GameState): Topic[] => roadsFrom(world, st).flatMap((to): Topic[] => {
  const run = st.caravans[caravanRouteKey(world, to)];
  if (!run) return [{ id: `caravan ${to}`, mark: 'cart', words: `Send a caravan to ${placeName(to)}.`, caravan: { from: world, to } }];
  return isBack(run) ? [{ id: `caravan ${to}`, mark: 'cart', words: `The caravan ${run.from === world ? `to ${placeName(to)} is there` : `from ${placeName(to)} is here`}. Collect its gold.`, act: () => game().collectCaravan(run.from, run.to) }] : [];
});

/** What the caravan's desk says before one has chosen anything, and what it says of the risk. */
export function caravanWords(from: string, to: string, st: GameState) {
  const { etaMs, riskPct } = CARAVAN_ROUTES[caravanRouteKey(from, to)];
  return {
    offer: `Choose what to send to ${placeName(to)}. It is sold there for ${Math.round(CARAVAN_MARKUP * 100 - 100)}% more than the merchant pays, and you can collect the gold in about ${minutes(etaMs * st.gifts.caravanTimes)}.`,
    risk: `${caravanRiskQuote(riskPct, st.allegiance, hideoutPressure(st.hideouts))}.`,
  };
}

/** Where they live, if one is there now: a challenge can have them stand elsewhere (game/campaign.ts), and then there is neither a
 *  settlement nor a road from it to speak of. */
const atHome = ({ world }: NpcDef, { destination }: GameState) => (world && world === destination ? world : undefined);

/** all there is to talk about with somebody of the court */
export function courtTopics(npc: NpcDef, st: GameState): Topic[] {
  const { id, name } = npc, world = atHome(npc, st), joust = tiltOffer(st, id);
  return [
    ...errandTopics(id, st, world),
    ...(id === 'king' && st.completedQuests.includes('knights_arms') && !st.alliance && !st.war.ending ? [swearToLeo(st)] : []),
    ...(id === 'storm' ? [{
      id: 'duel', mark: 'swords' as const, words: 'I challenge you to a duel.',
      said: { words: 'First blood wins. Land a blow before I do, or try again another time.', replies: [{ words: 'Draw your sword.', mark: 'swords' as const, act: () => duelWithStorm(npc) }] },
    }] : []),
    ...(joust ? [{
      id: 'joust', mark: 'horse' as const, words: `${joust.title}.`,
      said: { words: joust.words, replies: joust.accept ? [{ words: `${joust.button}.`, mark: 'horse' as const, act: joust.accept }] : [] },
    }] : []),
    ...welcome(id, name, st),
    ...(world && SETTLEMENT_FOUNDING[world] ? settlement(world, st) : []),
    // (nobody trades with raiders all around, and a king leaves it to his men)
    ...(hasMarket(world) && id !== 'king' && (!st.settlements[world] || isFree(st.settlements[world])) ? [{ id: 'market', mark: 'coin' as const, words: 'What do you buy and sell here?', act: () => game().setPanel('shop') }] : []),
  ];
}

/** how the King takes it, once the war is over */
const AFTER_THE_WAR = {
  crown: 'The King gets up when you come in. He does that for nobody else.',
  bull: 'The King has lost his crown to the Bull. He looks rested.',
  own: 'The King greets you as he would greet a neighbor: warmly, and from a little further away.',
} as const;

/** What is to be known at once, before one asks: how one stands with the King, who watches the road, and what is under way. */
export function courtNews(npc: NpcDef, st: GameState): string[] {
  const { id } = npc, world = atHome(npc, st);
  const rival = world && st.settlements[world] ? settlementRaidSource(pressedFor(st), st.hideouts, 0) : null;
  const busy = busyWith(id, st, world);
  return [
    ...(id === 'king' && st.war.ending ? [AFTER_THE_WAR[st.war.ending.as]]
      : id === 'king' && st.alliance === 'leo' ? ['You have sworn to serve King Leo.']
        : id === 'king' && st.alliance === 'cedric' ? ['The King looks at you coldly. He has heard that you have sworn to Cedric.'] : []),
    ...(rival ? [`${capital(rival.house ? `riders who are loyal to ${HOUSE_NAME[rival.house]}` : 'outlaws')} have been seen on the road to this settlement.`] : []),
    ...(world ? roadsFrom(world, st) : []).flatMap((to) => {
      const run = st.caravans[caravanRouteKey(world!, to)];
      return run && !isBack(run) ? [`A caravan is on the road between here and ${placeName(to)}. You can collect its gold in about ${minutes(run.etaMs - (Date.now() - run.departedAt))}.`] : [];
    }),
    ...(busy ? [busy] : []),
  ];
}
