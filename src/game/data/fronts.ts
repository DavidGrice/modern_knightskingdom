// Which way a placed piece looks, that is, where the front of its model is. An engine shoots that way, a cart goes with that
// end ahead, and the build view has an arrow for it.
import { figureTurn } from '../facing';
import { BUILDABLE_BY_ID, labAssetId } from './buildables';
import { engineOf } from './engines';
import { townHouse, TOWN_HOUSES } from './townBuilds';

/** How far the front of some models is turned from their +z (rotation.y: towards +x), by their name. Each has been looked
 *  at; where an engine shoots is measured instead (data/engines.ts). */
const FRONTS: Readonly<Record<string, number>> = {
  // a cart: the end that goes ahead
  oc4806: Math.PI / 2, // the Battering Cart's axes
  'oc6096-1': Math.PI / 2, // the bull's head of the Siege Ram Tower
  oc4807: 0, // the Blade Cart's shafts
  oc6032b3: Math.PI, // the end of the Mobile Mangonel that has no wheels, but skids
  // the pane of a window, and the seat of a chair
  '14_l453201': -Math.PI / 2,
  '16_l453202': -Math.PI / 2,
  '10_l407900': 0,
  weapons_rack: 0, // (what leans on it is in front)
  bed: 0, // (its head is at the back)
  // what a homestead builds of bricks has its doors in front, and there one reaches for what is stored, comes to the hearth and
  // buys at the counter (farmBuilds.ts, workBuilds.ts)
  stable: 0,
  storehouse: 0,
  stockpile: 0,
  hut: 0,
  cottage: 0,
  stone_cottage: 0,
  harbor_house: 0,
  watermill: 0,
  great_church: 0,
  aqueduct: 0,
  waterfall: 0,
  mine: 0,
  engine_yard: 0,
  ...Object.fromEntries(Object.keys(TOWN_HOUSES).map((color) => [townHouse(color), 0])),
  tent: 0,
  paddock: 0,
  tavern: 0,
  infirmary: 0,
  windmill: 0,
  chapel: 0,
  raven_tower: 0,
  scribes_house: 0,
  forge: 0,
  market_stall: 0,
  // Richard's Jail has its door there too, his own and the player's
  c5_jail: 0,
  c6_jail: 0,
};

/** The front of a piece of `type`: how far it is turned from the +z of its model. The original's own buildings (oc...)
 *  show theirs there; a wall has its battlements, and so its outside, at the back, and that goes for all the rest too. */
export function frontOf(type: string): number {
  const model = labAssetId(type);
  return engineOf(type)?.front ?? FRONTS[model] ?? (model.startsWith('oc') ? 0 : Math.PI);
}

/** how far a piece is turned (rotation.y) for its front to look along `look` (facing.ts) */
export const turnToLook = (type: string, look: number): number => figureTurn(look) - frontOf(type);
/** ...and the way that looks while the piece is turned so far */
export const lookOf = (type: string, turn: number): number => turn - Math.PI + frontOf(type);

/** half the length of a piece, along the way its front looks, and half its breadth (metres) */
export function halvesOf(type: string): { along: number; across: number } {
  const [w, , d] = BUILDABLE_BY_ID[type].size, front = frontOf(type), s = Math.abs(Math.sin(front)), c = Math.abs(Math.cos(front));
  return { along: (s * w + c * d) / 2, across: (c * w + s * d) / 2 };
}
