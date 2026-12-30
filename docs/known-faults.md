# Known faults

What is known to be wrong and not mended yet, in plain words, with the file to begin in. Everything here was checked against the code on 2026-12-28; most of it was read in the code, not seen in the running game.

- **You mend one:** take its line out in the same pull request.
- **You find one and cannot mend it now:** add a line under its subject.
- **It is a new idea and not a fault:** it belongs in [PLAN.md](../PLAN.md), or at the end of this page if it is small.

## The ones that matter most

- A single model file that is missing or broken takes the whole world away behind an error card, instead of only that one thing. (`stacks/GameScreen.tsx`, `game/models.ts`)
- Villagers and the merchant walk straight through walls and shut gates when they find no way round. (`nav/steering.ts`, `villagerRoutine.ts`, `world/Merchant.tsx`)
- At a challenge ground, one press of the action key a step too far from a cannon or a person sends you home at once, in the middle of the challenge. (`interaction/findTarget.ts`)
- Opening the options, your deeds or the help from the pause card throws the whole 3D world away, and you wait for it to load again. If Cedric or a dragon is attacking, the attack ends without a result or a reward, Cedric's men stay on the field, and it may begin anew the same night. (`App.tsx`, `world/CedricSiege.tsx`, `world/DragonSiegeController.tsx`)
- If you leave home during a dragon's attack, the dragon hangs frozen in the sky, the villagers keep hiding, and the attack starts over when you return. (`world/DragonSiegeController.tsx`)
- When you take away a lower piece, what stood on it stays hanging in the air. (`slices/buildSlice.ts`)
- What a villager's trait does is shown only when a mouse rests on it, and one tap spends the point without asking. (`hud/VillagersPanel.tsx`)
- With a controller you cannot get through the main menu, the options or the making of a knight. (`fps/GamepadMenuController.tsx`)
- Large castle parts that should be earned at the workshop, engines among them, are also in the build list as "Castle Piece 24×21" and the like, for 6 stone each. (`data/bricks.generated.json`, `lib/setBuild.ts`)
- The castle's taxes also count the people of your settlements, who already pay there. (`slices/empireSlice.ts`)
- On a touch screen you can open the build view and set a piece down, but you cannot move, zoom or turn the view, nor turn the piece. (`build/useBuildCamera.ts`)
- When the stores cannot pay for a ruin to be raised again, the builders stand idle beside it and never go on to the next site. (`slices/villagerSlice.ts`)

## Raids, guards and raiders

- Dragons, Cedric's attack and his escape from jail each get two chances in one night, one before midnight and one after. (`dayRollover.ts`, `world/CedricSiege.tsx`, `world/DragonSiegeController.tsx`)
- While you are inside a building at home, the raiders lose you and only wander about. If you have just struck one of them, the others near him first head for an empty corner of the map, where the rooms are hidden. (`enemyAi/step.ts`)
- The skeletons of the night walk through the walls of a room and strike you in it. You cannot mark them there. (`directors/nightSkeletons.ts`, `enemyAi/movement.ts`)
- When you are knocked out, the enemies vanish in every world, not only in yours. (`combat/playerDamage.ts`)
- On the challenge grounds, people and enemies can slip through thin castle walls of the landscape. (`nav/grid.ts`)
- The raiders' ram goes for the first shut door you ever placed, even a garden door, and can end up ramming the palisade beside a gate. (`raiderRam.ts`)
- A raider who comes in on the far side of the homestead wanders about until chance brings him near you. (`enemyAi/step.ts`)
- A skeleton that chases you from far away gets stuck at the castle wall instead of walking round to the open gate. (`enemyAi/step.ts`)
- A thief shut in by water you dug runs against it forever, and the raid never ends. (`enemyAi/step.ts`)
- A thief who cannot reach your stores first breaks a pen that happens to stand in line with them. (`enemyAi/targeting.ts`)
- Where trees or rocks touch one another, a raider who runs in between them stays there, and the raid with him. In the woods at home none do. (`nav/steering.ts`)
- A rock that stands close to a table or a wall can hold somebody who walks up in between the two: their way leads through there, for the walkers' grid knows no rocks. (`nav/steering.ts`)
- A seat at a long table counts as somebody's although a yard is so narrow that no way leads to it, and so does a tavern whose door no way leads to. They eat by the fire then, but they speak of their seat or their tavern, the Roster says so too, and they work a hundredth faster for each. (`seats.ts`, `tavernAt` in `supper.ts`)
- When you stand in a stall of the stable, raiders mostly break the stable down to get at you, although the stall is open to the front. (`nav/grid.ts`)
- At home, swords reach a raider up on the wall from its foot: those of villagers who fight. (`ai/actions/meleeEngage.ts`, `bladeReaches` in `game/hitbox.ts`)
- Villagers who fight stay some seconds beside an enemy who has fallen before they turn to the next. (`ai/actions/meleeEngage.ts`)
- Shots fly through an enemy crew's engine, and it vanishes the moment its man falls. They do not know the raised floor of the Battle Dome either. (`game/solids.ts`, `game/ground.ts`)
- A rally point called while you look at a house lands behind it. (`data/defenderOrders.ts`)
- A guard who is given another trade keeps his weapon, and you cannot get it back until he is a guard again. (`slices/villagerSlice.ts`)
- While you travel, a raid at home can go on without end if your only guards stand on walls and the raiders keep out of their reach. (`directors/raidDirector.ts`)
- A raid that is settled without you leaves out the raiders' ladders, the time they need to break a wall, your powder charges and your siege engines. (`directors/raidSettle.ts`, `garrisonBalance.ts`)
- When a dragon swoops down on your home you hear Cedric's war cry, and the villager said to scream may live in a settlement far away. (`world/DragonSiegeController.tsx`)
- When the walls you built round a claimed plot away from home stand some way out from the flag, the raiders who come for it appear inside them. (`plotRaiders.ts`)
- A raider who comes up the ladder goes through the battlements of the wall, not over them. (`raiderLadder.ts`)
- A ram strikes a wall only near its middle, and a raider batters it anywhere. (`siege.ts`)
- In a castle with the Great Hall, guards on their way to a post go through the stone for a few seconds, because the walkers' map takes the narrow ways between hall and walls for closed. (`nav/grid.ts`)
- Two guards posted to the same tower or piece of wall stand in the same spot. (`guardPost.ts`)
- *To be tried in play:* raids on a young settlement may be too hard for a weak player. (`settlementRaid.ts`)

## Building and walls

- The Grand Keep cannot be turned. (`slices/buildSlice.ts`)
- The Springboard stands still. Of the small doors and windows only the Barred Door and the Window open. (`lib/movingParts.ts`, `types/world.ts`)
- The check whether your walls are closed takes gaps of about a meter for closed, takes a freely turned wall for a square one, and counts only a ring round the exact middle of the homestead. (`fort.ts`)
- The bridge of the Drawbridge Front stays half raised and cannot be let down, so nobody can walk in, though there is an opening behind it. (`lib/movingParts.ts`, `types/world.ts`)
- A roof or a wall that was laid low over an older forge or market stall is now pierced by it: both are higher since they are laid of bricks. (`data/workBuilds.ts`)
- In the build view the camera stays at one height, so its angle changes over hills. (`build/useBuildCamera.ts`)
- A castle wall laid crosswise over the end of another goes up on top of it, and leaves a way in under it, though your walls are said to be closed. Palisades no longer do that. (`slices/buildSlice.ts`, `buildables/footprints.ts`)
- On land claimed at an outlaw stronghold you can build inside the band's walls. (`slices/buildSlice.ts`)
- The list of workshop sets opens only when you look above the workbench, and once a set is laid out you cannot open the list or clear the bench. (`interaction/findTarget.ts`)
- Prompts for a site, a cart, a horse, a door or a window that stands high up appear only when you look down. (`interaction/findTarget.ts`)
- Looking from "Repair" to "Open" on the same gate while you hold the key carries the progress over. (`interaction/holdToAct.ts`)

## The siege of an outlaw stronghold

- The game offers one engine and may set up another, counts engines that no longer fit, and keeps asking when there is no room left. Where there is no room for a camp at all, it does not say so. (`strongholdSiege.ts`)
- A gatehouse that has been battered down shows as a yellow building plan with stakes instead of rubble. (`world/SiteAssembly.tsx`)
- While you are storming the stronghold, the way home still says that you give up the siege. (`interaction/findTarget.ts`)
- The shots of your hired crews also smash your own ram when it is left standing at the gate. ([A question for David](../PLAN.md#questions-for-david).) (`siege.ts`)
- The place for the camp is chosen once and kept, even if you build on it later. (`strongholdSiege.ts`)

## Richard's challenges

- In the third, the cannon can be built right on its mark, without ever being pushed. (`game/campaign.ts`)
- In the fourth, you can walk straight through Cedric's rolling tower. (`game/solids.ts`)
- In the fourth, cannon and catapult stay standing on the road during the ring riding, and afterwards. (`game/campaign.ts`)
- Richard's own cannon, catapult and workbenches fall to a single shot from an engine nearby. Once the challenge is over, they never come back. (`data/buildables/catalog.ts`)
- What a challenge sets up can stand inside something you built on that spot. (`game/campaign.ts`)
- During the first, you cannot work on your own sites near the castle's drawbridge. (`interaction/findTarget.ts`)
- The ring race on the fourth ground cannot be won: the five rings stand about 150 meters apart, and each is gold for only 1.2 seconds. (`challengeModes.ts`)

## Windows, words and controls

- With a gamepad or on a touch screen there is no way to give guards orders, record a foe, change the camera or enlarge the small map; on a gamepad none to mark enemies or to build either. (`data/gamepadInput.ts`, `hud/TouchMenu.tsx`)
- A controller that the browser does not list first does nothing. (`combat/CombatController.tsx`)
- Windows in the game are not announced to screen readers and do not hold the keyboard's focus, and the villagers' color squares cannot be reached with the keyboard. (`hud/PanelFrame.tsx`, `hud/NpcEquipPanel.tsx`)
- The travel map shows no picture of the six challenge grounds. (`data/worlds.ts`)
- The small map is blurry on sharp screens and shows no trees or rocks in your settlements. (`hud/Minimap.tsx`)
- The names of friends show through walls and hills. (`fps/aimReadout.ts`)
- Any number of sounds can play at once, which makes a wall of noise in a big fight. (`lib/audio.ts`)
- On a phone the quest log and the equipment window are only squeezed to fit. (`styles/kk-responsive.css`)
- If you put the Collection Book on the same key as the emotes, it moves back to O at the next start. (`data/keybinds.ts`)
- The map key still changes the size of the map while a window is open over it. (`hud/Minimap.tsx`)
- The experience bars of guards and of Tam have no numbers. (`hud/VillagersPanel.tsx`)
- When somebody at court tells their story, the subtitle shows half hidden behind the window with the same words. (`hud/HUD.tsx`, `hud/DialoguePanel.tsx`)
- During a knighting the offer to claim land can still show, and be accepted. If the game is closed then, you keep the rank but never see the ceremony again. (`inPlay.ts`, `slices/progressionSlice.ts`)
- If the small figure in a window fails to draw, the picture freezes and nothing is said. (`character/RotatablePreview.tsx`)
- If a window fails at the very moment you close it, the whole game is replaced by the error page. (`hud/Panels.tsx`)

## Saving and starting again

- If a download fails once, some engines, workshop bricks, the dragon or the menu's marks stay missing until the page is loaded again. (`lib/propRig.ts`, `lib/rigParts.ts`, `lib/setBuild.ts`, `world/DragonOmen.tsx`, `ui/KkIcon.tsx`)
- A save that is damaged inside one of its lists is accepted and then crashes the game. (`lib/saveSchema.ts`)
- On a slow connection, a late answer about your login can throw you back to the menu out of a game you just started. (`App.tsx`)
- Play time goes on counting while the game is hidden in another tab. (`stacks/GameScreen.tsx`)
- With two computers whose clocks disagree, the older of two saves can be loaded. (`lib/save.ts`)
- "Not saved" can stay up after the game has been saved. (`autosave.ts`)
- If you load a second save without reloading the page, story lines heard in the first are skipped, an arrow in the air flies on, and the last words of a ceremony can appear in the wrong game. (`barks.ts`, `combat/session.ts`, `slices/progressionSlice.ts`)
- A loaded game always begins at the same spot. The save has a place for where you stood, but nothing fills it. (`types/save.ts`)

## People and the world

- Tam has no walk or run of his own for sword and shield, and when he hurries after you, his legs still only walk. (`world/Companion.tsx`)
- Villagers cannot see a raider across a fence they could look over. (`ai/perception/VisionSensor.ts`)
- Each time you come home, some villagers start again from their doorsteps instead of where they were. If your merchant was not at the stall when you left, they earn nothing until you are back. (`world/Villagers.tsx`, `slices/villagerSlice.ts`)
- Nobody but you gets up into the castles of the other worlds, nor onto the bridge at the River Landing: everybody else knows only one floor, the ground. Tam waits before the bridge until you are down again, travelers wade through the river beside it, and a foe who is after you goes in under the hall and waits there. (`nav/grid.ts`)
- What you had built at the half-built walls near Cedric's castle, or right against the front of a castle, before the castles were set down anew may have a wall running through it now. Take such a piece down and you get half of what it cost back. (`game/claims.ts`)
- In the other worlds, people more than about 48 meters from you neither see nor find their way. (`ai/config/navgrid.json`)
- Horses walk straight through buildings, wild ones and your own on their way to the stable. Only the stable itself they go round. (`herd.ts`, `stalls.ts`)
- Rain and snow move along with you instead of staying where they fall. (`world/Weather.tsx`)
- A cart pushed in another world hops onto fences and low walls. (`playerPhysics/locomotion.ts`)
- The King and Queen vanish at nightfall and are back in the morning. (`world/Npc.tsx`)
- In the other worlds, when you sprint or gallop over a sharp edge onto a steep slope, you fly off the ground for a moment. (`playerPhysics/vertical.ts`)
- Forty meters past the last mountains of a world you stop in the open meadow, although nothing is in your way. The one realm will put an end to that. (`playerPhysics/collide.ts`)
- Gold that you pay for something, such as more land or a shield, is taken off the gold you have earned in all, in your deeds and for Golden Fortune. What you buy at the market is not. (`addItems` in `slices/inventorySlice.ts`)
- The distance in your deeds goes up while you only push against a wall. (`playerPhysics/locomotion.ts`)
- *To be looked at in play:* the old pond may glint hard and white at some angles. (`world/Terrain.tsx`)

## Slower than it could be

None of these is known to be felt; they matter as castles and villages grow.
- Every road tile and part of a person is drawn by itself, and once more for its shadow. People far away or behind you are moved as often as those in front of you. (`world/Road.tsx`, `character/RiggedFigure.tsx`)
- The whole game with all its windows is one download, fetched already on the login page. Figures come as large text files. (`App.tsx`, `hud/Panels.tsx`, `lib/obj/load.ts`)
- The glass style blurs what is behind every plate in every frame, and the look of wet ground is worked out in dry weather too. (`skins/glass/skin.css`, `world/PostProcessing.tsx`)
- Every villager who follows the daily routine looks through all trees and rocks, or the buildings, in every frame, and everybody who walks measures the way to every road tile. (`villagerRoutine.ts`, `data/road.ts`)
- Villagers and guards stay hidden until the last of about twenty other things has loaded. (`world/GameWorld.tsx`)
- Each swing of a villager's axe makes the whole list of trees and rocks anew, and all of them are set up for drawing again. (`slices/gatheringSlice.ts`, `world/ResourceNodes.tsx`)
- While villagers build, the list of buildings is replaced twice a second, and whether the walls are closed is worked out again each time. (`worldTick.ts`, `fort.ts`)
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
- The conversation window and the roster are each nearly 600 lines with special cases for single people. (`hud/DialoguePanel.tsx`, `hud/VillagersPanel.tsx`)
- The slices for Tam, the story, gathering and leveling have no tests of their own, nor has the file in which villagers decide (`ai/core/Reasoner.ts`). Some 80 test files each write out the same made-up hero instead of using `src/testing/session.ts`.
- One test fails once in a long while and passes on the next run: the prisoner who goes round the open door of Richard's Jail keeps 0.2932 m from it on the way from (55, 94), and 0.3 is asked for. Something on that way is left to chance; the test should fix it, or he should keep a little further off. (`prisoners/inmates.test.ts`, "from wherever they come")
- The version on the front page is typed by hand and does not match the real one. (`stacks/AuthStack.tsx`)
- `spawn` takes ten loose values and does not hand back the enemy it made. (`combat/enemyStore.ts`)
- How guards fight and move lives in a component. Keeping one's distance from others is worked out in three ways, for villagers, guards and raiders. (`world/Defenders.tsx`, `nav/steering.ts`)
- The squire's equipment is a second copy of the villagers' rules. (`slices/companionSlice.ts`)
- The code that makes the crypt's rooms, walls and corridors is written out twice. (`dungeon.ts`)
- A change made to the store without the slices' own `set` while a save is under way is taken for saved, although it is not in that save. The siege of a stronghold makes such changes. (`store/gameStore.ts`, `strongholdSiege.ts`)
- The game's rules still borrow the dragon from a component. (`preload.ts`)
- No linter runs, and in some places a file that fails to load says nothing. (`hud/DyeRack.tsx`, `hud/PaintJailPanel.tsx`)
- CI does not run on `main` after a merge made by the bot, which is every pull request that nobody merges by hand: the bot's merge starts no workflow. `ci.yml` says it runs "on main itself after a merge". So two pull requests that pass alone and break together go unnoticed until the next one is pushed. (`.github/workflows/ci.yml`, `.github/workflows/auto-pr.yml`, `.github/workflows/auto-merge.yml`)
- The older windows ask for a font the game does not bring along. (`styles/kk-tokens.css`)

## Small wishes

Noted over the months, neither promised nor refused.
- **For what one builds:** a second arm on the Catapult Turret, road plates that quicken the step, plain names for the pieces called "Castle Piece", a market square, a well.
- **For people:** Tam with a bow, weapons for ordinary villagers, a fright when the dragon comes, guards who turn toward a raid, a court that walks, errands at the challenge grounds afterwards.
- **For your knight:** a key to eat or drink quickly in a fight, a search through all recipes at once, a pause when you switch to another window, people who speak of your calling, perks and errands that depend on it, several saves for one account, deeds among the windows one opens in play.
- **For places:** more than one dungeon, more settlements than the three, newcomers who settle there, more than six villagers with more names, broken walls at the Old Ruins.
- **Waiting for something we do not have:** the order of the original's building booklets, four further sets, deer and rabbits, a saddle for the dragon.
