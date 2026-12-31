// The living chessboard in the Queen's Gardens: its thirty-two people, and the game they play there by themselves for as long as
// somebody is in the gardens to see it. Nothing of that is kept. By night they sit down where they stand and sleep.
//
// Or it is the player's game against Old Wystan (`yours`; yours.ts has what is kept of it and what comes of it): then one side
// waits for a move of the player's (`send`).
//
// What happens is one long act (`day`), stepped once a frame. Whoever has been taken, or only scratches his head, does that
// beside it.
import { audio } from '@/lib/audio';
import { pick } from '@/lib/rng';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { worldEnv } from '../env';
import { BOARD, METRES } from '../gardens/plan';
import { playerState } from '../playerState';
import { callOut } from '../subtitles';
import { Actor, after, CLIPS, does, goesToSleep, together, wait, wakesUp, type Act } from './acting';
import { kept, matchFrom, newMatch, play, type Match } from './match';
import { worthOf, type Strength } from './opponent';
import { DRESSES, nameOfPiece } from './people';
import type { Side } from './position';
import { allBack, ends, moves, standsAt, type Shot, type Stage } from './scenes';
import { floorAt, SIDE, sideOf, type Spot } from './squares';
import { newThinker, type Thinker } from './thinker';

const { origin } = WORLD_DESTINATION_BY_ID['queens-gardens'];
/** the middle of the board in the world */
export const BOARD_AT: Spot = { x: origin.x + BOARD.x * METRES.stud, z: origin.z + BOARD.z * METRES.stud };

const OTHER: Readonly<Record<Side, Side>> = { white: 'black', black: 'white' };

/** where the player is, from there */
const playerAt = (): Spot => ({ x: playerState.x - BOARD_AT.x, z: playerState.z - BOARD_AT.z });

/** Whoever comes finds them in the middle of a game: one of these has been played so far. */
const BEGUN = [
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4 e5d4 c3d4 c5b4',
  'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6',
  'e2e4 e7e6 d2d4 d7d5 b1c3 d5e4 c3e4 b8d7',
  'e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 f1c4 g5g4 e1g1 g4f3 d1f3',
  'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6',
];
/** The side of a squire against that of a page: that soon comes to something. Two pages are at it for longer, and it is anybody's
 *  game. */
const SIDES: readonly Record<Side, Strength>[] = [{ white: 'squire', black: 'page' }, { white: 'page', black: 'squire' }, { white: 'page', black: 'page' }];
/** Nobody plays a lost game to the end: after so many moves of both the king gives it up who is so far behind (hundredths of a
 *  pawn), and after so many more everybody has had enough of it. */
const LONG = 50, LOST = 900, ENOUGH = 130, EVEN = 250;
/** seconds between one move and the next, in a game of the player's too, and from the end of a game to the beginning of another */
const REST = [1.2, 2.8] as const, REST_YOURS = 0.4, AFTERWARDS = 4;

/** it is night from here on, for those who play */
const isNight = (): boolean => worldEnv.night > 0.5;
/** what they do while they wait, and for how long (seconds) */
const FIDGETS = [[CLIPS.wonders, 6], [CLIPS.looksUp, 6], [CLIPS.looksLeft, 3], [CLIPS.looksRight, 3], [CLIPS.thinks, 5]] as const;
const FIDGET_EVERY = 1.6;
/** whoever cannot go on for the player asks him for room, but not all the time (seconds), and only if he is so near (metres) */
const ASKS = 1.5, AGAIN = 9, HEARS = 16;
/** ...and only so often, until he has moved by so much (metres) */
const TIMES = 3, MOVED = 1.5;
const PLEASE = ['Excuse me, that is where I am to go.', 'Would you step aside, please? I have to move.', 'You are standing in the middle of my move.'];
/** the player takes so much room himself, and nobody comes nearer to that than this (metres) */
const PLAYER = 0.5, APART = 0.2;
/** somebody lets others go first for no longer than this, and then goes first himself for so long (seconds); and once he waits, he
 *  does until there is so much more room (metres) */
const POLITE = 1, INSISTS = 3, ROOMIER = 0.5;
/** whoever thinks for longer than this will not come to an end (seconds) */
const THINKS = 10;

/** a game of the player's: on which side they are, and how well the other one plays */
export interface Yours { side: Side; against: Strength }
/** ...and who hears of it, each as soon as it is so, for the player may leave at any moment: that so much has been played, and that
 *  they have given up. That they are to move they hear once all have come to where they were going, and that it is over once the
 *  king lies there. */
export interface Hears {
  played(moves: string): void;
  gaveUp(): void;
  yourMove(match: Match): void;
  ended(winner: Side | null): void;
}

export class Board implements Stage {
  readonly actors: readonly Actor[];
  readonly shots: Shot[] = [];
  match: Match;
  /** the game is over, and they are not back in their places yet for the next one: who has won it, if anybody has, and whether it was
   *  the player's */
  over: { winner: Side | null; yours?: Yours | null } | null = null;
  /** the player's game, from the moment they have asked for one */
  yours: Yours | null;
  /** the people still go to their places for it */
  isBeginning = false;
  private sent: string | null = null;
  private readonly by: ReadonlyMap<string, Actor>;
  private readonly day: Act;
  private besides: Act[] = [];
  private idle: Act[] = [];
  private sides = pick(SIDES);
  private untilFidget = 0;
  private asks = { held: 0, silent: 0, times: 0, x: 0, z: 0 };

  constructor(private readonly thinker: Thinker = newThinker(), begun: string = pick(BEGUN), yours: Yours | null = null, private readonly hears?: Hears, public hasGivenUp = false) {
    this.match = matchFrom(begun);
    this.yours = yours;
    this.actors = this.match.men.map(({ id, side, kind, at }) => {
      const spot = standsAt(id, at);
      return new Actor(id, DRESSES[side][kind], spot, spot.yaw);
    });
    this.by = new Map(this.actors.map((a) => [a.who, a]));
    if (isNight()) for (const a of this.actors) Object.assign(a, { asleep: true, up: -a.sinks });
    this.day = this.goesOn();
    this.day.next();
  }

  close(): void { this.thinker.close(); }

  // ---------- the player's game ----------
  /** The player wants to play: whatever goes on there ends, and all of them go to their places. */
  begin(yours: Yours): void { [this.yours, this.isBeginning, this.sent, this.hasGivenUp] = [yours, true, null, false]; }
  /** whether the player can send somebody now. (They need not wait until all have come to where they were going.) */
  get isYourMove(): boolean {
    const { yours, match } = this;
    return !!yours && !this.isBeginning && !this.over && !this.hasGivenUp && !this.sent && !match.end && match.turn === yours.side && !isNight();
  }
  get areAsleep(): boolean { return isNight(); }
  /** ...where to, as it is written down ("e2e4", "e7e8q"). Whether that is a move */
  send(move: string): boolean {
    const next = this.isYourMove && play(this.match, move);
    if (!next) return false;
    this.sent = move;
    this.hears?.played(kept(next));
    return true;
  }
  giveUp(): void {
    if (!this.yours || this.isBeginning || this.over || this.hasGivenUp) return;
    this.hasGivenUp = true;
    this.hears?.gaveUp();
  }

  /** one frame of all of it */
  step(dt: number): void {
    this.asks.silent -= dt;
    this.asks.held = Math.max(0, this.asks.held - dt * 0.3);
    this.day.next(dt);
    // (one of these may begin another)
    const besides = this.besides;
    this.besides = [];
    for (const act of besides) if (!act.next(dt).done) this.besides.push(act);
    this.idle = this.idle.filter((act) => !act.next(dt).done);
    this.fidget(dt);
    for (const a of this.actors) a.floor += (floorAt(a) - a.floor) * Math.min(1, dt * 12);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i], { from, to } = shot;
      if ((shot.gone += dt * 24 / Math.hypot(to.x - from.x, to.z - from.z)) >= 1) this.shots.splice(i, 1);
    }
  }

  /** their game, and the next one, and the one after that */
  private *goesOn(): Act {
    for (;;) {
      if (isNight()) {
        yield* this.sleep();
        if (this.isYourMove) this.hears?.yourMove(this.match);
      }
      const { match, yours } = this;
      if (this.isBeginning) {
        yield* this.isQuiet();
        yield* this.fromTheStart();
        this.isBeginning = false;
        if (this.isYourMove) this.hears?.yourMove(this.match);
        continue;
      }
      const winner = match.end ? match.end.winner : yours ? (this.hasGivenUp ? OTHER[yours.side] : null) : this.givenUp();
      if (match.end || winner || (!yours && match.deeds.length >= ENOUGH)) {
        this.over = { winner, yours };
        yield* this.isQuiet();
        yield* ends(match, winner, this);
        if (yours && yours === this.yours) {
          this.hears?.ended(winner);
          this.yours = null;
        }
        this.hasGivenUp = false;
        yield* this.fromTheStart();
        this.over = null;
        this.sides = pick(SIDES);
        if (!this.isBeginning) yield* wait(AFTERWARDS);
        continue;
      }
      yield* together(wait(yours ? REST_YOURS : REST[0] + Math.random() * (REST[1] - REST[0])), this.nextMove());
      // (night may have fallen meanwhile: what has been played is still walked, or the board would no longer be as the match has it)
      const deed = this.match.deeds.at(-1);
      if (this.match === match || !deed) continue;
      yield* moves(deed, match, this.match, this);
      if (this.isYourMove) this.hears?.yourMove(this.match);
    }
  }

  /** all of them back to their places, for a new game */
  private *fromTheStart(): Act {
    yield* allBack(this.match, this);
    this.match = newMatch();
  }

  /** what is played next: it is thought about elsewhere (thinker.ts) */
  private *nextMove(): Act {
    const { match, yours } = this, isOff = () => this.isBeginning || this.hasGivenUp;
    if (match.turn === yours?.side) {
      while (!this.sent && !isNight() && !isOff()) yield;
      if (!isOff() && this.sent) this.match = play(match, this.sent) ?? match; // (which has been told already)
      this.sent = null;
      return;
    }
    let move: string | null | undefined;
    void this.thinker.ask(kept(match), yours?.against ?? this.sides[match.turn]).then((answer) => { move = answer; });
    for (let left = THINKS; move === undefined;) if ((left -= yield) <= 0) { this.thinker.hurry(); left = THINKS; }
    // (night has fallen while he thought about it: he will have to do that again)
    if (!isNight() && !isOff()) this.plays(move);
  }
  private plays(move: string | null): void {
    const next = move && play(this.match, move);
    if (!next) return;
    this.match = next;
    if (this.yours) this.hears?.played(kept(next));
  }

  /** whoever has won because the other sees that he has lost; null as long as nobody does */
  private givenUp(): Side | null {
    const { deeds, position, turn } = this.match, worth = worthOf(position), isOver = deeds.length >= ENOUGH;
    if (deeds.length < LONG || Math.abs(worth) < (isOver ? EVEN : LOST)) return null;
    return (worth > 0) === (turn === 'white') ? 'white' : 'black';
  }

  /** until everybody has come to where they were going, or to where the player stands on that very spot */
  private *isQuiet(): Act {
    const barred = () => this.actors.filter(({ isBarred }) => isBarred);
    while (this.besides.length > barred().length) yield;
    this.besides = [];
    for (const a of barred()) a.isFree();
  }

  private *sleep(): Act {
    yield* this.isQuiet();
    this.idle = [];
    yield* together(...this.actors.filter(({ asleep }) => !asleep).map((a) => after(Math.random() * 6, goesToSleep(a))));
    while (isNight()) yield;
    yield* together(...this.actors.map((a) => after(Math.random() * 8, wakesUp(a))));
  }

  private fidget(dt: number): void {
    if ((this.untilFidget -= dt) > 0) return;
    this.untilFidget = FIDGET_EVERY * (0.5 + Math.random());
    const a = pick(this.actors), [clip, seconds] = pick(FIDGETS);
    if (!a.asleep && !a.going && !a.dress.tower && a.play.clip === CLIPS.rests) this.idle.push(does(a, clip, seconds));
  }

  // ---------- what the scenes ask for ----------
  actor(who: string): Actor { return this.by.get(who)!; }
  sound(...[name, { x, z }, volume]: Parameters<Stage['sound']>): void { audio.playAt(name, BOARD_AT.x + x, BOARD_AT.z + z, volume); }
  aside(act: Act): void { if (!act.next().done) this.besides.push(act); }
  shoot(shot: Shot): void { this.shots.push(shot); }

  isHeldUp(a: Actor, nx: number, nz: number, dt: number, to: Spot = a): boolean {
    const [px, pz] = [playerAt().x - to.x, playerAt().z - to.z];
    if (Math.hypot(px, pz) < a.room + PLAYER + APART && (to !== a || px * nx + pz * nz > 0)) {
      a.held += dt;
      this.asksForRoom(a, dt);
      return true;
    }
    a.held = 0;
    if ((a.insists -= dt) > 0) return false;
    // of two who meet, he waits who comes later in the list, and not for ever
    const waits = this.actors.slice(0, this.actors.indexOf(a)).some((b) => {
      const [x, z] = [b.x - a.x, b.z - a.z], far = Math.hypot(x, z);
      return (b.going > 0 || b.held > 0) && x * nx + z * nz > far * 0.4 && far < a.room + b.room + (a.waited ? ROOMIER : 0);
    });
    a.waited = waits ? a.waited + dt : 0;
    if (a.waited < POLITE) return waits;
    [a.waited, a.insists] = [0, INSISTS];
    return false;
  }
  roundThePlayer(a: Actor, to: Spot): Spot[] | null {
    const p = playerAt(), least = a.room + PLAYER + APART, wide = least + 0.15, left = Math.hypot(to.x - a.x, to.z - a.z);
    if (Math.hypot(to.x - p.x, to.z - p.z) < least) return null;
    const [nx, nz] = [(to.x - a.x) / left, (to.z - a.z) / left];
    const along = (s: Spot) => (s.x - p.x) * nx + (s.z - p.z) * nz, beside = (s: Spot) => (s.x - p.x) * -nz + (s.z - p.z) * nx;
    const at = (far: number, aside: number): Spot => ({ x: p.x + nx * far - nz * aside, z: p.z + nz * far + nx * aside });
    // on the side they are on already; beside the board on that of the board, for on the other one there are benches
    const isOff = Math.max(Math.abs(a.x), Math.abs(a.z)) > 4 * SIDE, by = wide * (Math.sign(beside(isOff ? { x: 0, z: 0 } : a)) || 1);
    return [at(Math.min(along(a), -wide), beside(a)), at(-wide, by), at(Math.min(wide, along(to)), by)];
  }
  private asksForRoom(a: Actor, dt: number): void {
    const { asks } = this, { x, z } = playerAt();
    if (Math.hypot(x - asks.x, z - asks.z) > MOVED) Object.assign(asks, { times: 0, x, z });
    asks.held += dt * 1.3; // (it runs down all the while)
    if (asks.held < ASKS || asks.silent > 0 || asks.times >= TIMES || Math.hypot(x - a.x, z - a.z) > HEARS) return;
    Object.assign(asks, { held: 0, silent: AGAIN, times: asks.times + 1 });
    callOut(nameOfPiece(a.who), pick(PLEASE));
  }

  /** how many of a side have been taken */
  lost(side: Side): number { return this.match.men.filter(({ id, at }) => !at && sideOf(id) === side).length; }
}

/** the one there is, while somebody is in the gardens: for whoever has something to say about it */
export const living: { board: Board | null } = { board: null };
