// Whom one meets on the open road, and what comes of it: the words the parts of this folder share.
//
//   ways.ts      where people walk: the road at home, from place to place in the other worlds
//   spots.ts     where there is room for something, out of the player's sight
//   onTheRoad.ts whoever is there now, and what stands beside the road
//   folk.ts      how they walk, stand and wave
//   keepers/     who is always there, in the places the game has laid itself
//   passers.ts   the ordinary travelers, who are always about, and what they have to tell (news.ts)
//   deck/        the meetings: what each is, who is in it, all that is said
//   picker.ts    which of them it is to be, and when
//   scene.ts     one meeting while it is on: its people, its things, and what a deed does
//   director.ts  all of it, step by step (components/encounters/Roads.tsx draws it)
//   talk.ts      the words between the player and somebody there, or one of their own people (../villageTalk.ts); their window
//                is components/encounters/Meeting.tsx
import type { MarkName } from '@/lib/marks';
import type { SetDown } from '../data/dressing';
import type { TeamHooves } from '../data/merchantTeam';
import type { Arms } from '../combat/fightClips';
import type { Watch } from '../facing';
import type { FigureLook, ItemId, RoadMemory } from '../types';
import type { Hideout } from '../types/world';
import type { NavAgent } from '../navgrid';
import type { OnFoot } from '../walking';
import type { Scene } from './scene';

export interface Spot { x: number; z: number }
/** ...to walk to; or, if it has a height, to go straight to through whatever is there: the way into a building */
export interface Step extends Spot { y?: number }

/** where something may happen: a spot on or beside a way, the direction the way has there, and how it goes on both ways */
export interface Berth extends Spot {
  /** along the way, one metre */
  along: Spot;
  onward: Spot[];
  back: Spot[];
}

export type Goods = Partial<Record<ItemId, number>>;

/** what somebody on the road is at (folk.ts: stand, go, comeUp) */
export type Doing =
  /** stands, and does `clip` all the while; turns to the player when they come near, unless `heedless` */
  | { do: 'stand'; clip?: string; heedless?: boolean }
  /** goes from spot to spot at so many metres a second, and then `then`; `left`: seconds they give this stretch yet */
  | { do: 'go'; to: Step[]; pace: number; left: number; then?: () => void }
  /** goes up to the player until they are `reach` apart, and then `then`; with no seconds `left`, `tired` */
  | { do: 'come'; pace: number; reach: number; left: number; then: () => void; tired: () => void }
  /** keeps behind the player, whom they have to follow: `pace`, how fast they go just now, and `to`, where they saw him last */
  | { do: 'follow'; pace: number; to?: Spot };

/** Somebody on the road. Where they are and how they are turned changes in place on every frame; that they are there at all
 *  is in the list (folk.ts). */
export interface Folk extends NavAgent, Watch, OnFoot {
  id: string;
  /** what they are called in the prompt and over the window: "the peddler", "Hob" */
  name: string;
  /** what they are, under it */
  what: string;
  look: FigureLook;
  arms?: Arms;
  /** whose arms are on their shield, if they are not the lion's */
  crest?: 'bull';
  /** what they work with, in their right hand */
  tool?: 'pickaxe';
  /** both arms up before them, both hands bound, or sitting on a bench */
  held?: 'handsUp' | 'bound' | 'seated';
  /** how high what they sit on is over the ground (metres), if it is not a bench of the road's */
  seat?: number;
  /** a cup in their right hand */
  cup?: boolean;
  region: string | null;
  /** the way they look when nobody is by */
  post: number;
  /** how high they stand in a building, where nobody walks (absent: on what is under them) */
  y?: number;
  doing: Doing;
  /** a gesture made once, and how many seconds are left of it */
  gesture?: { clip: string; left: number; n: number; from?: number; timeScale?: number };
  /** what the prompt offers (nothing: they have nothing to say), and what comes of it */
  offers?: { label: string; take: () => void };
  /** how fast they go in this frame (metres a second), for their steps */
  going: number;
}

/** Something that stands there: a list of things as anywhere (data/dressing.ts), with a fire, or a cart and its team */
export interface Thing extends Spot {
  id: string;
  region: string | null;
  yaw: number;
  of: SetDown[];
  /** a fire burns there */
  fire?: boolean;
  /** a cart with its two horses, drawn after somebody */
  team?: { of: Folk; hooves: TeamHooves };
  offers?: { label: string; take: () => void };
}

/** All that decides what may happen on the road, as it stands now. */
export interface Now {
  world: string | null;
  day: number;
  night: number;
  rain: number;
  gold: number;
  goods: Goods;
  /** 0, a peasant, to 5 (data/ranks.ts) */
  rank: number;
  /** the name of that rank, and the player's own */
  title: string;
  name: string;
  /** sworn to the Bull */
  outlawed: boolean;
  /** how strong the outlaw bands are, all of them together */
  pressure: number;
  hideouts: readonly Hideout[];
  /** the quests that are done: some people are seen only after one */
  quests: readonly string[];
  /** there is a bed at home for one more */
  room: boolean;
  road: RoadMemory;
}

export interface Choice {
  words: string;
  mark: MarkName;
  /** what it does; the page it leads to, or nothing: the talk is over. Without a deed it is a leave taken. */
  does?: () => string | undefined | void;
}

/** what is said, and what one can answer: three things at the most */
export interface Page {
  words: string;
  choices: Choice[];
  /** leave taken, also by closing the window without an answer: always the gentlest thing one can do */
  leave?: () => void;
}

/** what the window shows: nothing else goes into it */
export interface Talk {
  /** the title of the window */
  where: string;
  who: { name: string; what: string; look: FigureLook } | null;
  words: string;
  choices: { words: string; mark: MarkName; act: () => void }[];
  leave: () => void;
}

/** A meeting on the road: one of the deck (deck/index.ts). */
export interface Meeting {
  /** its name in the player's save (RoadMemory.met) */
  id: string;
  /** whether it comes to blows: robbers have their own chances (picker.ts) */
  tone: 'calm' | 'tense';
  /** the days until it may come again */
  rest: number;
  /** how likely it is as things stand, beside the others: 0 never, 1 like most */
  chance: (now: Now) => number;
  /** it needs level ground: something stands there */
  level?: boolean;
  /** it needs room beside the way, for what reaches so many metres around it and would block the road (`s.room()`) */
  room?: number;
  /** sets it up at the scene's berth */
  begin: (s: Scene) => Live;
}

/** a meeting that is on: what is said in it, and what else happens */
export interface Live {
  pages: Record<string, () => Page>;
  /** four times a second */
  each?: () => void;
  /** the player struck or shot with one of its people before them */
  struck?: () => void;
  /** the player was knocked out in a fight with them */
  fallen?: () => void;
  /** the fight is over: so many of them fell, so many got away */
  after?: (how: { felled: number; away: number }) => void;
}
