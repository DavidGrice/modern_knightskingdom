// One meeting while it is on: its people, what stands there, and what a deed does. A meeting of the deck is written in these
// verbs alone; the director (director.ts) finds it a berth and steps it.
import { audio } from '@/lib/audio';
import { clamp } from '@/lib/math';
import { capital } from '@/lib/words';
import { combatState, useEnemyStore, type EnemyData } from '../combat';
import type { SetDown } from '../data/dressing';
import { yawTo } from '../facing';
import { inPlay } from '../inPlay';
import { playerState } from '../playerState';
import { addGoods, goodsNamed, gotAway } from '../plunder';
import { useGameStore } from '../store/gameStore';
import { callOut } from '../subtitles';
import type { ItemId } from '../types';
import type { MarkName } from '@/lib/marks';
import { addFolk, addThing, comeUp, gesture, go, inTalk, removeFolk, removeThings, stand, useRoad } from './folk';
import { roadNow } from './now';
import { away, berthNear, beside, straightOn, unseen, wayside } from './spots';
import { closeTalk, openTalk } from './talk';
import type { Berth, Folk, Goods, Live, Meeting, Now, Spot, Thing } from './types';
import { teamBehind } from '../data/merchantTeam';

/** seconds from one step of a scene to the next */
export const STEP = 0.25;
/** how fast they walk, hurry and run (metres a second) */
export const WALK = 1.2, HURRY = 1.9, RUN = 3.2;
/** who is on their way out of it is gone as soon as nobody sees it, so far off at the least (metres) */
const GONE_FROM = 24;
/** who strikes within this of them, looking their way, has struck at them */
const STRUCK_WITHIN = 14, LOOKING = 0.6;
/** whoever has come so near has met them, whether they spoke or not */
const MET_WITHIN = 14;
/** past the end of their way they go on straight ahead, so far */
const ON_INTO_THE_WILD = 50;
/** Nobody waits for ever: with the player no nearer than this to any of them for so many seconds, they go their way. (Time
 *  enough to fetch two planks for a carter.) */
const NOBODY_BY = 30, PATIENCE = 240;
/** ...nor is anybody to stand there for days because the player keeps coming by: after so many without a word or a blow */
const LONGEST = 600;
/** foes whom the player has outrun give it up after so many seconds, once they are out of sight */
const OUTRUN = 45;

const theirs = (goods: Goods, sign: 1 | -1): Goods => Object.fromEntries(Object.entries(goods).map(([id, n]) => [id, sign * (n ?? 0)]));

export class Scene {
  /** the world it is in (null: home) */
  readonly world: string | null;
  /** those of it who are still here, what stands here, and the foes some of them have become */
  readonly folk = new Set<Folk>();
  readonly things = new Set<Thing>();
  /** (each as he was last seen, for what he has on him if he gets away) */
  private foes = new Map<number, EnemyData>();
  private leaving = new Set<Folk>();
  private counted = false;
  private over = false;
  /** seconds since the player was near, and since they had a word or a blow with anybody of it */
  private alone = 0;
  private idle = 0;
  private attackSeen = combatState.attackAt;
  readonly live: Live;

  constructor(readonly meeting: Meeting, readonly at: Berth, readonly rnd: () => number = Math.random) {
    this.world = roadNow().world;
    this.live = meeting.begin(this);
  }

  /** how things stand at this moment */
  get now(): Now { return roadNow(); }

  // ---------- who and what is there ----------
  /** the spot so far along the way and so far to the right of it */
  spot(ahead: number, right = 0): Spot { return beside(this.world, this.at, ahead, right); }
  /** the room beside the way that the meeting needs */
  room(): Spot { return wayside(this.world, this.at, this.meeting.room ?? 1) ?? this.at; }

  person(who: Parameters<typeof addFolk>[0], at: Spot = this.at, looksAt: Spot = playerState): Folk {
    const f = addFolk(who, at, this.world, yawTo(at, looksAt));
    this.folk.add(f);
    return f;
  }

  /** `yaw`: a model's turn (0: its front to +z); without one it looks along the way */
  thing(of: SetDown[], at: Spot, more: Partial<Pick<Thing, 'yaw' | 'fire' | 'team' | 'offers'>> = {}): Thing {
    const t = addThing({ of, x: at.x, z: at.z, region: this.world, yaw: Math.atan2(this.at.along.x, this.at.along.z), ...more });
    this.things.add(t);
    return t;
  }
  /** somebody's cart and horses, behind them: they go where that somebody goes */
  team(f: Folk): Thing {
    const { x, z } = this.at.along;
    return this.thing([], f, { team: { of: f, hooves: teamBehind(f.x, f.z, x, z) } });
  }
  clear(t: Thing): void { this.things.delete(t); removeThings([t]); }

  /** a spot near the player where somebody could come from unseen */
  berthBy(reach: readonly [number, number]): Berth | null { return berthNear(this.world, reach, this.rnd); }

  /** how far the player is from somebody or something of it */
  far(at: Spot = this.at): number { return away(at); }

  // ---------- what they do ----------
  stand = stand;
  comeUp = comeUp;
  gesture = gesture;
  go = go;

  /** the way from here to its end, `back` or onward, and from there straight on for as far as one can go */
  way(back = false): Spot[] {
    const way = back ? this.at.back : this.at.onward, end = way.at(-1)!, sign = back ? -1 : 1;
    return [...way, straightOn(this.world, end, { x: sign * this.at.along.x, z: sign * this.at.along.z }, ON_INTO_THE_WILD)];
  }
  /** somebody is on their way, `back` or onward, and may still be met there */
  walkOn(f: Folk, pace = WALK, back = false): void { go(f, this.way(back), pace, () => this.leaving.add(f)); }
  /** ...goes their way and is not seen again: gone as soon as nobody looks */
  leave(f: Folk, pace = WALK, back = false): void {
    f.offers = undefined;
    this.leaving.add(f);
    this.walkOn(f, pace, back);
  }
  /** ...or is somebody else from now on: one of the player's own people */
  vanish(f: Folk): void { this.folk.delete(f); removeFolk([f]); }
  /** ...straight away from the player */
  runOff(f: Folk, pace = RUN): void {
    f.offers = undefined;
    this.leaving.add(f);
    const far = away(f) || 1, run = 80 / far;
    go(f, [{ x: f.x + (f.x - playerState.x) * run, z: f.z + (f.z - playerState.z) * run }], pace);
  }

  // ---------- what is said ----------
  /** one can talk to them, from this page on */
  offer(f: Folk, label: string, page: string): void { f.offers = { label, take: () => this.open(f, page) }; }
  open(f: Folk | null, page: string): void { openTalk(f, this.live.pages, page); }
  /** nothing is before the player: no other window, no menu, no building, no picture being taken */
  get free(): boolean { const st = useGameStore.getState(); return inPlay(st) && !st.photoMode; }
  /** the player is talking to somebody of it */
  get talking(): boolean {
    // (a page may be nobody's words; and one can talk to one's own people while it is on)
    return !!useRoad.getState().talk && (inTalk.with === null || [...this.folk].some((f) => f.id === inTalk.with));
  }
  /** they call it out, for whoever is near to read */
  say(f: Folk, words: string): void { callOut(capital(f.name), words); }
  tell(words: string, gold = false, mark?: MarkName): void { useGameStore.getState().notify(words, gold, mark); }

  // ---------- what changes hands ----------
  /** the player gets it; what there is no room for is lost, as everywhere */
  give(goods: Goods): void { useGameStore.getState().addItems(goods, 'grant'); audio.play('unlock', 0.4); }
  /** the player parts with it: never with more than they have */
  take(goods: Goods): Goods {
    const { inventory, addItems } = useGameStore.getState();
    const had = Object.fromEntries(Object.entries(goods).map(([id, n]) => [id, clamp(n ?? 0, 0, inventory[id as ItemId] ?? 0)]));
    addItems(theirs(had, -1), 'grant');
    return had;
  }
  has(goods: Goods): boolean { return useGameStore.getState().canAfford(goods); }

  // ---------- what is remembered ----------
  note(note: string, day?: number | null): void { useGameStore.getState().roadNote(note, day); }
  /** the days since then; Infinity: it never was */
  since(note: string): number { return this.now.day - (this.now.road.notes[note] ?? -Infinity); }

  // ---------- blows ----------
  /** What they took from the player and walk away with: whoever fights has it on them, what is seen no more is lost, and a
   *  save made meanwhile counts it so (director.ts). */
  taken: Goods | undefined;
  /** they take so much of the player's, or what there is of it; how much gold it was */
  rob(goods: Goods): number {
    const had = this.take(goods);
    this.taken = addGoods(this.taken ?? {}, had);
    return had.gold ?? 0;
  }
  /** ...all of it that is on its way off now: also what a foe had who has run out of the world since the last step */
  get out(): Goods {
    const { enemies } = useEnemyStore.getState();
    return [...this.foes.values()].filter((e) => e.mob.state !== 'dying' && !enemies.some(({ id }) => id === e.id))
      .reduce((all: Goods, { carried }) => addGoods(all, carried), { ...this.taken });
  }

  /** those people are foes from now on, where they stand and as they look: `strength` beside a common bandit's; `running`: they
   *  do not fight, they make off with what they have */
  fight(them: readonly Folk[], { strength = 1, running = false }: { strength?: number; running?: boolean } = {}): void {
    if (inTalk.with && them.some((f) => f.id === inTalk.with)) closeTalk();
    for (const f of them) {
      const arms = f.arms ?? { weapon: 'fists', shield: false };
      useEnemyStore.getState().spawn('bandit', f.x, f.z, false, undefined, false, false, strength, false, this.world);
      const foe = useEnemyStore.getState().enemies.at(-1)!;
      Object.assign(foe, { who: { name: f.name, look: f.look, arms }, ranged: arms.weapon === 'crossbow' });
      Object.assign(foe.mob, { yaw: f.yaw, alertT: 30, fleeing: running });
      foe.carried = this.taken; // (the first of them has it)
      this.taken = undefined;
      this.foes.set(foe.id, foe);
      this.folk.delete(f);
      this.leaving.delete(f);
    }
    removeFolk(them);
  }
  get fighting(): boolean { return this.foes.size > 0; }
  /** The player was knocked out: whoever was fighting them helps themselves, and gets away with what they had. (That is in
   *  the ledger already: combat/playerDamage.ts.) */
  playerFell(): void {
    for (const [id, e] of this.foes) if (e.mob.state === 'dying') this.foes.delete(id); // (felled a moment before)
    if (!this.fighting) return;
    this.live.fallen?.();
    for (const e of this.foes.values()) this.tellOf(e);
    this.foes.clear();
  }
  /** ...to so much, if there is so much; how much it was */
  helpThemselves(most: number): number {
    const { gold = 0 } = this.take({ gold: most });
    if (gold) useGameStore.getState().recordPlunder({ gold });
    return gold;
  }

  /** that was it: whoever is left goes their way */
  end(): void {
    if (this.over) return;
    this.over = true;
    for (const t of this.things) t.offers = undefined;
    for (const f of this.folk) {
      if (this.leaving.has(f)) continue;
      f.held = undefined;
      this.leave(f);
    }
  }

  // ---------- stepped by the director, four times a second ----------
  /** whether anything of it is left */
  step(): boolean {
    const gone = [...this.leaving].filter((f) => [f, ...this.drawnBy(f)].every((it) => away(it) > GONE_FROM && unseen(this.world, it)));
    for (const f of gone) { this.leaving.delete(f); this.folk.delete(f); this.drawnBy(f).forEach((t) => this.clear(t)); }
    removeFolk(gone);
    if (gone.length && !this.folk.size) this.lose();
    if (!this.counted && (this.folkNear(MET_WITHIN) || [...this.things].some((t) => t.offers && away(t) < MET_WITHIN))) {
      this.counted = true;
      useGameStore.getState().roadMet(this.meeting.id, this.meeting.tone === 'calm');
    }
    this.watchFoes();
    if (!this.over) {
      this.live.each?.();
      this.watchBlows();
      this.alone = this.talking || (this.fighting ? this.foeNear(GONE_FROM) : this.folkNear(NOBODY_BY)) ? 0 : this.alone + STEP;
      this.idle = this.talking || this.fighting ? 0 : this.idle + STEP;
      if (!this.fighting && (this.alone > PATIENCE || this.idle > LONGEST)) this.end();
    }
    if (!this.folk.size && !this.foes.size) this.over = true; // (whoever it was about has gone their way)
    // (what stands here stays for as long as anybody could see it go)
    return !this.over || this.folk.size > 0 || this.foes.size > 0 || [...this.things].some((t) => away(t) <= GONE_FROM || !unseen(this.world, t));
  }
  /** the cart that goes where they go */
  private drawnBy(f: Folk): Thing[] { return [...this.things].filter((t) => t.team?.of === f); }
  /** whether any of its people, friend or foe, is within so many metres of the player */
  folkNear(within: number): boolean {
    return [...this.folk].some((f) => away(f) < within) || this.foeNear(within);
  }
  private foeNear(within: number): boolean { return [...this.foes.values()].some((e) => away(e.mob) < within); }

  private watchBlows(): void {
    if (combatState.attackAt === this.attackSeen) return;
    this.attackSeen = combatState.attackAt;
    const at = (f: Folk) => {
      const far = away(f), { x, z, yaw } = playerState;
      return far < STRUCK_WITHIN && ((x - f.x) * Math.sin(yaw) + (z - f.z) * Math.cos(yaw)) / (far || 1) > LOOKING;
    };
    if ([...this.folk].some(at)) this.live.struck?.();
  }

  private fallen = { felled: 0, away: 0 };
  private watchFoes(): void {
    if (!this.foes.size) return;
    const { enemies, remove } = useEnemyStore.getState();
    for (const [id, last] of this.foes) {
      const e = enemies.find((x) => x.id === id), fell = (e ?? last).mob.state === 'dying';
      const outrun = this.alone > OUTRUN && unseen(this.world, last.mob);
      if (e && !fell && !outrun) { this.foes.set(id, e); continue; }
      if (e && outrun) remove(id);
      this.foes.delete(id);
      this.fallen[fell ? 'felled' : 'away']++;
      if (!fell) this.lost(last);
    }
    if (!this.foes.size) { const how = this.fallen; this.fallen = { felled: 0, away: 0 }; this.live.after?.(how); }
  }
  /** what those who are out of sight had of the player's is in the ledger */
  private lose(): void {
    if (this.taken) useGameStore.getState().recordPlunder(this.taken);
    this.taken = undefined;
  }
  private lost(e: EnemyData): void {
    gotAway(useGameStore.getState(), e.carried, e.who);
    this.tellOf(e);
  }
  private tellOf({ carried: { gold = 0, ...goods } = {}, who }: EnemyData): void {
    const what = [gold && `${gold} gold`, goodsNamed(goods)].filter(Boolean).join(' and ');
    if (what) this.tell(`${capital(who!.name)} got away with ${what}.`, false, 'coin');
  }

  /** all of it is gone at once: the player is somewhere else, or, `forgotten`, in another game */
  drop(forgotten = false): void {
    if (inTalk.with && [...this.folk].some((f) => f.id === inTalk.with)) useGameStore.getState().setPanel('none');
    removeFolk([...this.folk]);
    removeThings([...this.things]);
    const { enemies, remove } = useEnemyStore.getState();
    for (const [id, last] of this.foes) {
      const e = enemies.find((x) => x.id === id) ?? last;
      if (e.mob.state === 'dying') continue;
      if (!forgotten) this.lost(e);
      remove(id);
    }
    if (forgotten) this.taken = undefined;
    this.lose();
    this.foes.clear();
    this.over = true;
  }
}
