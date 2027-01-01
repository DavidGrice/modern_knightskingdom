# Known faults

What is known to be wrong and not mended yet, in plain words, with the file to begin in. Everything here was checked against the code on 2026-12-28; most of it was read in the code, not seen in the running game.

- **You mend one:** take its line out in the same pull request.
- **You find one and cannot mend it now:** add a line under its subject.
- **It is a new idea and not a fault:** it belongs in [PLAN.md](../PLAN.md), or at the end of this page if it is small.

## The ones that matter most

- A single model file that is missing or broken takes the whole world away behind an error card, instead of only that one thing. (`stacks/GameScreen.tsx`, `game/models.ts`)
- Villagers and the merchant walk straight through walls and shut gates when they find no way round. (`nav/steering.ts`, `villagerRoutine.ts`, `world/Merchant.tsx`)
- With a controller you cannot get through the main menu, the options or the making of a knight. (`fps/GamepadMenuController.tsx`)

## Raids, guards and raiders

- A seat at a long table counts as somebody's although a yard is so narrow that no way leads to it, and so does a tavern whose door no way leads to. They eat by the fire then, but they speak of their seat or their tavern, the Roster says so too, and they work a hundredth faster for each. (`seats.ts`, `tavernAt` in `supper.ts`)
- A raid that is settled without you leaves out the raiders' ladders, the time they need to break a wall, your powder charges and your siege engines. (`directors/raidSettle.ts`, `garrisonBalance.ts`)
- *To be tried in play:* raids on a young settlement may be too hard for a weak player. (`settlementRaid.ts`)

## Building and walls

- The Springboard stands still when it throws you up: which part of it moves is not in the list of moving parts. It takes the original's own model to find out (`oc6096b5`, by `tools/model-parts.py`). (`lib/movingParts.generated.json`)
- The bridge of the Drawbridge Front leads three meters up to a gate with no floor behind it. One gets in over it by jumping down, and not out again, for nobody gets through beneath it; and it cannot be raised. How it should lie where no castle hill is behind it has to be seen on the model (`buildings/oc6098-1.glb`). (`lib/movingParts.ts`, `types/world.ts`)
- A roof or a wall that was laid low over an older forge or market stall is now pierced by it: both are higher since they are laid of bricks. (`data/workBuilds.ts`)

## The siege of an outlaw stronghold

- The shots of your hired crews also smash your own ram when it is left standing at the gate. ([A question for David](../PLAN.md#questions-for-david).) (`siege.ts`)

## Richard's challenges


## Windows, words and controls

- With a gamepad there is no way to give guards orders, record a foe, change the camera, mark enemies or build; on a touch screen none to change the camera. (`data/gamepadInput.ts`, `hud/TouchMenu.tsx`)
- A controller that the browser does not list first does nothing. (`combat/CombatController.tsx`)
- The travel map shows no picture of the six challenge grounds. (`data/worlds.ts`)
- The names of friends show through walls and hills. (`fps/aimReadout.ts`)
- Any number of sounds can play at once, which makes a wall of noise in a big fight. (`lib/audio.ts`)
- If you put the Collection Book on the same key as the emotes, it moves back to O at the next start. (`data/keybinds.ts`)
- On a phone held sideways a notice of two lines covers the name of whoever is speaking. (`hud/hud.css`)
- During a knighting the offer to claim land can still show, and be accepted. If the game is closed then, you keep the rank but never see the ceremony again. (`inPlay.ts`, `slices/progressionSlice.ts`)
- If the small figure in a window fails to draw, the picture freezes and nothing is said. (`hud/shared/View.tsx`)
- If a window fails at the very moment you close it, the whole game is replaced by the error page. (`hud/Panels.tsx`)

## Saving and starting again

- If a download fails once, some engines, workshop bricks, the dragon or the menu's marks stay missing until the page is loaded again. (`lib/propRig.ts`, `lib/rigParts.ts`, `lib/setBuild.ts`, `world/DragonOmen.tsx`, `ui/KkIcon.tsx`)
- A save that is damaged inside one of its lists is accepted and then crashes the game. (`lib/saveSchema.ts`)
- On a slow connection, a late answer about your login can throw you back to the menu out of a game you just started. (`App.tsx`)
- With two computers whose clocks disagree, the older of two saves can be loaded. (`lib/save.ts`)
- "Not saved" can stay up after the game has been saved. (`autosave.ts`)
- If you load a second save without reloading the page, story lines heard in the first are skipped, an arrow in the air flies on, and the last words of a ceremony can appear in the wrong game. (`barks.ts`, `combat/session.ts`, `slices/progressionSlice.ts`)
- A loaded game always begins at the same spot. The save has a place for where you stood, but nothing fills it. (`types/save.ts`)

## People and the world

- Tam has no walk or run of his own for sword and shield, and when he hurries after you, his legs still only walk. (`world/Companion.tsx`)
- Villagers cannot see a raider across a fence they could look over. (`ai/perception/VisionSensor.ts`)
- Nobody but you gets up into the castles of the other worlds, nor onto the bridge at the River Landing: everybody else knows only one floor, the ground. Tam waits before the bridge until you are down again, travelers wade through the river beside it, and a foe who is after you goes in under the hall and waits there. (`nav/grid.ts`)
- What you had built at the half-built walls near Cedric's castle, or right against the front of a castle, before the castles were set down anew may have a wall running through it now. Take such a piece down and you get half of what it cost back. (`game/claims.ts`)
- Out in the open country people know no way round anything: they go straight on along the road. Raiders and skeletons stay within 200 m of the middle of the homestead. (`nav/registry.ts`, `enemyAi/movement.ts`)
- Foes do not follow you over the edge of a place. (`realm/walk.ts`)
- Your guards go with you over the open country, but into no other place: they turn back at its edge. (`world/Defenders.tsx`, `travel/setOut.ts`)
- In the other worlds, people more than about 48 meters from you neither see nor find their way. (`ai/config/navgrid.json`)
- Horses walk straight through buildings, wild ones and your own on their way to the stable. Only the stable itself they go round. (`herd.ts`, `stalls.ts`)
- Rain and snow move along with you instead of staying where they fall. (`world/Weather.tsx`)
- A cart pushed in another world hops onto fences and low walls. (`playerPhysics/locomotion.ts`)
- The King and Queen vanish at nightfall and are back in the morning. (`world/Npc.tsx`)
- In the other worlds, when you sprint or gallop over a sharp edge onto a steep slope, you fly off the ground for a moment. (`playerPhysics/vertical.ts`)
- Forty meters past the last mountains of a world you stop in the open meadow, although nothing is in your way. The one realm will put an end to that. (`playerPhysics/collide.ts`)
- *To be looked at in play:* the old pond may glint hard and white at some angles. (`world/Terrain.tsx`)

## Slower than it could be

None of these is known to be felt; they matter as castles and villages grow.
- Every road tile and part of a person is drawn by itself, and once more for its shadow. People far away or behind you are moved as often as those in front of you. (`world/Road.tsx`, `character/RiggedFigure.tsx`)
- The whole game with all its windows is one download, fetched already on the login page. Figures come as large text files. (`App.tsx`, `hud/Panels.tsx`, `lib/obj/load.ts`)
- The glass style blurs what is behind every plate in every frame, and the look of wet ground is worked out in dry weather too. (`skins/glass/skin.css`, `world/PostProcessing.tsx`)
- Every villager who follows the daily routine looks through all trees and rocks, or the buildings, in every frame, and everybody who walks measures the way to every road tile. (`villagerRoutine.ts`, `data/road.ts`)
- Villagers and guards stay hidden until the last of about twenty other things has loaded. (`world/GameWorld.tsx`)
- Each swing of a villager's axe makes the whole list of trees and rocks anew, and all of them are set up for drawing again. (`slices/gatheringSlice.ts`, `world/ResourceNodes.tsx`)
- While villagers build, the list of buildings is replaced twice a second. (`worldTick.ts`)
- Whenever a villager thinks, every tree, rock and building is gone through, also for work that his trade or the hour rules out. (`ai/core/TargetRegistry.ts`, `ai/core/Reasoner.ts`)
- In a raid every raider goes through all buildings twice a frame, and the castle's record is copied on nearly every question. (`enemyAi/targeting.ts`, `sites/sites.ts`)
- All models that can ever be built are loaded at the start. (`preload.ts`)
- The danger of the world and the player's limits are worked out again after every small change in the game. (`difficulty.ts`, `combat/vitals.ts`)
- Holding a key to gather or build writes to the store in every frame. (`interaction/holdToAct.ts`)
- Each real change to a wall makes the walkers' whole map of the homestead anew. (`nav/grid.ts`)
- The three soldiers and the tower of one challenge are loaded and moved everywhere in the game. (`combat/ChallengeRunner.tsx`, `combat/CampaignSiege.tsx`)
- Models far away are drawn in full detail, and no pictures are packed for the graphics card. (`game/models.ts`)
- The notes in the villagers' settings are sent to every player, about 50 KB. (`ai/config/`)

## Code that asks for tidying

- Eleven files of the store and of `src/ai` import each other in a circle, which has crashed the game before. (`store/sessionReset.ts`)
- What you can interact with is one function of nearly 700 lines, and a kind it does not know is quietly treated as gathering. (`interaction/findTarget.ts`, `interaction/performAction.ts`)
- Villagers have two minds that take turns, a daily routine and the newer thinking. (`villagerRoutine.ts`, `ai/`)
- What there is to know about one kind of enemy is spread over about a dozen lists. (`data/enemies.ts`)
- Three files among the lists of facts make things happen. (`data/defenderOrders.ts`, `data/merchantDay.ts`, `data/merchantTeam.ts`)
- The slices for Tam, the story, gathering and leveling have no tests of their own, nor has the file in which villagers decide (`ai/core/Reasoner.ts`). Some 80 test files each write out the same made-up hero instead of using `src/testing/session.ts`.
- One test fails once in a long while and passes on the next run: the prisoner who goes round the open door of Richard's Jail keeps 0.2932 m from it on the way from (55, 94), and 0.3 is asked for. Something on that way is left to chance; the test should fix it, or he should keep a little further off. (`prisoners/inmates.test.ts`, "from wherever they come")
- The version on the front page is typed by hand and does not match the real one. (`stacks/AuthStack.tsx`)
- `spawn` takes ten loose values and does not hand back the enemy it made. (`combat/enemyStore.ts`)
- How guards fight and move lives in a component. Keeping one's distance from others is worked out in three ways, for villagers, guards and raiders. (`world/Defenders.tsx`, `nav/steering.ts`)
- The squire's equipment is a second copy of the villagers' rules. (`slices/companionSlice.ts`)
- The code that makes the crypt's rooms, walls and corridors is written out twice. (`dungeon.ts`)
- A change made to the store without the slices' own `set` while a save is under way is taken for saved, although it is not in that save. The siege of a stronghold makes such changes. (`store/gameStore.ts`, `strongholdSiege.ts`)
- The game's rules still borrow the dragon from a component. (`preload.ts`)
- No linter runs, and in some places a file that fails to load says nothing. (`character/useColours.ts`)
- CI does not run on `main` after a merge made by the bot, which is every pull request that nobody merges by hand: the bot's merge starts no workflow. `ci.yml` says it runs "on main itself after a merge". So two pull requests that pass alone and break together go unnoticed until the next one is pushed. (`.github/workflows/ci.yml`, `.github/workflows/auto-pr.yml`, `.github/workflows/auto-merge.yml`)

## Small wishes

Noted over the months, neither promised nor refused.
- **For what one builds:** a second arm on the Catapult Turret, road plates that quicken the step, plain names for the pieces called "Castle Piece", a market square, a well.
- **For people:** Tam with a bow, weapons for ordinary villagers, a fright when the dragon comes, guards who turn toward a raid, a court that walks, errands at the challenge grounds afterwards.
- **For your knight:** a key to eat or drink quickly in a fight, a search through all recipes at once, a pause when you switch to another window, people who speak of your calling, perks and errands that depend on it, several saves for one account, deeds among the windows one opens in play.
- **For places:** more than one dungeon, more settlements than the three, newcomers who settle there, more than six villagers with more names, broken walls at the Old Ruins.
- **Waiting for something we do not have:** the order of the original's building booklets, four further sets, deer and rabbits, a saddle for the dragon.
