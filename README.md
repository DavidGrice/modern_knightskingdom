# Knights' Kingdom — Modern

A full 3D first-person progression game built with **Next.js, React, Three.js (React Three Fiber), Zustand and Node.js**, using assets extracted from *LEGO Creator: Knights' Kingdom* (LEGO Media, 2000) by the Knights' Kingdom decompilation project.

You start as a humble peasant and work your way up to Knight and Paladin: chop wood, craft, mine, smith, fish — and build your homestead from a campfire into a Grand Keep.

What comes next, and why, is in [PLAN.md](PLAN.md). How to work on the code is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Running

```bash
npm install
npm run prepare-assets   # copies models/sounds/palette from the extraction (path in scripts/prepare-assets.mjs)
npm run dev              # http://localhost:3000
npm run test:unit        # the unit tests (vitest); npm run verify runs types, tests and build, as CI does
```

`data/` (created at runtime) holds user accounts, sessions and server-side save games.
**`npm run dev` deletes it on every restart** (see `predev` in `package.json`) — a deliberate
clean-slate-per-session choice for local dev, not a bug, but it means local accounts/saves do not
survive a dev-server restart.

### This repository is source only

No game assets are committed. `public/assets/` — models, textures, sounds,
animations and rigs, all derived from the original 2000 title — is not
redistributable, and `data/` (accounts, sessions, saves) and the UI
design-pack deliverables are excluded for their own reasons.

`scripts/` is excluded too, which means **the asset pipeline itself is not in
this repo**: `npm run prepare-assets` and the browser smoke tests live there
and are local-only, because the pipeline hardcodes paths into a local copy of
the extraction.

What the game needs to know of a model without loading it is in the repo, as
small tables of numbers: how large each one is and which parts of it are solid
(`src/game/data/modelSizes.measured.json`, `pieceShapes.measured.json`). After
adding or changing a model, measure it on a machine that has the assets:
`npx vitest run src/game/data/modelSizes.test.ts src/game/data/shapes.test.ts -u`.

So a fresh clone type-checks and builds, but cannot produce the assets and
will not render anything recognisable. This repository is the application
source, kept for history and portability — not a runnable distribution.
See `.gitignore`.

## Features

- **Auth stack** — register / sign in (scrypt-hashed passwords, HMAC-signed httpOnly session cookies, JSON-file store via Next API routes), or play as guest (localStorage saves).
- **Options stack** — volumes, mouse sensitivity, invert-Y, FOV, shadows (persisted).
- **Credits stack** — original game + preservation project acknowledgements.
- **Character creation** — assemble a minifig from the extracted OBJ models: choose Male or Female first, then pick your face and body type from labeled thumbnail grids (extracted head/torso textures per donor), and recolor arms/hands/legs/hips with the game's **global runtime palette** (extracted from `creator2000.pal`; the `glit0NN` materials index it — see FORMAT_SPEC §7). Any look is fair game, including royal faces — appearance never affects rank, which is earned purely through skills and quests. A Standing/Running toggle and drag-to-orbit preview let you actually look them over before committing.
- **Equipment paperdoll** — the Satchel (I) opens onto a rotatable, drag-to-orbit preview of your own equipped character with real weapon/shield slots: click Sword, Crossbow or Longbow to make it your active weapon (the same swap Q cycles through in the field, now a direct choice), see it update on the model immediately.
- **The play screen** — who you are, with a portrait that lives (it keeps an eye on a foe, hangs its head when you are hurt, wears what you wear), what you carry, your weapons and tools, the one thing to do now, what has just happened, and what lies before you in plain words ("Chop the tree"). It is dressed in the style you wear and folds by itself for a phone, a tablet or a very wide screen.
- **FPS world** — pointer-lock mouse look (plus arrow-key turning), WASD + sprint + jump, collision, footsteps, ambient bird/wind sounds from the original SOUN bank, original skybox.
- **Original animations** — the game's SMO animation tracks (walk, run, rest, greets, emotes, sword swings) drive a LEGO-faithful rig assembled from the extracted body parts (`src/lib/minifigRig.ts`); used by the creator preview, the third-person player avatar, and NPCs.
- **Third person & viewmodel** — V toggles a follow camera showing your own animated minifig; in first person a minifig arm holds the contextual tool (axe/pickaxe/rod/sword) with walk bob and swing.
- **Emotes** — G opens an emote wheel (wave, regal wave, cheer, ponder…) playing the original clips.
- **Day/night cycle** — a sun arc with dawn/dusk color grading, moonlight, stars, a tinted original skybox, and an HUD clock; day length is configurable in Options. Ambience switches from birds to owls at night.
- **Seasons** — a four-season cycle tints the grass and trees, slows winter crop growth, and lengthens winter nights.
- **Weather** — rain spells with particles, the original rain loop and lightning cracks; fish bite faster in the rain. Winter reskins the same spell as falling snow, and an independent misty-fog spell pulls visibility in close.
- **A living homestead** — court NPCs retire near the Keep at night and villagers head for the nearest bed, instead of standing frozen after dark.
- **Textured water** — the pond ripples with the original game's real caustic texture, tinted and gently animated, instead of a flat colored circle.
- **Torch & bed** — torches light the homestead at night; sleep in a bed after dusk to skip to dawn.
- **Wildlife** — horses wander and graze the west meadow, a falcon circles by day, bats swarm at night (all original models and sounds).
- **Farming & food** — build farm plots, plant wheat, watch it sprout and ripen gold, harvest for Farming XP, and bake bread at the campfire. Click green-edged food in your satchel (I) to eat it and restore your vigour — crucial the night the raiders come.
- **Economy** — a traveling merchant parks his cart east of the homestead by day (the coin on the map): sell your surplus wood, stone, fish and iron for gold, and buy planks, bolts, iron bars — or a whole crossbow. He's gone after dusk.
- **Market Stall** — build a permanent stall and assign a recruited villager as your Merchant: it opens the same buy/sell ledger as the traveling merchant, any hour of the day, and quietly turns a small passive gold trickle while staffed.
- **Blueprints** — pan the aerial build camera over a structure you've built and capture it as a named, re-stampable template (Build menu's Blueprints tab); stamp it elsewhere with a live per-piece placement ghost. Two starter blueprints (a gatehouse, a watch corner) ship built in.
- **Claim a template world** — while visiting one of the eight original worlds, hold Enter to claim land for your kingdom where you stand: a small building plot right there, leveled to the ground and usable with the full aerial build menu.
- **Keep taxation** — once you've raised the Grand Keep and have villagers, collect a periodic gold tax at the throne — a small ongoing income loop for the late game.
- **The Sealed Crypt** — a procedural dungeon, gated behind Knight rank (open the Travel Map for "Descend"): a fresh chain of stone chambers every visit, real corridors with real wall collision, skeletons/bandits to clear and Gilbert the Bad waiting in the boss room, paying out gold and materials on a full clear.
- **Deeds** — 24 achievements, from "Timber!" to "Knight of Leo's Court", awarded live with notifications and collected in a gallery inside the Abilities panel (K).
- **A village first, a royal court later** — the game opens as a small farm: two generic villagers (a farmer and a miller) are the only folk around at the start. King Leo, Queen Leonora, Richard the Strong and John of Mayne arrive in person one at a time as you complete their gating quest, so the realm's cast grows with your progress instead of greeting you all on day one. Once revealed, talk to them (E) for a dialogue panel with their original voice greeting and portrait; the queen, quartermaster and master-at-arms offer repeatable errands (gather, build, slay) for XP and supplies. The first time you meet Leo, Leonora or Richard, they open with a short voiced introduction — genuine lines of theirs pulled from the original game's 371-line challenge/tutorial voice-over bank, advanced with Continue or skipped outright — before settling into their regular flavor lines and errands for every visit after.
- **The Chronicle (L)** — what has happened to your kingdom, day by day: raids, dragons, Cedric, walls that fell, folk who came to live with you, settlements founded. It keeps the last forty things, and your people and travelers on the road tell you of the latest. Below them stands every one-time voiced introduction you have unlocked (Leo, Leonora, Richard), each line replayable on demand.
- **Villager recruitment** — grow your homestead (beds + total structures) and villagers wander in on their own to settle. Open the roster (N) to assign each one a job — Lumberjack, Miner or Farmer — and they'll periodically deliver wood, stone or wheat to your stores while they wander the grounds. Press E beside one of them to talk: they tell you what has happened, what they could use, and how they get on with their friends. In the evening all but the guards have supper from the bread, cooked fish and pottage in your stores (the last three of each stay yours): on the benches of a Long Table, which seats four, or on their feet by your campfire. Build a Tavern, and they have it in there, by the fire, and stay until it is time for bed. Whoever has eaten works a tenth faster the next day. By day, with ten of these dishes in your stores, you can call a feast by the campfire at home: tables, tents and flags go up, guests and a minstrel come up the road, everybody eats, and for three days the whole homestead works faster for it. The roster also says what makes each of them content (a hut of their own, supper, a seat at a table, a fire in the evening, quiet days) and what they would like; every one of these makes them another hundredth faster, and a feast five.
- **Castle interior** — once you've raised the Grand Keep, walk up to it and press E to step inside its furnished great hall: a real LEGO throne, a banquet table with goblets, and a treasure chest (extracted from the original jousting-set model) that pays out a one-time gold reward and its own Deed. Its floor is the mosaic that your skills lay, stone by stone, of the original's own tiles: stones that are new fall into place as you come in, and seven tall windows, one to a skill, fill with color as it grows and are mirrored in them. Your shield hangs over the throne, banners in its colors on the pillars, and the pictures you fill, seven meters wide, on the walls and under the beams: look at one and press E to go on with it. The hall is a permanent, sealed room — no walk-in door, so it can't be stumbled into except through the keep you built.
- **Walkable structures** — climb onto anything within a step (~0.55m): build brick staircases up your walls, stand on the battlements, and duck under raised pieces. Walk off the edge and you fall.
- **Horses & siege** — walk up to a wild horse and press E to ride it (Shift to gallop while stamina lasts, with the original canter sound). Build a quintain to train Combat (double XP from horseback) and a cannon that lobs stone rounds with splash damage at raiders (1 stone per shot) — and doesn't discriminate: any building caught in the blast takes real structural damage and collapses to a partial-materials rubble refund once its HP runs out.
- **Jousting** — talk to Richard the Strong at the Tourney Grounds, once he is there, and ride against him: three passes along a rail with a pennant at either end, on a horse that he lends you. The horse knows the way; you aim the lance by looking where it is to land. His shield is worth a point and his chest two, and whoever hits squarely throws the other into the sand. A raised shield keeps you in the saddle and makes your lance less steady. A win is written down in the Chronicle, and people tell of it. For three days after a feast at home the lists are dressed: benches, tents, pennants and torches, with people who look on, cheer and talk about it, some of your own among them. Once you know of Cedric's camp, two of his men wait there to ride as well: Weezil, who hopes that you are gentle, and Gilbert the Bad, who is not.
- **Carts & battering ram** — the Battering Cart buildable becomes a pushable ram: press E to grab it, walk it into a shut gate to splinter it open (or into any other structure for real damage). The Blade Cart can instead be hitched to trail behind you wherever you walk, for easily relocating it.
- **Reputation** — Queen Leonora, Richard the Strong and John of Mayne each track standing with you, raised by completing their errands (and, for Richard, jousting). Climbing through personal titles — shown right in their dialogue panel — pays a small gold bonus each tier.
- **Gatehouse** — build a gate and press E to toggle it: the original portcullis lattice model slides up into its housing while a ground-hinged wooden drawbridge swings flat to form a ramp; shut it and both the lattice and drawbridge seal the opening, blocking you and raiders alike.
- **Travel to the original worlds** — a signpost near spawn opens a map of eight landscapes of the original game (village dock, tourney grounds, a rival castle, a snowy pass and more), each a merged bake of the real placed geometry. Travel teleports you there for a one-time thematic reward (a mining bonus in the ruins, coin along a procession road…) and back home again.
- **Two places on no old map** — the Queen's Gardens, with a hedge maze that is another one every day, and the Jewel Deeps, a quarry with a mine under the hill. The game lays both itself, brick by brick. Find King Leo in the middle of the maze, and its hedges sink to let you out and the Queen's gardener has a purse for you. On the Queen's chessboard thirty-two people play whole games of chess by themselves, with swords, bows, horses and towers, and nobody comes to harm. Or ask Old Wystan on his bench for a game, and send them yourself. Down in the mine, look for what glints among the crystals and bring a pickaxe. Gardeners, a poet, a chess player and miners have something to tell.
- **Six wild places on the way** — the First Builders' Field with giants' bricks and stone tables that ask riddles, the Barrow Moor with a ruined abbey and lights that lead you on after dark, the Hollow Wood with a village up in its trees and an archers' contest, the Amber Coast with a wreck, wild horses and a race along the water, and the Lantern Harbor with an inn, a lighthouse and a trader whose wares change every day. From its pier a ferry sails to the sixth, the Ember Isle, where a dragon sleeps on its gold. Walk, do not run.
- **Combat** — vigour and stamina, melee swings (craft the sword for real damage), shield blocking, skeletons rising at night that crumble at dawn, bandit raids at any hour, announced by a horn, once your homestead is established, and defeated minifigs popping apart into their bricks. Combat is its own XP skill. Gilbert the Bad leads most raids himself (halberd in hand, his own voice), with Weezil among the ranks — and once Cedric's forest camp is known, there's a real chance he leads the raid in person instead, a boss-strength fight right at your gate.
- **Raiders bring a ram** — some raids arrive with their own battering ram, trundling straight for your nearest shut gate (or the heart of your homestead if you haven't built one) and smashing through whatever it reaches, the same way your own pushable cart can.
- **Marking enemies** — press X (or the middle mouse button) and the enemies in sight light up, through hills and walls too. For fifteen seconds your defenders, your squire and your siege engines know where they are and go for them first, before all others for the one you looked at.
- **Battlements matter** — fire a crossbow or longbow from on top of a wall or tower and it hits harder, with a HUD readout confirming the bonus. Height is a real combat choice during a raid, not just a better view of one.
- **Villagers duck for cover** — the moment a raid begins, every recruited villager drops what they're doing and runs for home instead of wandering through the fight obliviously.
- **Cedric the Bull's Forest Camp** — a discoverable, gated location deep in the woods once you've earned your knighthood: Gilbert and Weezil stand guard, and Cedric himself is the game's capstone boss fight (grounded in the original game's own lore — "we'll soon have Cedric safely behind bars"). Beat him — whether at his camp or leading a raid on your homestead — and he's left jailed for good, plus a one-time reward and Deed.
- **Princess Storm's Battle Dome** — a dedicated small arena where you can challenge the Queen's daughter to a duel-to-first-hit (her mother's own line: "few can match her skills with a sword"). Land the first blow or take one — no lasting harm either way — and build standing with her over repeat matches, which get tougher to win rather than just costing more health.
- **Original models first** — the torch is the game's real standard-pole model, the quintain is the original rotating-axes training machine, and the build menu includes the extracted wooden fence, palm plant and two war carts. Your sword and shield are both King Leo's actual molds (the shield carries his real lion crest), the crossbow viewmodel is the original crossbow piece, and bandits raid with the real halberd — all pulled from the armed minifig models at runtime. Where the original has no model of something, it is laid of its loose bricks (campfires, tents, the forge, beds, boulders, the rooms inside buildings, the arena) or put together of its parts (the pickaxe, the fishing rod).
- **Visible equipment** — once you own them, the sword hangs at your knight's hand and the shield rides the left arm in third person; blocking (RMB) raises the shield across your view in first person. Every recipe in the game is always listed in the crafting panel — locked ones show 🔒 and what unlocks them.
- **The forge** — use a forge you have built to make a weapon to your own choice: its drawing, its metal, its grip and the jewels in it, with the weapon turning before you and what it would do beside the one you have. Make a weapon over as often as you like, melt one down, or cut two of the same jewels into a finer one. Quench a blade in ground jewels for an element (flame, frost, lightning, venom, light or the dark): each fights in its own way and lights up whatever is near in its own color, but for the dark one, which takes the light away. Steel you smelt, silver the merchant has, black iron and the royal drawings you win from Cedric and the dragons.
- **Armor** — an Iron Helm (the visored, red-plumed helmet of the original's knights, with the wearer's own face looking out of it) and an Iron Chestplate, forged once you know Smithing, each passively reduce incoming damage — stacking on top of a shield block, not replacing it.
- **Alchemy** — forage wild herb patches through the forest and brew them at the campfire into a Healing Draught, a Stamina Draught, or a Night-Vision Brew that brightens the world after dark — all drunk straight from the satchel (I) like food.
- **Fishing, for real** — cast your line (hold E), wait for a bite (faster in the rain), then react to the "Bite!" prompt before the timer runs out — miss it and the fish gets away.
- **Tool wear & repair** — the axe, pickaxe, fishing rod and sword wear slowly with use; once worn they just work slower or hit softer, never breaking outright, and the Crafting panel (C) shows a Repair option at the workbench for a fraction of the original cost.
- **Rank-up perks** — each new rank, from Laborer to Marshal, offers a real choice among twelve permanent perks (extra stamina, faster crops, slower tool wear, bonus XP, more damage reduction and others). There are only five rank-ups, so no single playthrough can take them all.
- **Crossbow & longbow** — craft either at the workbench once you know Smithing. Keys 1 to 5 take a weapon in hand, Q the next one you own. The crossbow (+ bolts) looses instantly on LMB with RMB zoom; the longbow (+ arrows, wood alone — no forge needed) is a hold-and-release draw, weak or rejected if released too early, full power and damage at a ~1.1s full draw. Each weapon's slot tells how many bolts or arrows are left, and the reticle closes as the bow is drawn.
- **The map** — a round instrument at the lower right that is map, compass and clock in one: the land around you with its woods, roads, water, hills and everything you have built, who is there, what can be gathered and where your quest leads, and on its ring the four winds, the sun or the moon where it stands in the sky, and what comes from past the map's edge. It is drawn anew for each style of the interface, turns with you or keeps north at the top, and shows the land close by or farther off, as you choose in the options. M opens the large map: all of the land at once, with the names of its places and of whoever is there, what the signs on it mean, and steps nearer and farther with the wheel, two fingers, the keys or a gamepad.
- **Iron veins** — dark rust-flecked boulders east of the stone field guarantee iron ore once Mining is learned.
- **Build menu 2.0** — category tabs (Essentials / Prefabs / Defense / Siege / Walls / Bricks / Windows & Decor / Towers & Roofs, and your own Blueprints) with search across a large, growing catalog of real extracted workshop pieces (bricks, wall sections, arches, towers, roof slopes, tiles, trim) at true LEGO proportions with their original thumbnails. Pieces stack vertically with support rules and 3D collision; bricks snap to a stud-pitch sub-grid; the placement ghost rotates (R) exactly like the real piece will. Click a placed piece to move it or take it down, U to undo.
- **Skills & ranks** — Woodcutting, Building, Combat, Farming, Mining, Smithing and Fishing with XP levels; the total level drives rank, and the last three ranks ask for a deed too: Peasant → Laborer → Squire → Knight → Paladin → Marshal. Crossing into Knight or Paladin triggers a short scripted ceremony: movement freezes, you're teleported before King Leo in third person, he draws his sword and congratulates you (`anim_r_gesturepullsword` / `anim_r_congratulate`) while you answer with a regal wave, under a gold ceremony banner — then control returns and the rank sticks for good.
- **Mosaics of the great hall** (K) — every level of a skill brings a plate of its color. Lay plates side by side on your shield and their field wakes that skill's talents; patterns, five shields and three floors add gifts of their own. Lay them by hand, or let the shield lay itself.
- **Quest chain** — 11 quests from "First Steps" to "Paladin's Keep"; quests unlock abilities (mining, smithing, fishing) and buildables.
- **Gathering & crafting** — chop trees / mine boulders / fish the pond (hold **E**); craft by hand or at stations you build (workbench, forge, campfire).
- **Aerial build mode** (**B**) — top-down orthographic camera, grid-snapped placement with green/red validity ghost (region bounds + AABB collision + material costs), rotate with **R**, right-click to demolish (half refund). Structures use the original castle wall / tower / gate / keep models.
- **Persistence** — autosave every 20s to the server (or localStorage for guests); continue from the main menu.
- **How to Play** — a screenshotted new-player guide (Main Menu, or press H mid-game) covering character creation, controls, gathering, crafting, quests, building and combat readiness.
- **Keybind remapping** — every gameplay key is rebindable in Options (press-to-set), with a one-click reset to defaults.
- **Stats page** — lifetime playtime, distance traveled, resources gathered, enemies defeated and buildings placed, from the pause menu.
- **Photo mode** — P frees the camera to fly anywhere, collision-free, with the HUD tucked away for a clean shot.
- **Accessibility & graphics settings** — Low/Medium/High quality presets, stronger contrast, larger words, and colors for marked enemies that color-blind players can tell apart, alongside the existing volume/sensitivity/FOV/shadow options.
- **Gamepad support** — a standard-mapping controller's sticks and face buttons drive movement, look, jump, interact and sprint alongside the keyboard.

## Controls

| Key | Action |
|---|---|
| WASD / Shift / Space | move / sprint / jump |
| Mouse (click to lock) or ← → ↑ ↓ | look |
| E (hold) | chop / mine / fish / talk / use station |
| V | toggle first / third person camera |
| LMB / RMB | attack / block with shield (melee) · fire / aim (crossbow) |
| 1 to 5 | take the sword, halberd, spear, crossbow or longbow in hand |
| Q | the next weapon you own |
| R | dodge roll |
| Enter (hold) | take up what a place offers: claim its land, begin its trial, call a feast by your campfire |
| T (hold) | give your defenders an order |
| X or the middle mouse button | mark the enemies in sight, for your side to go for |
| F / O | record the foe you look at / the collection book |
| M | the large map of all the land |
| N | homestead roster (assign villager jobs) |
| L | the Chronicle (what has happened, and what the court has told you) |
| G | emote wheel (original minifig animations) |
| I / C / J / K | satchel / crafting / quests / abilities |
| B | aerial build mode |
| H | How to Play guide |
| P | photo mode (free-fly camera, HUD hidden) |
| Esc | close panel · leave build mode · pause menu |

Every key above except Esc can be changed in Options → Keys. The mouse buttons cannot.

## Architecture

```
src/
├── app/               Next.js app router + API routes (auth, save; a dev-only /secret/worldeditor)
│   └── api/           Node backend: scrypt auth, HMAC sessions, JSON saves
├── ai/                NPC utility AI — core/ (AgentManager, Reasoner + scoring/commitment, Locomotion,
│                      TargetRegistry, Memory), actions/, perception/, config/ (JSON tuning + types),
│                      *Sync.ts adapters from game state to agents; see src/ai/README.md
├── components/
│   ├── door/          the front door: the cover of the player's style and the knight before its emblem
│   ├── stacks/        the screens: Auth, MainMenu, options/, create/ (making a knight), deeds/, Help, Credits,
│   │                  GameScreen and what stands over it (pause/)
│   ├── world/         GameWorld, Terrain/Sky, ResourceNodes, Buildings, Npc, Villagers, Defenders, sieges
│   ├── fps/           PlayerController (movement, collision, interactions), Viewmodel (the hands in view)
│   ├── build/         BuildController (aerial camera, grid ghost placement)
│   ├── combat/        CombatController, Enemies, bolts, what siege engines throw, raider siege props, challenge runners
│   ├── character/     rigged figures, looks/ (faces, crests and colors to pick from), gear/ (what they hold, wear
│   │                  and carry, from the original's molds)
│   ├── hud/           HUD (its layers and folds) and its parts, a file each (You, Goods, Gear, Aim, Prompt, Offer, Task,
│   │                  Events, Notices …); the panel dispatcher + a folder for each window, build/ for the view from above
│   └── ui/            kit/ (the parts every new screen is made of), icons, theme wrapper, a11y helpers
├── game/
│   ├── data/          items, recipes, quests, buildables, ranks, minifigs, world layout
│   ├── store/         zustand stores (app/navigation/settings + game state), persistence table, session reset
│   ├── types/         game types split by area, re-exported through game/types.ts
│   └── *.ts           systems and mutable per-frame leaf modules (playerState, combat, riding, env, …)
├── lib/               minifig/rig assembly, audio, save transport, math/rng/geometry helpers,
│                      debugHooks (window.__kk* test handles), server db/session helpers
├── skins/             the styles of the interface, a folder each (colors, typefaces, ornaments, cover): loaded when worn
└── styles/            what every page starts from, the order of the cascade layers, and the developers' overlays;
                       app/globals.css imports every sheet in cascade order
```

Content is data-driven: new items, recipes, quests and buildables are added in `src/game/data/` without touching systems code. All extracted models are normalized at load (the exporter keeps model-up along −Y; props are flipped upright, scaled to a target height and grounded).

## Legal

Superscape VRT © Superscape VR plc. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize, or endorse this project. Non-commercial fan preservation effort.
