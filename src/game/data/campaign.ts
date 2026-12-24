// G-12a · Richard's challenges: the original game's voiced campaign, one script per challenge ground (OD-03 A: the
// campaign is the grounds' main mode, the minigames their Trials): all six of them, the last ending in a Knighthood. A
// script is steps; a step waits on its trigger (a place reached, a court member spoken to through
// DialoguePanel, the ground's drawbridge or portcullis worked, a piece built there, a piece set down in a marked place,
// an engine manned or fired, Cedric's tower brought down, a piece of Richard's jail set, the jail painted, Cedric locked
// up in it) with its objective in the HUD, then its lines are said in order on the voice channel, each subtitled with
// its manifest transcript. game/campaign.ts runs it.
//
// The lines are the manifest's (assetManifest.json's voices, owners G-12a, G-12b, G-13, G-14a and G-14b), which carry no
// speaker: each one's speaker is worked out from its words, its scene and its pitch. The lines that teach the 2000 game's
// interface are cut — moving by holding the mouse at a screen edge, the challenge arrow, the zoom button, the Play
// button, the Action button, clicking on a thing to work it, the Model Bucket, click-and-drag, the flashing target, the
// Turn Model button and the Toolbar, the Move button, the Control key, the shadow, models snapping together, the view
// ball and the Target button, saving with the Floppy Disk, clicking Richard's picture for help, the workshop's hammer and
// broom buttons, the Brick Bucket and its buttons, the Shift key, copying a brick, the paint and Door buttons — and where
// a cut leaves a gap in the story, the step's objective carries it (no words are made up for a subtitle). CUT_LINES
// lists them, and why.
//
// Where things stand is in metres from the ground's origin (worlds.ts), x growing to the east and z to the south; the
// player comes up from the north. Challenge I's bake holds the court
// as statues at the crossroads, the drawbridge and the portcullis of its castle — one baked mesh, so neither gate
// can move (FEATURE_PLAN.md, "Facts this plan rests on"); they are worked from the drawbridge's foot, heard and told.
// Challenge II's holds Richard's and Cedric's statues west of the road (Richard's at (-49.5, -28), Cedric's at
// (-61.5, -14.5)): the wall's site is east of Richard's and nearer the arrival (z -95), on the road up. Challenge III's
// holds a raised platform east of the road — a slab 25 m above the ground (its top at y 45; 44.6 on a tab on its
// castle side, to z -6), x 2 to 68 and z -26 to -14, with a crenellated wall along the east half of its edge that
// faces the arrival (z -92.5), Richard's statue in front of that, and Cedric's far off west. A destination's floor is
// the bake's top (game/ground.ts), so the player walks up onto it where it is open, and a cart pushed or hitched
// there stands on it (carts.ts).
// Challenge IV's is the castle at its south end, a wall (mc006) and a tower (mc001) across the road east of x -21 at z
// -27 to 4 with the original's cannon up on the tower, and at the arrival (0, -117.5) — x -26 to -6, z -145 to -82 —
// Cedric's Siege Ram Tower (oc6096-1) at the bake's own scale, some 75 m tall, with Cedric's statue; its catapult
// (oc6032) and three soldiers stand off the board's north and east edges. The ground the player walks is the board, y
// 20, x -54 to 22 along the road. None of it can move: the challenge's engines and tower are its own (below).
// Challenge V's is the castle and its road on a board 20 m up and 50 m west of the arrival (0, -130), which is on the
// meadow at y 0; Richard's and Cedric's statues and some trees hang at the board's height east of it — and, 35 to 90 m
// east of the arrival, the original's jail twice, 26 m wide, 20 m up: finished, and beside it as its challenge began,
// the walls without a back or a front. So the jail the player builds is the challenge's own (data/jailSet.ts), begun as
// that one is, at a spot on the meadow ahead of the arrival.
// Challenge VI's is the castle and its road again, on a board 20 m up from 50 m west of the arrival (0, -117.5), which is
// on a meadow at y 0 (x -46 to 150, the length of the ground); some trees and Richard's statue hang at the board's height
// east of it, and there is no jail in it: the one the player raises is the only one. So the challenge is on the meadow
// ahead of the arrival, and the jail's door has room before it whichever way he turns it (campaignMarch.ts).
import { BARK_VOICES, type BarkLine, type ChallengeLine } from '@/lib/audioCatalog';
import { NORTH } from '../facing';
import { WORLD_DESTINATION_BY_ID } from './worlds';
import { JAIL_SET } from './jailSet';

/** G-14b · the jail the player builds for himself, once Richard's Challenge VI has given it to him, and the unlock that
 *  gives it (SaveGame.unlocks, Buildable.requiresUnlock) */
export const PLAYER_JAIL = 'c6_jail';
export const JAIL_UNLOCK = 'richards_jail';

export type GateName = 'drawbridge' | 'portcullis';

export type CampaignTrigger =
  /** the player within `r` metres of (x, z), in metres from the ground's origin */
  | { reach: { x: number; z: number; r: number } }
  /** a court member spoken to (his dialogue opened) */
  | { talk: string }
  /** the ground's drawbridge or portcullis worked (E, at `CampaignScript.gates`) */
  | { act: GateName }
  /** G-12b · a `build` (a buildable's id) finished at the ground — within `site.r` of its site, if it has one, which
   *  the HUD marks; there it may be placed wherever the ground was claimed (buildSlice.ts's evalPlacement).
   *  G-14b · `given`: raised on its site it costs the player nothing, the materials Richard's (buildSlice's placeBuilding) */
  | { build: string; site?: CampaignSite; given?: boolean }
  /** G-12b · a `place` (a buildable's id that pushes: Buildable.pushable) set down within `site.r` of its site, its
   *  base at least `floor` high (world metres: up on a raised piece of the bake, as nothing built at its foot is) */
  | { place: string; site: CampaignSite; floor: number }
  /** G-13 · an engine of the ground's of this type (a buildable's id) manned (E: crew.ts's manEngine) */
  | { man: string }
  /** G-13 · a shot loosed from an engine of this type the player mans at the ground (crew.ts's `loosed`) */
  | { fire: string }
  /** G-13 · the challenge's tower (`CampaignScript.tower`) brought down (campaignSiege.ts) */
  | { down: 'tower' }
  /** G-14a · the next piece of the challenge's set (`CampaignScript.set`) put in its place (E, at its `bench`): one of
   *  this module's (its asset) */
  | { set: string }
  /** G-14b · the jail's door, its window and its battlements all painted (SaveGame.jailPaint), at the challenge's bench:
   *  the bench is not worked before this step, so each has been painted since it began — in any order, and in any
   *  colour, the one it had included */
  | { paint: true }
  /** G-14b · Cedric marched into the jail the player raised, and its door shut on him (campaignMarch.ts) */
  | { jailed: true };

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
  /** G-13 · Richard's soldiers (`CampaignScript.column`) march out as this step's trigger is met */
  march?: boolean;
  /** G-14a · the challenge's set is shown finished while this step's lines are said */
  shown?: boolean;
  /** G-14a · Richard puts his battlements on the set as this step's lines are said */
  crown?: boolean;
  /** G-14a · Cedric turns up (`CampaignScript.cedric`) as this step's trigger is met, and stays to the end */
  heckled?: boolean;
  /** G-14b · its lines are the story's here, though they are G-09's: said whether or not this session has heard them, and
   *  'mute barks' leaves them be */
  anyway?: boolean;
  /** G-14b · what the player is given as the challenge comes to this step: an unlock (a Build Bar piece's) */
  gives?: string;
}

/** where a member of the cast stands while the ground's challenge runs (data/cast/presence.ts), in metres from its origin,
 *  and the way he looks (game/facing.ts: the player comes up from the north) */
export interface CampaignStand { x: number; z: number; yaw: number }

/** G-13 · an engine the challenge stands at its ground for the player to man (a fixture: catalog.ts), in metres from
 *  its origin, at a quarter turn (`rot`, 0 pointing +z) */
export interface CampaignEngine { type: string; x: number; z: number; rot: 0 | 1 | 2 | 3 }

/** G-13 · the tower the player brings down (campaignSiege.ts): a piece's model (`type`, drawn at its catalogue size),
 *  rolling to and fro between two points (metres from the ground's origin) at `speed` m/s, with `hp` hit points */
export interface CampaignTower { type: string; from: { x: number; z: number }; to: { x: number; z: number }; speed: number; hp: number }

/** G-13 · a file of soldiers marching (campaignSiege.ts's columnAt): `count` of them, `spacing` metres apart, from `from`
 *  to `to` (metres from the ground's origin) at `speed` m/s, the first leading */
export interface CampaignColumn { from: { x: number; z: number }; to: { x: number; z: number }; count: number; spacing: number; speed: number }

export interface CampaignScript {
  /** the challenge's name, as the HUD and the travel map say it */
  name: string;
  steps: readonly CampaignStep[];
  /** the cast who stand at the ground while it runs: each is still one instance, moved there */
  cast: Readonly<Record<string, CampaignStand>>;
  /** where the ground's gates are worked from, and from how far */
  gates?: { x: number; z: number; r: number };
  /** G-13 · the engines it stands there, while it runs (and leaves standing) — and G-14a's workbench and jail */
  engines?: readonly CampaignEngine[];
  /** G-13 · the tower it has the player bring down */
  tower?: CampaignTower;
  /** G-13 · the soldiers who march on a step's trigger (`CampaignStep.march`) */
  column?: CampaignColumn;
  /** G-14a · the set the player builds there (lib/setBuild.ts's SET_PLANS), a piece to each `set` trigger in the plan's
   *  order — so how many are laid is how far the challenge is, saved with it and nothing to do with the home bench —
   *  and his once the challenge is done (builtSets) */
  set?: string;
  /** G-14a · where its pieces are laid from, and from how far: round the jail, the workbench beside it */
  bench?: { x: number; z: number; r: number };
  /** G-14a · where Cedric stands once he turns up (`CampaignStep.heckled`) */
  cedric?: CampaignStand;
  /** G-14b · where the finished jail stands to be painted, by the workbench, until the player has raised his own — drawn
   *  by the challenge (combat/CampaignMarch.tsx), no piece of the ground's */
  model?: CampaignStand;
  /** G-14b · the title King Leo bestows once it is done (progressionSlice's bestowTitle) */
  title?: string;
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
  // G-13
  c4s01t1a: 'Goodness me! So that was what Cedric was up to, he’s built an attack tower. He still thinks he can take the castle!',
  c4s01t1b: 'Hey! I think a well aimed cannon shot should send him running.',
  c4s01t3a: 'Super! Now our cannon can be fired!',
  c4s02t1b: null,
  c4s02t2a: 'Haha! Congratulations, a first class shot! That’ll put an end to Cedric’s latest plans!',
  c4s03t6a: "Can you see the giant catapult. This is called a ‘mobile trebuchet’, but that’s so difficult to say that I’ll just call it a catapult! Use what we've learned in all the challenges so far to move to the catapult.",
  c4s03t6b: 'Can you fire it?',
  c4s03t9a: 'Wow! How about that! All the soldiers are marching together! That’s fantastic!',
  c4s04t7a: 'Well done! You’ve completed the first four challenges and are now a fully-fledged soldier in King Leo’s court! Now you know how to fire weapons and move about throughout the Knights\' Kingdom using all the advanced controls, and save your world to use again later!',
  c4s04t7d: 'All of the kingdom is now open to you! When you feel ready and if you want to try making your own models click the hammer to enter the workshop. There are two more challenges there and mastery will bring you a Knighthood.',
  c4s04t7e: 'Farewell now. Enjoy the kingdom!',
  // G-14a
  c5s01t1a: 'Hello again!',
  c5s01t1b: "You know. I've been thinking. It’s no good catching Cedric if we've got nowhere to lock him up! Time to build a jail, and here's a good spot!",
  c5s01t2a: "I've a good idea of what we need. Let’s go into the Workshop and I'll show you.",
  c5s01t4a: "Excellent! I'm quite proud of my idea. Here’s what it’s going to look like when we’ve finished it. Not bad eh!",
  c5s02t1a: 'So let’s get started. We need to build the wall up at the back before we put the window with bars in.',
  c5s02t1c: "I'm going to help you by flashing a red brick in the place where we'd like it to go.",
  c5s02t3c: "Now you want to connect our brick to the back wall (where I'm flashing the help brick).",
  c5s02t4b: 'Ready? Try to place the brick in position now.',
  c5s02t5a: null,
  c5s02t5b: 'Well done!',
  c5s03t1a: "We need two more of those on top of it, where I'm flashing the help brick!",
  c5s03t8b: null,
  c5s03t8c: 'Well done!',
  c5s04t1a: 'A good jail needs windows and doors with strong bars in them!',
  c5s04t3a: 'Put the window with the bars in it on top of our last brick.',
  c5s04t3b: "Hah! That’s not a jail - it's got no door!",
  c5s04t4a: "Good Point! Just add the door now, as Cedric reminded us! I'll flash the help brick in the right place.",
  c5s04t4b: 'Why? Why? Why did I open my big mouth!',
  c5s05t1b: "You'll see I've put the things we need for the flat roof here.",
  c5s05t2d: 'Try and put both roof pieces in position now.',
  c5s06t1a: "Well done! I'll add a few battlements. Just to finish it off!",
  c5s06t2a: 'Oh No!',
  c5s06t2b: null,
  c5s07t1a: 'You did very well.',
  c5s07t2a: "Well, you're only one challenge away from being a Knight of the Kingdom! In this challenge you learnt how to construct your own models and use the bricks in the Brick bucket.",
  c5s07t3a: "In the final challenge we shall learn how to paint and save models and use them in our LEGO world. We'll soon have Cedric safely behind bars!",
  // G-14b
  c6s01t1a: "Right, nearly finished! This is the last challenge. Let's paint the jail before we place it in the LEGO world.",
  c6s01t2a: "We'll paint the door, window and the battlements (the fiddly bits on the roof).",
  c6s01t2c: "Just click on a colour on this paint palette and then on the brick you want to paint. It's as simple as that!",
  c6s01t3a: 'Paint the door, the window and the battlements now.',
  c6s02t1b: 'Good!',
  c6s02t3b: 'Well done! Now we have a model jail to use whenever we want it!',
  c6s03t1a: "Let's put the jail in the LEGO world!",
  c6s05t5b: "Well done! You have competed all the challenges and truly shown yourself worthy to be a Knight in our realm! There's lots, lots more to do and discover and many things you will need to study the instruction manual to discover, things like driving a vehicle or flying a dragon!",
  c6s05t5d: 'Farewell, my good Knight!',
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
  // G-13 · challenge 4
  c4s01t2a: 'the Action button that worked the drawbridge, now to work the cannon (manning it with E is the objective\'s)',
  c4s01t2c: 'the Action button',
  c4s02t1a: 'clicking on the cannon to fire it (the remake fires a manned engine with the attack button, as its objective says)',
  c4s03t1a: 'the view ball lesson it opens (a new way to explore)',
  c4s03t1b: 'the view ball and its four green arrows',
  c4s03t2a: 'dragging the view ball',
  c4s03t2b: 'the view ball',
  c4s03t3a: 'the Target button',
  c4s03t3b: 'the Target button tried (with that cut, it would answer nothing)',
  c4s03t4a: 'the view ball centred by the Target button',
  c4s03t4b: 'experimenting with the view ball and the Target button',
  c4s03t5a: 'zooming with the Plus and Minus keys',
  c4s03t7a: 'clicking on the catapult to fire it, and the Action button',
  c4s03t8a: 'the Play button (which set the soldiers marching: the catapult\'s shot does, as the objective says)',
  c4s04t1a: 'the saving lesson it opens (stopping the world with the Play button)',
  c4s04t2a: 'the Play button',
  c4s04t3a: 'saving with the Floppy Disk button and the Tick button',
  c4s04t4a: 'the Floppy Disk button and the Tick button',
  c4s04t7b: 'the saving lesson\'s close: a world kept to play again (the remake saves as it goes)',
  c4s04t7c: 'clicking Richard\'s picture for help on a button',
  // G-14a · challenge 5
  c5s01t3a: 'the hammer button that opened the workshop (the step asks the player to walk up to Richard\'s workbench instead)',
  c5s02t1b: 'the Brick Bucket, and a first drag to in front of the doorway (the remake lays the brick in its place at once)',
  c5s02t2a: 'click-and-drag and the white outline',
  c5s02t4a: 'the Control key',
  c5s03t1b: 'copying a brick',
  c5s03t2a: 'the Copy Brick button',
  c5s03t3a: 'the Copy Brick button pressed (with that cut, it would answer nothing)',
  c5s03t4a: 'the Copy Brick button',
  c5s03t5a: 'a brick copied (with that cut, it would answer nothing)',
  c5s03t6a: 'the Copy Brick button',
  c5s03t7a: 'a copied brick floating over the one it was copied from',
  c5s03t8a: 'dragging, and the Control key',
  c5s04t1b: "the Brick Bucket's buttons",
  c5s04t2a: 'the Windows and Doors button',
  c5s04t2b: "the Brick Bucket's contents",
  c5s05t1a: 'the Basic brick button',
  c5s05t2a: 'dragging, shown first by Richard',
  c5s05t2b: 'the Shift key that moves a brick over the ones below it',
  c5s05t2c: 'the Shift key',
  c5s07t1b: 'bricks locked in place while the lesson ran',
  c5s07t1c: 'the mouse pointer choosing a brick and those on top of it',
  c5s07t2c: 'the broom button that swept a model away',
  // G-14b · challenge 6
  c6s01t2b: 'the paint button (the step asks the player to walk up to Richard\'s workbench instead)',
  c6s01t3b: 'saving the jail with the Floppy Disk button and the Tick button (its "Super!" is in the same clip; the remake saves as it goes)',
  c6s02t1a: 'the Floppy Disk button and the Tick button',
  c6s03t1b: 'the Door button that left the workshop',
  c6s03t2a: 'the Model Bucket, and the hand holding a brick in it',
  c6s03t2b: 'the Model Bucket opened (with that cut, it would answer nothing)',
  c6s03t3a: 'click-and-drag and the flashing target (the jail is placed from the Build Bar, on the ring, as the objective says)',
  c6s05t5c: 'clicking Richard\'s picture for help on a button',
};

/** the challenge's scripts by ground */
export const CAMPAIGN: Readonly<Record<string, CampaignScript>> = {
  'challenge-1': {
    name: 'Challenge I',
    // the court in front of its own statues at the crossroads (each 8 m before his statue, toward the arrival, facing
    // the road the player comes up), and Richard waiting on the road beside them
    cast: {
      king: { x: -18.6, z: -22, yaw: NORTH },
      queen: { x: -7.8, z: -22, yaw: NORTH },
      john: { x: 3.7, z: -22, yaw: NORTH },
      richard: { x: 14, z: -26, yaw: NORTH },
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
        trigger: { reach: { x: -30.3, z: -27, r: 7 } }, speaker: RICHARD, lines: ['c1s02t1b'],
      },
      // G-09's lines, Cedric's introduction at his camp: each left out if already heard this session
      { objective: 'Hear what Cedric the Bull has to say', speaker: CEDRIC, lines: ['c1s03t1a', 'c1s03t1b', 'c1s03t1c'] },
      {
        objective: 'Step in close: Cedric wants a word in your ear',
        trigger: { reach: { x: -30.3, z: -20.5, r: 2.5 } }, speaker: CEDRIC, lines: ['c1s03t2b', 'c1s03t2c'],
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
    cast: { richard: { x: -49.5, z: -36, yaw: NORTH } },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c2s01t1a', 'c2s01t1b'] },
      // G-09's line, Cedric's taunt as his raid comes: left out if already heard this session
      { objective: 'Cedric the Bull has turned up after all', speaker: CEDRIC, lines: ['c2s01t2a'] },
      { objective: 'Cedric has had his say', speaker: RICHARD, lines: ['c2s01t5a'] },
      // G-09's line, Cedric's jeer as the player builds under his raid
      {
        objective: 'Go up to Richard, by his statue west of the road, where the new wall is to stand',
        trigger: { reach: { x: -42, z: -46, r: 12 } }, speaker: CEDRIC, lines: ['c2s02t4a'],
      },
      {
        objective: 'Raise a Challenge Wall on the marked site (claim the ground 🚩, then build: {build})',
        trigger: { build: 'c2_wall', site: { x: -40, z: -48, r: 4 } }, speaker: RICHARD, lines: ['c2s03t5a'],
      },
    ],
  },
  'challenge-3': {
    name: 'Challenge III',
    // Richard at the foot of the raised platform's open west end, facing the road the player comes up
    cast: { richard: { x: 6, z: -33, yaw: NORTH } },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c3s01t1a', 'c3s01t1b', 'c3s01t1c'] },
      {
        objective: 'Build Richard a Field Cannon (claim the ground 🚩, then build: {build})',
        trigger: { build: 'c3_cannon' }, speaker: RICHARD, lines: ['c3s01t9a'],
      },
      {
        objective: 'The higher a cannon stands, the further it fires: Richard wants it up on the raised platform',
        speaker: RICHARD, lines: ['c3s02t1a', 'c3s02t1b', 'c3s03t1a'],
      },
      {
        objective: 'Push the cannon ({interact}) up onto the raised platform by Richard — it is open at its west end — and set it down ({interact}) on the marked spot',
        trigger: { place: 'c3_cannon', site: { x: 32, z: -19, r: 4 }, floor: 44 }, speaker: RICHARD,
        lines: ['c3s03t5a', 'c3s03t5b', 'c3s03t5e'],
      },
    ],
  },
  'challenge-4': {
    name: 'Challenge IV',
    // Richard beside his cannon, on the road below the castle wall's tower, facing the arrival
    cast: { richard: { x: -25, z: -38, yaw: NORTH } },
    // the cannon on the road west of the wall's tower, the catapult in the road's middle north of the wall, each
    // pointing north (rot 2), down the road at the arrival
    engines: [{ type: 'c4_cannon', x: -30, z: -42, rot: 2 }, { type: 'c4_catapult', x: -4, z: -62, rot: 2 }],
    // up the road's west side toward the castle and back, west of the baked tower: at its south end within the
    // cannon's reach (a shot from level ground carries some 18 m), at its north end some 40 m off
    tower: { type: 'oc6096-1', from: { x: -42, z: -80 }, to: { x: -42, z: -52 }, speed: 1.1, hp: 18 },
    // up the road's east side from the arrival's end of the board to below the wall
    column: { from: { x: 12, z: -112 }, to: { x: 12, z: -40 }, count: 3, spacing: 2.5, speed: 1.3 },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c4s01t1a', 'c4s01t1b'] },
      {
        objective: 'Man Richard\'s cannon, on the road below the castle wall\'s tower, where he stands ({interact})',
        trigger: { man: 'c4_cannon' }, speaker: RICHARD, lines: ['c4s01t3a'],
      },
      {
        objective: 'Bring down Cedric\'s attack tower: turn to aim, and fire (the attack button) as it rolls within reach',
        trigger: { down: 'tower' }, speaker: RICHARD, lines: ['c4s02t1b', 'c4s02t2a'],
      },
      { objective: 'Richard has another engine to show you', speaker: RICHARD, lines: ['c4s03t6a', 'c4s03t6b'] },
      {
        objective: 'Step down ({interact}), walk to the catapult in the road north of the wall, man it ({interact}) and fire it (the attack button)',
        trigger: { fire: 'c4_catapult' }, march: true, speaker: RICHARD, lines: ['c4s03t9a'],
      },
      {
        objective: 'At the catapult\'s shot Richard\'s soldiers march up the road together — the fourth challenge is done',
        speaker: RICHARD, lines: ['c4s04t7a', 'c4s04t7d', 'c4s04t7e'],
      },
    ],
  },
  'challenge-5': {
    name: 'Challenge V',
    // Richard on the far side of his workbench, facing the arrival: near enough to be heard out, and out of reach of
    // where the pieces are laid, so E there is the bench's and not his conversation
    cast: { richard: { x: -1, z: -107, yaw: NORTH } },
    // the jail's walls on the meadow ahead of the arrival and to its left, their front (rot 2) toward it, and the
    // workbench beside them
    engines: [{ type: 'c5_jail', x: 10, z: -106, rot: 2 }, { type: 'c5_bench', x: 6.4, z: -107.6, rot: 2 }],
    set: JAIL_SET,
    // all round the jail, its open back too, where the first pieces go: anywhere he would work a thing from (3.4 m)
    bench: { x: 10, z: -110.3, r: 9.5 },
    // past the jail's far corner, facing the player before it
    cedric: { x: 15, z: -103.5, yaw: 0.6 },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c5s01t1a', 'c5s01t1b', 'c5s01t2a'] },
      {
        objective: 'Go to Richard\'s workbench, by the walls he has up for his jail',
        trigger: { reach: { x: 9, z: -112, r: 6 } }, shown: true, speaker: RICHARD, lines: ['c5s01t4a'],
      },
      {
        objective: 'See where Richard\'s red brick flashes: the jail\'s back wall goes up first',
        speaker: RICHARD, lines: ['c5s02t1a', 'c5s02t1c', 'c5s02t3c', 'c5s02t4b'],
      },
      {
        objective: 'Lay the first brick of the back wall, where the red one flashes (hold {interact} by the workbench)',
        trigger: { set: 'c5_2x4' }, speaker: RICHARD, lines: ['c5s02t5a', 'c5s02t5b', 'c5s03t1a'],
      },
      { objective: 'Lay a second brick on top of it (hold {interact})', trigger: { set: 'c5_2x4' }, speaker: RICHARD, lines: [] },
      {
        objective: 'And a third on top of that (hold {interact})',
        trigger: { set: 'c5_2x4' }, speaker: RICHARD, lines: ['c5s03t8b', 'c5s03t8c', 'c5s04t1a', 'c5s04t3a'],
      },
      {
        objective: 'Put the barred window on top of the last brick (hold {interact})',
        trigger: { set: 'c5_window' }, heckled: true, speaker: CEDRIC, lines: ['c5s04t3b'],
      },
      { objective: 'Cedric the Bull has a point: the jail wants a door', speaker: RICHARD, lines: ['c5s04t4a'] },
      { objective: 'Cedric is sorry he spoke', speaker: CEDRIC, lines: ['c5s04t4b'] },
      { objective: 'Stand the door\'s frame in the front (hold {interact})', trigger: { set: 'c5_door' }, speaker: RICHARD, lines: [] },
      {
        objective: 'Hang the barred door in its frame (hold {interact})',
        trigger: { set: 'c5_door' }, speaker: RICHARD, lines: ['c5s05t1b', 'c5s05t2d'],
      },
      { objective: 'Lay the first plate of the flat roof (hold {interact})', trigger: { set: 'c5_roof' }, speaker: RICHARD, lines: [] },
      {
        objective: 'Lay the other roof plate (hold {interact})',
        trigger: { set: 'c5_roof' }, crown: true, speaker: RICHARD, lines: ['c5s06t1a'],
      },
      // Cedric's, by its words and its depth (162 Hz, under every other line of the challenge): the jail is finished,
      // and it is meant for him; and, wordless, three short falling notes and a long one
      { objective: 'Cedric has seen the finished jail', speaker: CEDRIC, lines: ['c5s06t2a', 'c5s06t2b'] },
      { objective: 'Richard\'s jail stands finished', speaker: RICHARD, lines: ['c5s07t1a', 'c5s07t2a', 'c5s07t3a'] },
    ],
  },
  'challenge-6': {
    name: 'Challenge VI',
    // as at Challenge V: Richard past his workbench, facing the arrival, and the jail finished beside it
    cast: { richard: { x: -1, z: -97, yaw: NORTH } },
    engines: [{ type: 'c6_bench', x: 6.4, z: -97.6, rot: 2 }],
    model: { x: 10, z: -96, yaw: Math.PI },
    // all round the bench and the jail to be painted beside it, as far off as he would work a thing from (3.4 m)
    bench: { x: 9, z: -96.5, r: 7.5 },
    steps: [
      { objective: 'Hear Richard the Strong out', speaker: RICHARD, lines: ['c6s01t1a', 'c6s01t2a'] },
      {
        objective: 'Go to Richard\'s workbench, by his finished jail',
        trigger: { reach: { x: 8, z: -101.5, r: 6 } }, speaker: RICHARD, lines: ['c6s01t2c', 'c6s01t3a'],
      },
      {
        objective: 'Paint the jail\'s door, its window and its battlements at Richard\'s workbench ({interact}): a colour, then the brick',
        trigger: { paint: true }, speaker: RICHARD, lines: ['c6s02t1b'],
      },
      { objective: 'The painted jail is yours, to build wherever you may', gives: JAIL_UNLOCK, speaker: RICHARD, lines: ['c6s02t3b', 'c6s03t1a'] },
      {
        objective: 'Raise Richard\'s Jail on the marked site, its door (R turns it) to open ground (claim the ground 🚩, then build: {build})',
        trigger: { build: PLAYER_JAIL, site: { x: -14, z: -88, r: 4 }, given: true }, speaker: RICHARD, lines: [],
      },
      // the original's scene 4, which has no words: Princess Storm, her sword drawn, marches Cedric to the jail, his empty
      // hands up before him — and what he says behind its bars is G-09's (none was written for it)
      {
        objective: 'Princess Storm has caught Cedric the Bull! Stand clear of the jail\'s door while she marches him in',
        trigger: { jailed: true }, anyway: true, speaker: CEDRIC, lines: ['c1s03t1b'],
      },
      { objective: 'Cedric the Bull is safely behind bars', speaker: RICHARD, lines: ['c6s05t5b', 'c6s05t5d'] },
    ],
    title: "Knight of Leo's Court",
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

/** G-14b · how an unlock a challenge gives is come by, said to the player (the Build Bar's locked piece); null for one that
 *  none gives */
export function givenBy(unlock: string): string | null {
  const ground = Object.keys(CAMPAIGN).find((g) => CAMPAIGN[g].steps.some((s) => s.gives === unlock));
  return ground ? `Richard the Strong gives it to you in his ${CAMPAIGN[ground].name}, at ${WORLD_DESTINATION_BY_ID[ground].name}` : null;
}

/** whether the ground's challenge is under way now: the player stands on a scripted ground whose challenge is not
 *  done. What stands the cast there (data/cast/presence.ts) — so leaving, or loading a save (which loads at home),
 *  sends the court back to its own places at once, and finishing does too. */
export function campaignRunning(destination: string | null, campaign: Readonly<Record<string, number>>): boolean {
  return !!destination && !!CAMPAIGN[destination] && !campaignDone(destination, campaign);
}

/** whether a ground is passed, for the ground that requires it: its challenge done — or, if it has none scripted, been
 *  to */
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
