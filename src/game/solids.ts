// Everything solid there is in a world, for whoever walks, climbs or shoots there (solidGeometry.ts has the questions they
// ask, data/shapes.ts what is solid of a thing).
//
// There is one list to a world, and everybody goes by it: the player (playerPhysics/), the walkers' grid (nav/grid.ts),
// shots and looks (nav/lineOfSight.ts), the raiders before a wall (enemyAi/movement.ts). It holds what is drawn there, each
// thing where and how it is drawn: the pieces that are placed, those a castle has on its sockets, what stands about, the
// engines that foes have set up and the tower they roll up, and what a world has of its own. So an arch is an arch to all of them, and a breach is a way in.
//
// Let through by all of them is a piece that is still being built, the plate a keep is founded on, and the cart the player
// has along with them. The trees and the rocks have a list of their own: the player is stopped by them as by everything
// else, but the grid has none of them, for a woodcutter must come up to a tree, and the walkers steer round them
// (nav/steering.ts). So it is with what a traveler sets down beside the road for a while: a tent, a crate (encounters/).
//
// These are asked for many times in a frame. So a list is made again only when something it is made of has been changed,
// and it is the very same one as long as nothing solid is any different, so that whoever makes something of it (the grid)
// does so again only then: not at every blow of a hammer or a ram.
import { shallow } from 'zustand/shallow';
import { exposeDebug } from '@/lib/debugHooks';
import { ownToWorld } from '@/lib/math';
import { memoEach, memoLast } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import { buildingsIn } from './byWorld';
import { towerState } from './campaignSiege';
import { cartState } from './carts';
import { BUILDABLE_BY_ID, standsAt } from './data/buildables';
import { CAMPAIGN } from './data/campaign';
import { isLaid, isMade, LAID, MADE, MODELS, type MadeName, type SetDown, type ThingName } from './data/dressing';
import { turnToLook } from './data/fronts';
import { INTERIORS, pocketFor } from './data/interiors';
import { KEEP_PART_BY_ID, type KeepState } from './data/keep';
import { fileOf } from './data/modelSizes';
import { boxShape, buildShape, modelShape, shapeOf, tentShape, type Shape } from './data/shapes';
import { MERCHANT_CAMP_WALLS } from './data/trade';
import { HUT_PIECE, VILLAGE_HUTS } from './data/world';
import { dungeonState, type DungeonLayout } from './dungeon';
import { roundsOf, useRoad } from './encounters/onTheRoad';
import { groundVersion, groundYIn } from './ground';
import { bricksSolidIn, woodsIn } from './ownPlaces';
import { sceneryIn, type Setting } from './scenery';
import { useSetUp, type SetUp } from './setUpEngines';
import { KEEP_SITE_ID, siteById, siteGate, siteSockets, siteSocketWorld, siteStands, sitesIn, type SocketSite } from './sites/sites';
import { solidAt, type Round, type Solid } from './solidGeometry';
import { useGameStore, type GameState } from './store/gameStore';
import { isBuilt, opensAs, standsOpen, type PlacedBuilding, type ResourceNodeState } from './types';

/** whether two lists hold the same, one by one */
export const areAsBefore = <T extends object>(now: readonly T[], before: readonly T[]): boolean => (
  now.length === before.length && now.every((one, i) => shallow(one, before[i]))
);
/** `make`, handing back the list it made last as long as another would hold the same */
function steady<T extends object, A extends readonly unknown[]>(make: (...of: A) => readonly T[]): (...of: A) => readonly T[] {
  let last: readonly T[] = [];
  return memoLast((...of: A) => {
    const next = make(...of);
    return areAsBefore(next, last) ? last : (last = next);
  });
}

/** the placed pieces of a world: a door or a gate that stands open is so for whoever goes through it */
const placed = (pieces: readonly PlacedBuilding[], gateOpen: GameState['gateOpen'], ...along: (string | null)[]): Solid[] => (
  pieces.flatMap((b) => {
    if (!isBuilt(b) || b.type === 'keep' || along.includes(b.id)) return [];
    const at = standsAt(b), open = standsOpen(b, gateOpen), solid = solidAt(shapeOf(b.type, open, at.scale), at, { of: b.id });
    if (open && opensAs(b.type) === 'door') return { ...solid, narrow: true as const };
    return BUILDABLE_BY_ID[b.type]?.goneRound ? { ...solid, goneRound: true as const } : solid;
  })
);

/** what stands on the sockets of a world's castles: the player's keep, an outlaws' stronghold */
const onSockets = (region: string | null) => (keep: KeepState | null, sites: SocketSite[]): Solid[] => (
  sitesIn({ keep, sites }, region).flatMap((site) => siteSockets(site).flatMap(({ id }) => {
    const part = siteStands(site, id) && KEEP_PART_BY_ID[site.parts[id]];
    if (!part) return [];
    const { x, z, yaw } = siteSocketWorld(site, id)!;
    return solidAt(shapeOf(part.piece, siteGate(site, id) === 'open'), { x, y: site.y, z, turn: yaw }, { of: site.id, socket: id });
  }))
);

/** What the game makes itself is a box of its size, and what is laid of bricks as solid as those, but for these. (The slopes of a
 *  tent are no stairs: one would walk over it.) */
const MADE_AS: Partial<Record<MadeName, () => Shape>> = { crest: () => shapeOf('banner'), tent: () => tentShape(MADE.tent) };
const madeAs = (what: MadeName): Shape => MADE_AS[what]?.() ?? (isLaid(what) ? buildShape(LAID[what]()) : boxShape(MADE[what]));
/** What is solid of something that is set down. (A thing that opens has another shape then: `kept` is by whether it is open.) */
const kept = new Map<boolean | undefined, (what: ThingName) => Shape>([undefined, true, false].map((open) => [open, memoEach((what) => (
  isMade(what) ? madeAs(what) : modelShape(fileOf(MODELS[what].model), UNIT, open)
))]));
const shapeOfThing = ({ what, open }: SetDown): Shape => kept.get(open)!(what);

/** ...and of all that is set down about a spot */
const setDown = (of: readonly SetDown[], { x, y, z, yaw: turn = 0 }: { x: number; y: number; z: number; yaw?: number }): Solid[] => (
  of.map((thing) => {
    const solid = solidAt(shapeOfThing(thing), { ...ownToWorld({ x, z, turn }, thing.x, thing.z), y: y + (thing.y ?? 0), turn: turn + (thing.yaw ?? 0) });
    // (a table with benches, like the player's own in the catalog)
    return thing.what === 'longTable' ? { ...solid, goneRound: true as const } : solid;
  })
);
/** what stands about in a world, on its ground (which `_laid` is another number for) */
const about = (region: string | null) => (scenery: readonly Setting[], _laid: number): Solid[] => (
  scenery.flatMap(({ of, y, ...at }) => setDown(of, { ...at, y: y ?? groundYIn(region, at.x, at.z) }))
);

/** at home: the village's huts, and the walls of the merchant's camp */
const HOMES = memoLast((): Solid[] => [
  ...VILLAGE_HUTS.map(({ x, z, yaw }) => solidAt(shapeOf(HUT_PIECE), { x, z, turn: yaw })),
  ...MERCHANT_CAMP_WALLS.map(({ model, x, z, yaw }) => solidAt(shapeOf(model), { x, z, turn: yaw })),
]);
/** in what steps an engine that is turned round is solid another way (radians): not a new list of solids for every frame of it */
const TURNED_BY = Math.PI / 12;
/** the engines that foes have set up in a world */
const engines = (region: string | null) => (set: readonly SetUp[]): Solid[] => set.filter(({ world }) => world === region).map(({ engine: { type, x, y, z, yaw, scale } }) => (
  solidAt(shapeOf(type, false, scale), { x, y, z, turn: turnToLook(type, Math.round(yaw / TURNED_BY) * TURNED_BY) })
));
/** in what steps Cedric's tower is solid somewhere else as it rolls (metres) */
const ROLLED_BY = 0.1;
/** ...and that tower, as long as it is not brought down (campaignSiege.ts) */
function rollingTower(region: string | null): Solid[] {
  const { active, wrecked, ground, x, y, z, heading } = towerState, type = ground && CAMPAIGN[ground]?.tower?.type;
  if (!active || wrecked || ground !== region || !type) return [];
  const by = (at: number) => Math.round(at / ROLLED_BY) * ROLLED_BY;
  return [solidAt(shapeOf(type), { x: by(x), y, z: by(z), turn: turnToLook(type, heading) })];
}
/** the walls of the Sealed Crypt, as they were laid out for this descent */
const cryptsWalls = memoLast((layout: DungeonLayout | null): Solid[] => (
  layout?.walls.map((wall) => solidAt(shapeOf(layout.wallStyle), standsAt({ ...wall, type: layout.wallStyle }))) ?? []
));
const NONE: readonly Solid[] = [];
const itsOwn = (region: string | null, { dayCount, places }: Pick<GameState, 'dayCount' | 'places'>): readonly Solid[] => (
  region === null ? HOMES() : region === 'dungeon' ? cryptsWalls(dungeonState.layout) : bricksSolidIn(region, dayCount, places)
);

/** what makes a world's list, and what makes the part of it that its castles have */
const inWorld = memoEach((region: string | null) => {
  const pieces = steady(placed), castles = steady(onSockets(region)), scenery = steady(about(region)), foes = engines(region);
  let last: readonly Solid[] = NONE;
  /** (an engine turns as it is worked, and the tower rolls, in no list of the store: so this is made anew, and most often the same) */
  const theirs = (): readonly Solid[] => {
    const next = [...foes(useSetUp.getState().engines), ...rollingTower(region)];
    return areAsBefore(next, last) ? last : (last = next);
  };
  const all = memoLast((...parts: (readonly Solid[])[]): readonly Solid[] => parts.flat());
  return {
    castles: () => {
      const { keep, sites } = useGameStore.getState();
      return castles(keep, sites);
    },
    all() {
      const st = useGameStore.getState(), { buildings, gateOpen } = st;
      return all(
        pieces(buildingsIn(buildings, region), gateOpen, cartState.pushingId, cartState.hitchedId),
        this.castles(), scenery(sceneryIn(region), groundVersion()), itsOwn(region, st), theirs(),
      );
    },
  };
});

/** everything solid in a world (null: at home) but for its trees, its rocks and its ground */
export const solidsIn = (region: string | null): readonly Solid[] => inWorld(region).all();

/** ...and as it is for the player's own people, who open a gate or a door of his that is shut, and shut it again behind them: each of
 *  these stands open to them. The very same list where none is shut. */
export const solidsToOwnPeople = memoEach((region: string | null) => {
  const opened = memoLast((solids: readonly Solid[], buildings: readonly PlacedBuilding[], gateOpen: GameState['gateOpen'], keep: KeepState | null): readonly Solid[] => {
    const placed = new Map(buildingsIn(buildings, region).map((b) => [b.id, b])), castle = region === null ? siteById({ keep, sites: [] }, KEEP_SITE_ID) : null;
    let any = false;
    const all = solids.map((solid): Solid => {
      const b = solid.socket ? undefined : placed.get(solid.of ?? ''), as = b && opensAs(b.type);
      if (b && (as === 'gate' || as === 'door') && !standsOpen(b, gateOpen)) {
        any = true;
        const at = standsAt(b), open = solidAt(shapeOf(b.type, true, at.scale), at, { of: b.id });
        return as === 'door' ? { ...open, narrow: true as const } : open;
      }
      if (!castle || solid.of !== castle.id || !solid.socket || siteGate(castle, solid.socket) !== 'shut') return solid;
      any = true;
      return { ...solid, shape: shapeOf(KEEP_PART_BY_ID[castle.parts[solid.socket]].piece, true) };
    });
    return any ? all : solids;
  });
  return () => {
    const { buildings, gateOpen, keep } = useGameStore.getState();
    return opened(solidsIn(region), buildings, gateOpen, keep);
  };
});

/** how large the squares are that a world's solids are sorted by, and how far past a square's edge what is in it counts
 *  as being by it (metres): farther than anybody reaches or goes in one step */
const SQUARE = 8, BY = 1.5;
const key = (i: number, j: number): number => i * 65536 + j;
/** the solids of a list by the squares they stand in or close to */
const bySquare = memoEach((_region: string | null) => memoLast((solids: readonly Solid[]) => {
  const squares = new Map<number, Solid[]>();
  for (const s of solids) {
    const out = s.shape.reach + BY, to = (at: number) => Math.floor(at / SQUARE);
    for (let i = to(s.x - out); i <= to(s.x + out); i++) {
      for (let j = to(s.z - out); j <= to(s.z + out); j++) {
        const at = squares.get(key(i, j));
        if (at) at.push(s);
        else squares.set(key(i, j), [s]);
      }
    }
  }
  return squares;
}));
/** What of `solidsIn(region)` is close enough to a spot to stop somebody there, or to hold them up: for whoever asks for many
 *  people in every frame, in a world with thousands of things. */
export const solidsBy = (region: string | null, x: number, z: number): readonly Solid[] => (
  bySquare(region)(solidsIn(region)).get(key(Math.floor(x / SQUARE), Math.floor(z / SQUARE))) ?? NONE
);

/** ...and what of it belongs to a castle: the walls the raiders come up against */
export const siteSolids = (region: string | null): readonly Solid[] => inWorld(region).castles();

/** what stands about in the room of a building */
export const furnitureOf = memoLast(({ type, id }: PlacedBuilding): Solid[] => setDown(INTERIORS[type]?.furniture ?? [], { ...pocketFor(type, id), y: 0 }));
/** Everything solid where the player is: in a room there is nothing for them but what stands about in it. */
export function solidsHere({ interior, buildings, destination }: Pick<GameState, 'interior' | 'buildings' | 'destination'>): readonly Solid[] {
  if (!interior) return solidsIn(destination);
  const of = buildings.find((b) => b.id === interior);
  return of ? furnitureOf(of) : NONE;
}

/** how thick a tree or a rock is where one walks (metres, to be multiplied by its scale) */
const THICK = { tree: 0.55, rock: 1.1 };
const woods = memoEach((region: string | null) => steady((nodes: readonly ResourceNodeState[]): Round[] => (
  nodes.flatMap(({ kind, x, z, scale, respawnAt, world = null }) => (
    world === region && respawnAt === null && (kind === 'tree' || kind === 'rock') ? { x, z, r: THICK[kind] * scale } : []
  ))
)));
type Things = Parameters<typeof roundsOf>[0];
const andBesideTheRoad = memoEach((region: string | null) => memoLast((standing: readonly Round[], grown: readonly Round[], things: Things): readonly Round[] => {
  const set = roundsOf(things, region);
  return set.length || grown.length ? [...standing, ...grown, ...set] : standing;
}));
/** The trees and the rocks that stand in a world, and what stands beside its road just now. The same list as long as they are
 *  the same, whatever is struck at one of them, or picked. */
export const standingSolids = (region: string | null): readonly Round[] => {
  const { nodes, claimedWorlds } = useGameStore.getState();
  return andBesideTheRoad(region)(woods(region)(nodes), woodsIn(region, claimedWorlds[region ?? '']), useRoad.getState().things);
};

exposeDebug('__kksolids', solidsIn);
