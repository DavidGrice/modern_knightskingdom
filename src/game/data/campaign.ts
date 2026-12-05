// G-12a · Richard's challenges: the original game's voiced campaign, one script per challenge ground (OD-03 A: the
// campaign is the grounds' main mode, the minigames their Trials). Only Challenge I is scripted (G-12b, G-13, G-14a
// and G-14b bring II-VI). A script is steps; a step waits on its trigger (a place reached, a court member spoken to
// through DialoguePanel, the ground's drawbridge or portcullis worked) with its objective in the HUD, then its lines
// are said in order on the voice channel, each subtitled with its manifest transcript. game/campaign.ts runs it.
//
// The lines are the manifest's (assetManifest.json's voices, owner G-12a), which carry no speaker: each one's speaker
// is worked out from its words and its scene. The lines that teach the 2000 game's interface are cut — moving by
// holding the mouse at a screen edge, the challenge arrow, the zoom button, the Play button, the Action button,
// clicking on a thing to work it — and where a cut leaves a gap in the story, the step's objective carries it (no
// words are made up for a subtitle). CUT_LINES lists them, and why.
//
// Where things stand is in metres from the ground's origin (worlds.ts): Challenge I's bake holds the court
// as statues at the crossroads, the drawbridge and the portcullis of its castle — one baked mesh, so neither gate
// can move (FEATURE_PLAN.md, "Facts this plan rests on"); they are worked from the drawbridge's foot, heard and told.
import { BARK_VOICES, type BarkLine, type ChallengeLine } from '@/lib/audioCatalog';
import { WORLD_DESTINATION_BY_ID } from './worlds';

export type GateName = 'drawbridge' | 'portcullis';

export type CampaignTrigger =
  /** the player within `r` metres of (x, z), in metres from the ground's origin */
  | { reach: { x: number; z: number; r: number } }
  /** a court member spoken to (his dialogue opened) */
  | { talk: string }
  /** the ground's drawbridge or portcullis worked (E, at `CampaignScript.gates`) */
  | { act: GateName };

export interface CampaignStep {
  /** what the player is asked to do: in the HUD while the step waits, and while its lines are said */
  objective: string;
  /** awaited before the lines; absent, they follow the step before at once */
  trigger?: CampaignTrigger;
  /** who says the lines, as the subtitles show it */
  speaker: string;
  /** said in order, each once the voice channel is quiet */
  lines: readonly ChallengeLine[];
}

/** where a member of the cast stands while the ground's challenge runs (data/cast/presence.ts), in metres from its origin */
export interface CampaignStand { x: number; z: number; yaw: number }

export interface CampaignScript {
  /** the challenge's name, as the HUD and the travel map say it */
  name: string;
  steps: readonly CampaignStep[];
  /** the cast who stand at the ground while it runs: each is still one instance, moved there */
  cast: Readonly<Record<string, CampaignStand>>;
  /** where the ground's gates are worked from, and from how far */
  gates?: { x: number; z: number; r: number };
}

export const RICHARD = 'Richard the Strong';
const CEDRIC = 'Cedric the Bull';
const LEO = 'King Leo';
const QUEEN = 'Queen Leonora';

/** each campaign line's words: its manifest transcript with its runs of white space (line ends too) made one space and
 *  its ends trimmed — null for a line with none (c1s03t2c), which shows no subtitle (campaign.test.ts) */
export const CAMPAIGN_TEXT: Readonly<Record<string, string | null>> = {
  c1s01t1a: "Greetings! I am Richard the Strong, and I welcome you to LEGO Creator Knights' Kingdom.",
  c1s01t1b: "To unlock the power of the Kingdom and become a soldier in Leo's court, you must complete the first four challenges.",
  c1s01t2a: 'Don’t worry. I’ll be here to help you throughout.',
  c1s01t2c: 'I’ll introduce you to some friends and foes along the way!',
  c1s01t4a: 'Did you keep up alright? Good! Right! I want to introduce you to the evil Cedric the Bull.',
  c1s01t4b: "He's right at the end of this line.",
  c1s02t1b: 'That’s it. I see you are getting the hang of things!',
  c1s03t2b: "That's better! The truth is, unless they find a good castle builder soon, I'll be King myself tomorrow!",
  c1s03t2c: null,
  c1s04t1a: "Ignore Cedric! Let me see Richard's new recruit!",
  c1s04t2a: 'I am King Leo. Do do you like my castle? Richard tells me you want to become a knight.',
  c1s04t2b: 'My land is a wonderful place, but for Cedric and his gang. He’s always trying to get his hands on my Kingdom... and his bottom on my throne!',
  c1s04t2c: 'For now though, Cedric still lives in the woods!',
  c1s04t3a: "Hello we've not seen you before! Come and meet me.",
  c1s04t4a: "You've met my husband. He can be a bit pompous you know! A fine king though!",
  c1s04t4b: 'I am Queen Leonora and I advise Leo on tactics.',
  c1s04t4c: 'Have you met my daughter Princess Storm? Maybe later. Few can match her skills with a sword.',
  c1s04t5a: 'OK Back to me again now! Let me introduce you to John of Mayne.',
  c1s04t6a: 'John is my right hand man, a bit shy but a fine and gallant knight! Right then, that’s the introductions done!',
  c1s04t7b: 'Let’s go and see what’s happening at the castle!',
  c1s05t2a: 'Now we need to open the drawbridge to get into the castle.',
  c1s05t4a: 'Ah, there you are! How did I get in?',
  c1s05t4b: 'Erm, I used the back door! You’ll need to use this the big gate, we call it a Portcullis!',
  c1s05t6a: 'Well done! At this rate you’ll soon be a Knight of the realm!',
};

/** the challenge-1 lines left out, and why: each teaches the 2000 game's interface (campaign.test.ts: none is ever
 *  played, and with these and G-09's three the script uses every challenge-1 line there is) */
export const CUT_LINES: Readonly<Record<string, string>> = {
  c1s01t2b: 'the challenge arrow that showed which buttons to press',
  c1s01t3a: 'moving forward by holding the mouse at the top edge of the screen',
  c1s02t1a: 'moving right by holding the mouse at the right edge of the screen',
  c1s03t2a: 'the zoom button (the step asks the player to walk up close to Cedric instead)',
  c1s04t1b: 'moving left by holding the mouse at the left edge of the screen',
  c1s04t3b: 'moving left by holding the mouse at the left edge of the screen',
  c1s04t5b: 'moving left by holding the mouse at the left edge of the screen',
  c1s04t6b: 'the Play button that set models moving',
  c1s04t6c: 'the Play button',
  c1s04t7a: "the Play button's green light (its other half, the court going about its business, is the next objective's)",
  c1s05t1a: 'moving forward by holding the mouse at the top edge of the screen',
  c1s05t2b: 'the Action button',
  c1s05t2c: 'the Action button pressed (with that cut, it would answer nothing)',
  c1s05t3a: 'clicking on the drawbridge to work it (the remake works it with E, and its prompt says so)',
  c1s05t5a: 'clicking on the portcullis to work it',
  c1s05t6b: 'the closing recap of the interface lessons: screen edges, zoom, the Action and Play buttons',
};

/** the challenge's scripts by ground */
export const CAMPAIGN: Readonly<Record<string, CampaignScript>> = {
  'challenge-1': {
    name: 'Challenge I',
    // the court in front of its own statues at the crossroads (each 8 m south of his statue, facing the road the
    // player comes up), and Richard waiting on the road beside them
    cast: {
      king: { x: 18.6, z: -22, yaw: 0 },
      queen: { x: 7.8, z: -22, yaw: 0 },
      john: { x: -3.7, z: -22, yaw: 0 },
      richard: { x: -14, z: -26, yaw: 0 },
    },
    // the drawbridge's foot: past it the ground under the player is taken from the lance above the gate
    gates: { x: 0, z: 52, r: 8 },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c1s01t1a', 'c1s01t1b', 'c1s01t2a', 'c1s01t2c'] },
      {
        objective: 'Go up the road to the crossroads, where Richard and the court wait',
        trigger: { reach: { x: 0, z: -30, r: 14 } }, speaker: RICHARD, lines: ['c1s01t4a', 'c1s01t4b'],
      },
      {
        objective: 'Go to the end of the line to meet Cedric the Bull',
        trigger: { reach: { x: 30.3, z: -27, r: 7 } }, speaker: RICHARD, lines: ['c1s02t1b'],
      },
      // G-09's lines, Cedric's introduction at his camp: each left out if already heard this session
      { objective: 'Hear what Cedric the Bull has to say', speaker: CEDRIC, lines: ['c1s03t1a', 'c1s03t1b', 'c1s03t1c'] },
      {
        objective: 'Step in close: Cedric wants a word in your ear',
        trigger: { reach: { x: 30.3, z: -20.5, r: 2.5 } }, speaker: CEDRIC, lines: ['c1s03t2b', 'c1s03t2c'],
      },
      { objective: 'King Leo calls for you', speaker: LEO, lines: ['c1s04t1a'] },
      { objective: 'Speak with King Leo', trigger: { talk: 'king' }, speaker: LEO, lines: ['c1s04t2a', 'c1s04t2b', 'c1s04t2c'] },
      { objective: 'Queen Leonora calls for you', speaker: QUEEN, lines: ['c1s04t3a'] },
      { objective: 'Speak with Queen Leonora', trigger: { talk: 'queen' }, speaker: QUEEN, lines: ['c1s04t4a', 'c1s04t4b', 'c1s04t4c'] },
      { objective: 'Richard has one more of the court to present', speaker: RICHARD, lines: ['c1s04t5a'] },
      { objective: 'Speak with John of Mayne', trigger: { talk: 'john' }, speaker: RICHARD, lines: ['c1s04t6a'] },
      { objective: 'King Leo is off to run the Kingdom, and Cedric is off who knows where', speaker: RICHARD, lines: ['c1s04t7b'] },
      {
        objective: 'Walk up the road to the castle’s drawbridge',
        trigger: { reach: { x: 0, z: 46, r: 10 } }, speaker: RICHARD, lines: ['c1s05t2a'],
      },
      { objective: 'Open the drawbridge', trigger: { act: 'drawbridge' }, speaker: RICHARD, lines: ['c1s05t4a', 'c1s05t4b'] },
      { objective: 'Raise the portcullis', trigger: { act: 'portcullis' }, speaker: RICHARD, lines: ['c1s05t6a'] },
    ],
  },
};

/** one thing to do in a script, in order: a step's wait on its trigger, or one of its lines */
export type Beat =
  | { step: number; wait: CampaignTrigger }
  | { step: number; line: ChallengeLine };

/** a script as the beats it is done in — a step's trigger (if it has one), then each of its lines. A ground's saved
 *  progress (`campaign`) is the number of its beats done: a save made mid-scene resumes at the line it was saying. */
export function beatsOf(script: CampaignScript): Beat[] {
  return script.steps.flatMap((s, step): Beat[] => [
    ...(s.trigger ? [{ step, wait: s.trigger }] : []),
    ...s.lines.map((line) => ({ step, line })),
  ]);
}

export const CAMPAIGN_BEATS: Readonly<Record<string, Beat[]>> = Object.fromEntries(
  Object.entries(CAMPAIGN).map(([id, s]) => [id, beatsOf(s)]),
);

/** G-09's lines a script may say (audioCatalog's BARK_VOICES): left out of the campaign once heard this session
 *  (barks.ts's record), and subtitled as barks.ts's BARK_LINES have it */
export function isBarkLine(line: string): line is BarkLine {
  return (BARK_VOICES as readonly string[]).includes(line);
}

/** the speaker and words of every campaign line with words — what the subtitles show (game/subtitles.ts) */
export function campaignSubtitles(): [string, { speaker: string; text: string }][] {
  return Object.values(CAMPAIGN).flatMap((s) => s.steps.flatMap((step) => step.lines
    .filter((l) => !isBarkLine(l) && CAMPAIGN_TEXT[l])
    .map((l): [string, { speaker: string; text: string }] => [l, { speaker: step.speaker, text: CAMPAIGN_TEXT[l]! }])));
}

/** whether a ground's challenge is done: every beat of its script, or no script at all */
export function campaignDone(ground: string, campaign: Readonly<Record<string, number>>): boolean {
  const beats = CAMPAIGN_BEATS[ground];
  return !beats || (campaign[ground] ?? 0) >= beats.length;
}

/** whether the ground's challenge is under way now: the player stands on a scripted ground whose challenge is not
 *  done. What stands the cast there (data/cast/presence.ts) — so leaving, or loading a save (which loads at home),
 *  sends the court back to its own places at once, and finishing does too. */
export function campaignRunning(destination: string | null, campaign: Readonly<Record<string, number>>): boolean {
  return !!destination && !!CAMPAIGN[destination] && !campaignDone(destination, campaign);
}

/** whether a ground is passed, for the ground that requires it: its challenge done — or, while it has no challenge
 *  scripted yet (II-VI until G-12b on), been to */
export function groundPassed(id: string, visitedWorlds: readonly string[], campaign: Readonly<Record<string, number>>): boolean {
  return CAMPAIGN[id] ? campaignDone(id, campaign) : visitedWorlds.includes(id);
}

/** whether the player may travel to a destination (worlds.ts's `requires`): always to one that requires nothing;
 *  otherwise once the ground it requires is passed — and, the grandfather rule, whenever he has been there before or
 *  has progress there, so a save from before the lock that has been to Challenge Ground IV can go on going there */
export function destinationOpen(id: string, visitedWorlds: readonly string[], campaign: Readonly<Record<string, number>>): boolean {
  const needs = WORLD_DESTINATION_BY_ID[id]?.requires;
  return !needs || visitedWorlds.includes(id) || campaign[id] !== undefined || groundPassed(needs, visitedWorlds, campaign);
}

/** what opens a locked destination, said to the player (the travel map's card, a refused travel) */
export function lockReason(id: string): string {
  const needs = WORLD_DESTINATION_BY_ID[id]?.requires;
  if (!needs) return '';
  const ground = WORLD_DESTINATION_BY_ID[needs].name;
  return CAMPAIGN[needs] ? `Opens once you finish Richard's ${CAMPAIGN[needs].name} at ${ground}.` : `Opens once you have been to ${ground}.`;
}
