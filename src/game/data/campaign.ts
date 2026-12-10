// G-12a · Richard's challenges: the original game's voiced campaign, one script per challenge ground (OD-03 A: the
// campaign is the grounds' main mode, the minigames their Trials). Challenges I-III are scripted (G-13, G-14a and
// G-14b bring IV-VI). A script is steps; a step waits on its trigger (a place reached, a court member spoken to
// through DialoguePanel, the ground's drawbridge or portcullis worked, a piece built there, a piece set down in a
// marked place) with its objective in the HUD, then its lines are said in order on the voice channel, each subtitled
// with its manifest transcript. game/campaign.ts runs it.
//
// The lines are the manifest's (assetManifest.json's voices, owners G-12a and G-12b), which carry no speaker: each
// one's speaker is worked out from its words, its scene and its pitch. The lines that teach the 2000 game's interface
// are cut — moving by holding the mouse at a screen edge, the challenge arrow, the zoom button, the Play button, the
// Action button, clicking on a thing to work it, the Model Bucket, click-and-drag, the flashing target, the Turn
// Model button and the Toolbar, the Move button, the Control key, the shadow, models snapping together — and where a
// cut leaves a gap in the story, the step's objective carries it (no words are made up for a subtitle). CUT_LINES
// lists them, and why.
//
// Where things stand is in metres from the ground's origin (worlds.ts): Challenge I's bake holds the court
// as statues at the crossroads, the drawbridge and the portcullis of its castle — one baked mesh, so neither gate
// can move (FEATURE_PLAN.md, "Facts this plan rests on"); they are worked from the drawbridge's foot, heard and told.
// Challenge II's holds Richard's and Cedric's statues east of the road (Richard's at (49.5, -28), Cedric's at
// (61.5, -14.5)): the wall's site is west of Richard's and nearer the arrival (z -95), on the road up. Challenge III's
// holds a raised platform west of the road — a slab 25 m above the ground (its top at y 45; 44.6 on a tab on its
// castle side, to z -6), x -68 to -2 and z -26 to -14, with a crenellated wall along the west half of its edge that
// faces the arrival (z -92.5), Richard's statue in front of that, and Cedric's far off east. A destination's floor is
// the bake's top (templateGround.ts), so the player walks up onto it where it is open, and a cart pushed or hitched
// there stands on it (carts.ts).
import { BARK_VOICES, type BarkLine, type ChallengeLine } from '@/lib/audioCatalog';
import { WORLD_DESTINATION_BY_ID } from './worlds';

export type GateName = 'drawbridge' | 'portcullis';

export type CampaignTrigger =
  /** the player within `r` metres of (x, z), in metres from the ground's origin */
  | { reach: { x: number; z: number; r: number } }
  /** a court member spoken to (his dialogue opened) */
  | { talk: string }
  /** the ground's drawbridge or portcullis worked (E, at `CampaignScript.gates`) */
  | { act: GateName }
  /** G-12b · a `build` (a buildable's id) finished at the ground — within `site.r` of its site, if it has one, which
   *  the HUD marks; there it may be placed wherever the ground was claimed (buildSlice.ts's evalPlacement) */
  | { build: string; site?: CampaignSite }
  /** G-12b · a `place` (a buildable's id that pushes: Buildable.pushable) set down within `site.r` of its site, its
   *  base at least `floor` high (world metres: up on a raised piece of the bake, as nothing built at its foot is) */
  | { place: string; site: CampaignSite; floor: number };

/** a place a step marks for a piece, in metres from the ground's origin */
export interface CampaignSite { x: number; z: number; r: number }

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
  // G-12b
  c2s01t1a: 'Welcome back!',
  c2s01t1b: "King Leo has asked me to build extra defenses. I don't believe Cedric will be brave enough to show up again, but you are just in time to help.",
  c2s01t5a: 'Phew! Thank goodness for that!',
  c2s03t5a: null,
  c3s01t1a: 'From the noise of sawing in the forest, I think Cedric is up to something!',
  c3s01t1b: "Hmm! Maybe we'll need more than just walls to protect the castle!",
  c3s01t1c: 'Can you find a cannon for me?',
  c3s01t9a: 'There, that should keep Cedric and his gang away! Excellent!',
  c3s02t1a: 'Right! Now, the higher a cannon is, the further it can fire.',
  c3s02t1b: "So let's put it on the raised platform. I'll show you how first!",
  c3s03t1a: 'Now you need to put the cannon down on top of the platform. Ready? Go!',
  c3s03t5a: null,
  c3s03t5b: 'Haha, that\'ll keep Cedric at bay! Super work! You’ve finished the third challenge!',
  c3s03t5e: 'The castle and tower are like that, and that helps you build quickly when you\'re in a hurry! Talking of which, I can’t hear any sawing in the forest anymore. I wonder what Cedric was doing?',
};

/** the lines left out, and why: each teaches the 2000 game's interface (campaign.test.ts, campaign23.test.ts: none is
 *  ever played, and with these and G-09's lines each script uses every line of its challenge there is) */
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
  // G-12b · challenge 2
  c2s01t3a: 'the Play button (stopping it silenced Cedric)',
  c2s01t4a: 'the Play button',
  c2s01t5b: 'the Play button: with it stopped only the helper moves',
  c2s02t1a: 'the Model Bucket (its half that is story, the wall to be built, is the objective\'s)',
  c2s02t2a: 'the Model Bucket',
  c2s02t3a: "the Model Bucket's contents",
  c2s03t1a: 'click-and-drag',
  c2s03t1b: 'click-and-drag',
  c2s03t2a: 'the flashing target',
  c2s03t3a: 'click-and-drag and the flashing target',
  c2s03t4a: 'the flashing target (the remake marks the site, and the wall counts anywhere on it)',
  c2s04t1a: 'the Turn Model lesson it opens (with a magic trick to show it)',
  c2s04t2a: 'the magic trick of the Turn Model lesson',
  c2s04t3a: 'the Turn Model button',
  c2s04t4a: 'the wordless 4.3 s chime played as the wall was turned (the Turn Model lesson)',
  c2s04t4b: 'the Toolbar',
  c2s04t5a: 'the Toolbar',
  c2s04t6a: 'the Move button lesson (moving the wall onto a new target)',
  c2s04t7a: 'the Move button',
  c2s04t8a: 'the Move button',
  c2s04t9a: 'the closing recap of the interface lessons: the Play button, the Model Bucket, moving and turning models (the challenge done is said by the HUD)',
  // G-12b · challenge 3
  c3s01t2a: 'the Model Bucket',
  c3s01t3a: 'the Model Bucket opened (with that cut, it would answer nothing)',
  c3s01t3b: "the Model Bucket's sections",
  c3s01t4a: "the Model Bucket's sections",
  c3s01t5a: "the Model Bucket's contents, and bringing a model in from it",
  c3s01t5b: 'click-and-drag',
  c3s01t6a: 'click-and-drag and the flashing target',
  c3s01t8a: 'a drag that missed the flashing target',
  c3s01t8b: 'the flashing target',
  c3s02t2a: 'the Control key that moves a model up and down',
  c3s02t2b: 'the keyboard picture of the Control key',
  c3s02t3a: 'the Control key',
  c3s02t4a: 'the wordless 4.3 s chime played as the cannon was raised (the Control key lesson)',
  c3s02t4b: "the shadow under a held model",
  c3s02t4c: "the shadow under a held model",
  c3s03t3a: 'the Control key',
  c3s03t4a: 'the Control key',
  c3s03t4b: 'a try again after a missed Control key (with that cut, it would answer nothing)',
  c3s03t5c: 'the closing recap of the interface lessons: moving models every way, the Model Bucket',
  c3s03t5d: 'models snapping together',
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
  'challenge-2': {
    name: 'Challenge II',
    // Richard 8 m in front of his statue, toward the arrival, facing the road the player comes up
    cast: { richard: { x: 49.5, z: -36, yaw: 0 } },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c2s01t1a', 'c2s01t1b'] },
      // G-09's line, Cedric's taunt as his raid comes: left out if already heard this session
      { objective: 'Cedric the Bull has turned up after all', speaker: CEDRIC, lines: ['c2s01t2a'] },
      { objective: 'Cedric has had his say', speaker: RICHARD, lines: ['c2s01t5a'] },
      // G-09's line, Cedric's jeer as the player builds under his raid
      {
        objective: 'Go up to Richard, by his statue east of the road, where the new wall is to stand',
        trigger: { reach: { x: 42, z: -46, r: 12 } }, speaker: CEDRIC, lines: ['c2s02t4a'],
      },
      {
        objective: 'Raise a Challenge Wall on the marked site (claim the ground 🚩, then build: B)',
        trigger: { build: 'c2_wall', site: { x: 40, z: -48, r: 4 } }, speaker: RICHARD, lines: ['c2s03t5a'],
      },
    ],
  },
  'challenge-3': {
    name: 'Challenge III',
    // Richard at the foot of the raised platform's open east end, facing the road the player comes up
    cast: { richard: { x: -6, z: -33, yaw: 0 } },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c3s01t1a', 'c3s01t1b', 'c3s01t1c'] },
      {
        objective: 'Build Richard a Field Cannon (claim the ground 🚩, then build: B)',
        trigger: { build: 'c3_cannon' }, speaker: RICHARD, lines: ['c3s01t9a'],
      },
      {
        objective: 'The higher a cannon stands, the further it fires: Richard wants it up on the raised platform',
        speaker: RICHARD, lines: ['c3s02t1a', 'c3s02t1b', 'c3s03t1a'],
      },
      {
        objective: 'Push the cannon (E) up onto the raised platform by Richard — it is open at its east end — and set it down (E) on the marked spot',
        trigger: { place: 'c3_cannon', site: { x: -32, z: -19, r: 4 }, floor: 44 }, speaker: RICHARD,
        lines: ['c3s03t5a', 'c3s03t5b', 'c3s03t5e'],
      },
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
 *  scripted yet (IV-VI until G-13 on), been to */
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
