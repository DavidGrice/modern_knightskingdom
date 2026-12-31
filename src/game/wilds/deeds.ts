// What there is to do in a wild place that no other has: each a spot, what it says there, and what comes of it. Whoever stands before one
// is offered it as anything else that can be done is (interaction/findTarget.ts).
import type { InteractKind, Target } from '../interaction/types';
import type { RealmPlace } from '../realm/plan';
import { LOTS } from '../realm/plan';
import type { GameState } from '../store/gameStore';
import { onTheCoast } from './coast/deeds';
import { inTheField } from './field/deeds';
import { inTheHarbor } from './harbor/deeds';
import { onTheIsle } from './isle/deeds';
import { onTheMoor } from './moor/deeds';
import { inTheWood } from './wood/deeds';

export interface Deed {
  id: string;
  /** from the middle of the place, and how high it is that one looks at (metres) */
  x: number;
  y: number;
  z: number;
  /** from how far it can be done, if not from where all else can be */
  range?: number;
  label: string;
  /** how long it takes (seconds); without it, no time at all */
  takes?: number;
  /** it cannot be done just now, and the label says why */
  isShut?: boolean;
  does: (st: GameState) => void;
}

const DEEDS: Partial<Record<RealmPlace, (st: GameState) => Deed[]>> = { 'builders-field': inTheField, 'barrow-moor': onTheMoor, 'hollow-wood': inTheWood, 'amber-coast': onTheCoast, 'lantern-harbor': inTheHarbor, 'ember-isle': onTheIsle };
const KIND: InteractKind = 'deed';

/** those of the place that the player is in, for findTarget */
export function deedsHere(st: GameState): { x: number; y: number; z: number; range?: number; t: Target }[] {
  const place = st.destination as RealmPlace, all = DEEDS[place]?.(st) ?? [], { x, z } = all.length ? LOTS[place] : { x: 0, z: 0 };
  return all.map((deed) => ({
    x: x + deed.x, y: deed.y, z: z + deed.z, range: deed.range,
    t: { id: deed.id, kind: KIND, duration: deed.takes ?? 0, actionable: !deed.isShut, label: deed.label, once: true },
  }));
}
/** ...and what the player has done there */
export function doDeed(id: string, st: GameState): void { DEEDS[st.destination as RealmPlace]?.(st).find((deed) => deed.id === id && !deed.isShut)?.does(st); }
