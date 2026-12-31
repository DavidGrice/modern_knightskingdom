// What there is to be seen of a move on the living chessboard, and of the end of a game: who goes where, and how one makes
// another leave the board. Nobody comes to harm. Whoever is taken gets up again and looks on from beside it.
//
// How they fight goes by what they are. Pawns and kings cross weapons. A bishop shoots from where he stands, a rider comes at a
// charge or in one leap over everybody, a tower runs its walls into people. A queen lifts no hand and has none lifted against
// her: she waves, and whom she means bows and goes; and when it is her turn to go, one bows to her.
import type { SoundName } from '@/lib/audioCatalog';
import { mulberry32 } from '@/lib/rng';
import {
  after, CHARGE, CLIPS, does, facesTo, falls, getsUp, hitsAfter, HURRY, leaps, rears, RIDE, strikes, together, totters, turns, wait, WALK, walks, type Act,
  type Actor, type Stage as Walkers,
} from './acting';
import type { Deed, Match } from './match';
import { DRESSES } from './people';
import type { Kind, Side } from './position';
import {
  AHEAD, asideOf, cornerBeyond, homeOf, looksOn, middleOf, passedBy, SIDE, sideOf, wayBack, wayHome, wayOff, wayRound, type Spot,
} from './squares';

/** an arrow or a bolt in the air: from where to where, so high over the ground, and how much of the way it has gone, 0 to 1 */
export interface Shot { kind: 'arrow' | 'bolt'; from: Spot & { y: number }; to: Spot & { y: number }; gone: number }

export interface Stage extends Walkers {
  actor(who: string): Actor;
  sound(name: SoundName, at: Spot, volume: number): void;
  /** something that goes on by itself: the game does not wait for it */
  aside(act: Act): void;
  shoot(shot: Shot): void;
}

/** so near one comes to cross weapons with somebody, to bow to them, and to run a tower into them (middle to middle, metres) */
const REACH = 1.45, NEAR = 1.7, RAMS = 1.6;
/** how far a lance reaches before its rider: his horse's nose, and as much again as that has of it */
const LANCE = 2.3;
/** from where on they run or walk (metres) */
const FAR = 9;
/** an arrow flies so fast (metres a second), and so high over the ground */
const FLIES = 24, SHOULDER = 1.25;

const goes = (a: Actor, to: Spot): number => (a.dress.horse ? RIDE : Math.hypot(to.x - a.x, to.z - a.z) > FAR && !a.dress.tower ? HURRY : WALK);
/** the spot so far short of `to` on the way there; where they are, if that is nearer */
function shortOf(a: Actor, to: Spot, by: number): Spot {
  const far = Math.hypot(to.x - a.x, to.z - a.z), part = Math.max(0, far - by) / (far || 1);
  return { x: a.x + (to.x - a.x) * part, z: a.z + (to.z - a.z) * part };
}
const looksAhead = (a: Actor): Act => turns(a, AHEAD[sideOf(a.who)]);

/** Off the board, to where they wait, and there they look on. `aside`: first out of the middle of their square, to a corner of it,
 *  or they would walk through whoever has taken them. */
function* leaves(a: Actor, stage: Stage, aside: readonly Spot[] = []): Act {
  yield* walks(a, aside, WALK, stage);
  yield* walks(a, wayOff(a, a.who), a.dress.horse ? RIDE : HURRY * 0.8, stage);
  yield* turns(a, looksOn(a.who));
}
/** ...once they have got up from where they were struck down */
function* limpsOff(a: Actor, stage: Stage): Act {
  yield* wait(1.3);
  yield* getsUp(a);
  yield* leaves(a, stage);
}

/** Struck along (dx, dz): whoever is on foot falls, and what is larger than that gives way. All of them leave. */
function* isStruck(b: Actor, dx: number, dz: number, isThrown: boolean, stage: Stage): Act {
  const corner = cornerBeyond(b, dx, dz, b.who);
  if (b.dress.horse) {
    stage.sound('whinny', b, 0.8);
    yield* rears(b);
  } else if (b.dress.tower) {
    stage.sound('brick_collide', b, 0.9);
    yield* totters(b);
  } else {
    yield* falls(b, corner, isThrown, () => stage.sound('thud', b, 0.8));
    stage.aside(limpsOff(b, stage));
    return;
  }
  stage.aside(leaves(b, stage, [corner]));
}

const clash = (stage: Stage, a: Actor, b: Actor) => () => stage.sound('sword_swish', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, 0.8);

/** They cross weapons, twice, and then one is quicker. Whoever has nothing to strike with ducks. */
function* fights(a: Actor, b: Actor, stage: Stage): Act {
  const [dx, dz] = [b.x - a.x, b.z - a.z], hasNone = b.dress.arms.weapon === 'fists' || !!b.dress.horse;
  const ring = () => { clash(stage, a, b)(); stage.sound('brick_collide', b, 0.7); };
  for (let i = 0; i < 2; i++) yield* together(strikes(a, 1.5, ring), hasNone ? does(b, CLIPS.startles, 1.3) : strikes(b, 1.5, () => {}));
  yield* strikes(a, 1.5, () => { clash(stage, a, b)(); stage.aside(isStruck(b, dx, dz, false, stage)); });
}

/** From where he stands. */
function* shoots(a: Actor, b: Actor, stage: Stage): Act {
  const kind = a.dress.arms.weapon === 'longbow' ? 'arrow' : 'bolt', far = Math.hypot(b.x - a.x, b.z - a.z);
  yield* together(facesTo(a, b), minds(b, a));
  yield* strikes(a, 2.6, () => {
    stage.sound(kind === 'arrow' ? 'longbow' : 'crossbow', a, 0.8);
    stage.shoot({ kind, from: { x: a.x, y: SHOULDER, z: a.z }, to: { x: b.x, y: SHOULDER, z: b.z }, gone: 0 });
    stage.aside(after(far / FLIES, isStruck(b, b.x - a.x, b.z - a.z, false, stage)));
  });
}

/** Bows, and is waved goodbye to; or the other way about. */
function* bows(a: Actor, to: Actor): Act { yield* facesTo(a, to); yield* does(a, CLIPS.bows, 2); }
const waves = (a: Actor): Act => does(a, CLIPS.waves, 2.6, { from: 6, timeScale: 1.5 });

const isBig = ({ dress }: Actor): boolean => !!dress.horse || !!dress.tower;
/** whoever is on foot turns to somebody who comes at them; a horse and a tower stay as they stand */
const minds = (b: Actor, a: Actor): Act => (isBig(b) ? wait(0) : facesTo(b, a));
/** until somebody is out of the way of whoever wants to stand at `spot` */
function* isGone(b: Actor, spot: Spot): Act { while (Math.hypot(b.x - spot.x, b.z - spot.z) < (isBig(b) ? 2.4 : 1.5)) yield; }

/** One takes another: `at` is where that one stands, and `to` where the first is to come to, which is the same but for a pawn
 *  taken in passing. */
function* takes(a: Actor, b: Actor, at: Spot, to: Spot, deed: Deed, before: Match, stage: Stage): Act {
  const isQueen = (one: Actor) => before.men.some(({ id, kind }) => id === one.who && kind === 'queen'), [dx, dz] = [b.x - a.x, b.z - a.z];
  const upTo = (far: number, pace: number) => together(walks(a, [shortOf(a, at, far)], pace, stage), minds(b, a));
  if (isQueen(a) || isQueen(b)) {
    yield* upTo(a.dress.horse ? LANCE + 0.4 : NEAR, goes(a, at));
    yield* facesTo(b, a);
    yield* isQueen(a) ? together(waves(a), after(1, bows(b, a))) : together(bows(a, b), after(1, waves(b)));
    stage.aside(leaves(b, stage, [cornerBeyond(b, dx, dz, b.who)]));
  } else if (a.dress.arms.weapon === 'longbow' || a.dress.arms.weapon === 'crossbow') yield* shoots(a, b, stage);
  else if (a.dress.horse) {
    stage.sound('whinny', a, 0.6);
    if (yield* overThem(a, deed, before, stage)) {
      // he comes down where the other stands, who had better not be there any more
      if (isBig(b)) {
        yield* isStruck(b, dx, dz, true, stage);
        yield* isGone(b, to);
        yield* isClear(a, to, stage);
        yield* lands(a, to, stage);
      } else yield* together(lands(a, to, stage), after(0.75, isStruck(b, dx, dz, true, stage)));
      return;
    }
    yield* together(facesTo(a, at), minds(b, a));
    // his lance is down at the moment when he is there, and if somebody has kept him from that he strikes once more
    const there = shortOf(a, at, LANCE), left = () => Math.hypot(there.x - a.x, there.z - a.z), hit = hitsAfter(a, 0.8);
    let isDone = false;
    const strikesHim = function* (): Act {
      while (left() > CHARGE * hit) yield;
      yield* strikes(a, 0.8, () => {
        if (left() > 1) return;
        isDone = true;
        stage.sound('brick_collide', b, 1);
        stage.aside(isStruck(b, dx, dz, true, stage));
      });
    };
    while (!isDone) yield* together(after(hit - left() / CHARGE, walks(a, [there], CHARGE, stage)), strikesHim());
  } else if (a.dress.tower) {
    yield* upTo(RAMS + 1.4, WALK);
    yield* walks(a, [shortOf(a, at, RAMS)], CHARGE, stage);
    stage.sound('ram', b, 0.8);
    yield* isStruck(b, dx, dz, true, stage);
  } else {
    yield* upTo(REACH, goes(a, at));
    yield* facesTo(a, at);
    yield* fights(a, b, stage);
  }
  yield* isGone(b, to);
  yield* walks(a, [to], goes(a, to), stage);
}

/** whether a rider has to leap, for somebody stands so near his way that he cannot ride by; he turns to where he goes and waits
 *  until nobody is there */
function* overThem(a: Actor, { from, to }: Deed, before: Match, stage: Stage): Generator<void, boolean, number> {
  if (!passedBy(from, to).some((square) => before.men.some(({ at }) => at === square))) return false;
  const there = middleOf(to);
  yield* facesTo(a, there);
  yield* isClear(a, there, stage);
  return true;
}
/** until the player does not stand where somebody wants to come down */
function* isClear(a: Actor, there: Spot, stage: Stage): Act { while (stage.isHeldUp(a, 0, 0, yield, there)); }
function* lands(a: Actor, to: Spot, stage: Stage): Act {
  yield* leaps(a, to, 2.3, 1.15);
  stage.sound('thud', to, 0.9);
}

/** A pawn who has come all the way: the same man in finer clothes. */
function* becomes(a: Actor, kind: Kind, stage: Stage): Act {
  yield* looksAhead(a);
  stage.sound('treasure', a, 0.8);
  yield* does(a, CLIPS.jumps, 0.9);
  a.dress = DRESSES[sideOf(a.who)][kind];
  yield* does(a, CLIPS.isGlad, 3);
}

/** All there is to be seen of a move. `before`: the match as it stood until then, `next`: as it stands now. */
export function* moves(deed: Deed, before: Match, next: Match, stage: Stage): Act {
  const a = stage.actor(deed.who), to = middleOf(deed.to), { along } = deed;
  if (deed.takes) yield* takes(a, stage.actor(deed.takes.who), middleOf(deed.takes.at), to, deed, before, stage);
  else if (along) {
    const tower = stage.actor(along.who);
    yield* together(walks(a, [to], WALK, stage), walks(tower, wayRound(tower, middleOf(along.to)), WALK, stage));
    yield* looksAhead(tower);
  } else if (a.dress.horse && (yield* overThem(a, deed, before, stage))) yield* lands(a, to, stage);
  else yield* walks(a, [to], goes(a, to), stage);
  if (deed.becomes) yield* becomes(a, deed.becomes, stage);
  yield* looksAhead(a);
  if (next.check && !next.end) yield* does(stage.actor(kingOf(next.turn)), CLIPS.startles, 1.8);
}
const kingOf = (side: Side): string => (side === 'white' ? 'white e1' : 'black e8');

/** How a game ends that somebody has won: the other king lies down, by himself, and those who have won are glad. Without a winner
 *  the two kings nod to each other. */
export function* ends(match: Match, winner: Side | null, stage: Stage): Act {
  const rnd = mulberry32(match.deeds.length);
  if (!winner) {
    yield* together(...(['white', 'black'] as const).map((side) => does(stage.actor(kingOf(side)), CLIPS.bows, 2)));
    yield* wait(1.5);
    return;
  }
  const king = stage.actor(kingOf(winner === 'white' ? 'black' : 'white'));
  yield* does(king, CLIPS.wonders, 2.6);
  yield* falls(king, king, false, () => stage.sound('thud', king, 1));
  stage.sound('horn', king, 0.6);
  yield* together(wait(4.5), ...match.men.filter(({ side }) => side === winner).map(({ id }) => stage.actor(id)).map((one) => after(rnd() * 1.2, (
    one.dress.tower ? leaps(one, one, 0.25, 0.6) : does(one, rnd() < 0.5 ? CLIPS.cheers : CLIPS.isGlad, 3.8)
  ))));
  yield* getsUp(king);
}

/** Everybody back to where they started, in the clothes they came in: first the back rank, then the pawns before it. */
export function* allBack(match: Match, stage: Stage): Act {
  const rnd = mulberry32(match.deeds.length + 7);
  yield* together(...match.men.map(({ id, at }) => {
    const a = stage.actor(id), home = middleOf(homeOf(id)), isBack = Math.abs(home.z) > 3 * SIDE;
    return after(rnd() * 3 + (isBack ? 0 : 6), comesBack(a, at, stage));
  }));
}
function* comesBack(a: Actor, at: string | null, stage: Stage): Act {
  const home = homeOf(a.who), way = at === home ? [] : at ? wayHome(a, a.who) : wayBack(a.who), kind = kindAtHome(home);
  if (a.dress !== DRESSES[sideOf(a.who)][kind]) a.dress = DRESSES[sideOf(a.who)][kind];
  yield* walks(a, way, a.dress.horse ? RIDE * 0.75 : WALK, stage);
  yield* looksAhead(a);
}
/** what they are who start from a square */
export const kindAtHome = (square: string): Kind => (
  square[1] === '2' || square[1] === '7' ? 'pawn' : (['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'] as const)[square.charCodeAt(0) - 97]
);

/** where somebody stands in a match, and the way they look there */
export const standsAt = (who: string, at: string | null): Spot & { yaw: number } => (
  at ? { ...middleOf(at), yaw: AHEAD[sideOf(who)] } : { ...asideOf(who), yaw: looksOn(who) }
);
