// Who and what is marked on the map of the place the player is at, over its land (atlas.ts): the places one knows, what can be
// gathered, people, foes, and where to go now. A style draws them, each told from the others by its shape (skins/skin.ts, `MapStyle`).
import { ON_THE_MAP, type MapMark, type MapName } from '@/lib/mapMarks';
import type { MarkName } from '@/lib/marks';
import { memoLast } from '@/lib/memo';
import { inSentence } from '@/lib/words';
import { captainsKnownIn } from '../captains';
import { buildingsIn, byWorld } from '../byWorld';
import { atTheirCamp, foesIn } from '../combat';
import { GROUND_BY_ID, groundOpen } from '../data/grounds';
import { GUILD_BY_WORLD } from '../data/guilds';
import { KEEP_SIZE } from '../data/keep';
import { courtHere, isNpcPresent } from '../data/npcs';
import { MERCHANT_SPOT, merchantPresent } from '../data/trade';
import { livesIn } from '../data/villagers';
import { BATTLE_DOME, CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, SIGNPOST, SPAWN, STORM_WORLD } from '../data/world';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { raidPlan } from '../directors/state';
import { dungeonState } from '../dungeon';
import { useRoad } from '../encounters/onTheRoad';
import { worldEnv } from '../env';
import { goalOf } from '../goal';
import { isBeneath, isCovered } from '../ground';
import { isHidden } from '../hideouts';
import { markOf } from '../markedFoes';
import { npcMobs } from '../npcMobs';
import { HOME_REACH } from '../realm/plan';
import { CHALLENGE_GATES } from '../realm/challengeGates';
import { SIGNPOSTS } from '../realm/signposts';
import { horses } from '../riding';
import type { GameState } from '../store/gameStore';
import { isBuilt, type ResourceNodeState } from '../types';
import { villagerAt } from '../villagerMobs';

interface Spot { readonly x: number; readonly z: number }
/** the middle of the map, which is where the player is but in a place that is shown whole, and how far it shows from there (metres) */
export interface MapEye extends Spot { readonly reach: number }

/** (a pin without a name stands where something is that has one: names.ts) */
const pin = ({ x, z }: Spot, mark: MarkName, name?: string, of: MapName['of'] = 'place', hostile = false): MapMark => (
  { x, z, as: { pin: mark, hostile }, ...(name && { called: { name, of } }) }
);
/** the player's keep, whose name stands beside all of its foundation */
const keep = (at: Spot): MapMark => ({ ...pin(at, 'keep'), called: { name: 'Your keep', of: 'castle', half: [KEEP_SIZE / 2, KEEP_SIZE / 2] } });
const sign = ({ x, z }: Spot, as: 'folk' | 'ally'): MapMark => ({ x, z, as });

// ---- places ----

/** whoever is out in the open country has the other signposts on it that are nearer than so many times what it shows */
const POSTS = 4;
/** at home the way out into the realm, the merchant while they are there, and the player's keep; in another world the hall of its
 *  guild, what it is known for, and the land the player has claimed (and Cedric's camp once the player knows of it, whom he is no
 *  foe any more once he is beaten, or theirs) */
function places(st: GameState, { x: eyeX, z: eyeZ, reach }: MapEye): MapMark[] {
  const world = st.destination;
  if (world === null) {
    const isAtHome = Math.max(Math.abs(eyeX), Math.abs(eyeZ)) < HOME_REACH;
    return [
      pin(SIGNPOST, 'pin', 'The signpost'), ...(isAtHome ? [] : SIGNPOSTS.filter(({ x, z }) => Math.hypot(x - eyeX, z - eyeZ) < POSTS * reach)).map((at) => pin(at, 'pin', `To ${inSentence(WORLD_DESTINATION_BY_ID[at.place].name)}`)), ...CHALLENGE_GATES.filter(({ x, z }) => Math.hypot(x - eyeX, z - eyeZ) < POSTS * reach && !isAtHome).map((at) => pin(at, 'flag', WORLD_DESTINATION_BY_ID[at.ground].name)),
      ...(merchantPresent(worldEnv.time) ? [pin(MERCHANT_SPOT, 'coin')] : []),
      ...buildingsIn(st.buildings, null).filter((b) => b.type === 'keep' && isBuilt(b)).map(keep),
    ];
  }
  const guild = GUILD_BY_WORLD[world], claim = st.claimedWorlds[world], entrance = world === 'dungeon' && dungeonState.layout?.entryPos;
  return [
    ...(claim ? [pin(claim, 'flag', world in st.settlements ? 'Your settlement' : 'Your land')] : []), ...(guild ? [pin(guild.hall, guild.mark, guild.name)] : []),
    ...(entrance ? [pin(entrance, 'gate', 'The way out')] : []), ...(world === STORM_WORLD ? [pin(BATTLE_DOME, 'swords', 'The Battle Dome')] : []),
    ...(world === CEDRIC_WORLD && st.completedQuests.includes(CEDRIC_REVEAL_QUEST) ? [pin(CEDRIC_CAMP, 'bull', "Cedric's camp", 'place', !st.defeatedCedric && st.alliance !== 'cedric')] : []),
  ];
}

const FOUND = { rock: 'stone', herb: 'herb', fishing: 'fish' } as const satisfies Partial<Record<ResourceNodeState['kind'], MarkName>>;
/** Nothing to gather is marked that lies nearer than this to another (metres): on a map a quarry is one place. */
const APART = 8;
/** how plain that is which the player has no deed for */
const NOT_YET = 0.5;
const nodesIn = byWorld<ResourceNodeState>();
/** What can be gathered, which is at home and nowhere else, but for the trees, which are drawn with the land. Iron goes before the
 *  stones that it lies among. */
const finds = memoLast((nodes: readonly ResourceNodeState[], landTier: number): MapMark[] => {
  const marks: MapMark[] = [], isIron = ({ variant }: ResourceNodeState) => variant === 'iron';
  for (const node of [...nodes.filter(isIron), ...nodes.filter((one) => !isIron(one))]) {
    const { kind, x, z, respawnAt } = node, ground = GROUND_BY_ID[node.ground ?? ''];
    if (kind === 'tree' || respawnAt !== null || marks.some((other) => Math.hypot(other.x - x, other.z - z) < APART)) continue;
    marks.push({ x, z, as: { find: isIron(node) ? 'iron' : FOUND[kind] }, plain: !ground || groundOpen(ground, landTier) ? 1 : NOT_YET });
  }
  return marks;
});

// ---- people ----

/** by what one knows them of the court who are no plain people */
const KNOWN_BY: Readonly<Record<string, MarkName>> = { king: 'crown', queen: 'crown', richard: 'helm', storm: 'helm' };

function people(st: GameState): MapMark[] {
  const world = st.destination, beneath = isBeneath();
  return [
    // (from down in a mine one does not see who is out in the open)
    ...useRoad.getState().folk.filter(({ region, x, z }) => region === world && (!beneath || isCovered(x, z))).map((one) => sign(one, 'folk')),
    ...st.villagers.flatMap((v) => {
      const at = livesIn(v) === world ? villagerAt(v) : null;
      return at ? [sign(at, v.job === 'defender' ? 'ally' : 'folk')] : [];
    }),
    ...courtHere(st).filter((n) => isNpcPresent(n, st.completedQuests, worldEnv.time)).map((n) => pin(npcMobs[n.id] ?? n, KNOWN_BY[n.id] ?? 'people', n.name, 'person')),
    // (the player's horse where they have left it)
    ...Object.values(horses).filter((h) => h.out && !h.mounted && h.world === world).map((h) => pin(h, 'horse', 'Your horse', 'person')),
  ];
}

/** how plain a captain is of whom the player has only heard */
const RUMORED = 0.55;
/** Past the map's edge a foe is told on the ring if they are nearer than so many times its reach: the nearest few of them, and
 *  whoever has been marked. */
const HEARD = 1.5, MOST = 3;

function foes(st: GameState, { x, z, reach }: MapEye): MapMark[] {
  const hidden = isHidden(st.hideouts, st.destination);
  const all = foesIn(st.destination).filter(({ mob }) => mob.state !== 'dying')
    // (nobody at a camp that lies hidden, but for whoever has seen the player and comes for them, or has been marked by them)
    .filter((e) => !hidden || !atTheirCamp(e) || e.mob.state !== 'wander' || markOf(e.id))
    .map(({ id, mob }) => ({ x: mob.x, z: mob.z, far: Math.hypot(mob.x - x, mob.z - z), marked: markOf(id)?.strength ?? 0 }));
  const heard = all.filter(({ far }) => far > ON_THE_MAP * reach && far < HEARD * reach).sort((a, b) => a.far - b.far).slice(0, MOST);
  return [
    ...(st.destination === null ? [] : captainsKnownIn(st.destination, st.hideouts).map(({ name, at, seen }) => ({ ...pin(at, 'skull', name, 'person', true), plain: seen ? 1 : RUMORED }))),
    ...all.map((foe): MapMark => ({ x: foe.x, z: foe.z, as: 'foe', marked: foe.marked, bead: foe.marked || heard.includes(foe) ? 'foe' : undefined })),
  ];
}

/** The sides a raid comes from, as its warning names them: by the compass, and so on the ring wherever the player goes to meet it. */
const raid = ({ x, z, reach }: MapEye): MapMark[] => raidPlan.sides.map((side) => ({ x: x + 2 * reach * Math.cos(side), z: z + 2 * reach * Math.sin(side), bead: 'raid' }));

/** All that is marked on the map just now, the later over the earlier. In a room there is nothing: one sees all of it. */
export function marksHere(st: GameState, eye: MapEye): MapMark[] {
  if (st.interior !== null) return [];
  const isHome = st.destination === null, goal = goalOf(st, eye);
  return [
    ...(isHome ? [{ x: SPAWN[0], z: SPAWN[2], bead: 'home' } as const] : []),
    ...places(st, eye), ...(isHome ? finds(nodesIn(st.nodes, null), st.landTier) : []), ...people(st), ...(isHome ? raid(eye) : []), ...foes(st, eye),
    ...(goal ? [{ x: goal.x, z: goal.z, as: 'goal', bead: 'goal' } as const] : []),
  ];
}
