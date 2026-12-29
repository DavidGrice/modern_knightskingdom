# Feature Plan — Waves 62 onward

**Status: IN PROGRESS — see the Progress log below for what has shipped.** Written 2026-10-31, the day
[`CLEANUP_PLAN.md`](./CLEANUP_PLAN.md) closed, on `main` at 74a9dd3. The owner's brief: **"Grow + fix", large** — an
ambitious plan of about fifty heavy-hitting items, whose first wave clears every bug still logged open in
[`ROADMAP.md`](./ROADMAP.md). ROADMAP's *Reconciled status* section stays the one list of open items; this file says
which of them are being built, in what order, and why.

**How it was made.** Four read-only readers re-checked all 120 open items against the code (ROADMAP's 103-item backlog,
the bugs and decisions logged since, CLEANUP_PLAN's open questions and unscoped gaps), surveyed the depth of every
system, and audited the assets against the original game's extraction. Three planners then drafted complete plans from
different angles — the player's journey, engineering leverage, ambition — and a judge scored them and merged the
strongest. Three skeptical verifiers checked every item's premise against the code and caught real errors (see *Facts
this plan rests on*, at the end); a completeness critic checked coverage, order and sizes; an editor applied all of it;
and the owner answered the decisions that shape the design.

**How to use this file.** One wave is one PR. A pushed branch opens a PR that auto-merges once CI passes, so push only
what is verified. For each wave, the method the cleanup proved:

1. *Research first.* Re-read the item against the code as it is now — the file:line references here are from 74a9dd3.
   If a premise no longer holds, rescope in the PR and say so.
2. *Implement* on the seams the cleanup left: the store slices, the directors, `combat/kill.ts`, `interaction/`,
   `playerPhysics/`, the settlements registry, the effect tables.
3. *One evidence pass:* `tsc`, the unit tests (`npm run test:unit`, a CI gate from wave 63.1), `next build`, and a live
   headless probe on production builds of `main` and of the change side by side (CLAUDE.md's launch flags are
   mandatory). Measure a bug on `main` before fixing it.
4. *One read-only review round* (three reviewers at most). Anything new and minor that turns up late is logged in
   ROADMAP.md as its own item, not fixed in place.
5. *In the same PR:* add the wave to this file's Progress log and retag the ROADMAP entries it closes.

## Progress log

Kept current per PR, newest last, so a fresh session never has to reverse-engineer state from `git log`.

- **#286 — plan merged** (docs only): this file; in ROADMAP, a pointer here, OPEN-053, OPEN-071 and OPEN-080 retagged closed
  (they closed during the cleanup), OPEN-004 unblocked and OPEN-013's premise corrected; CLEANUP_PLAN.md marked complete.
- **#287 — Wave 62.1** (F-01, F-17): the directors' state is module state (`game/directors/state.ts`), reset at a session
  start, not at a remount — a raid outlives Options/Stats, and a load ends one unpaid (BUG-8726); a knock-out with raiders
  standing marks the raid lost, and it resolves with no reward ("The raiders had the field"). Premises held, two adapted:
  the cooldown already starts with the raid, so a lost raid keeps it running rather than starting one; and an away
  knock-out marks the raid lost too, since its clear takes the home raid as well. ROADMAP: BUG-8726 retagged fixed, F-17
  logged fixed. Measured on main: Options after dusk left 3 raiders unresolved and the ram and ladder active; Stats within
  dusk started a second raid (6 raiders); a knock-out paid plank/stone/iron ore 4/4/2 and 60 XP.
- **#288 — Wave 62.2** (F-02, F-13): one list of what the world stands, by world (`game/fixedSolids.ts`: the camp's
  walls, `drawnSolids` — the huts as turned boxes and the signpost — and `standingSolids` — the trees and rocks as
  circles), read by the player's collision, the grid and line of sight; the huts and the signpost now stop the player,
  every walker the grid or a raider's path step drives, and a sightline (BUG-8614). Trees and rocks stay out of the grid, as F-02 allowed: measured on main,
  stamping them sent 24 of 49 trees' and 12 of 13 rocks' gatherers to a cell 1.9-3.3 m off and left a rock with no
  anchor — so walkers steer round them (`nav/steering.ts`'s `steerRound`, in `navSteer` and the raiders' path steps).
  The huts' stamp blocked Beda's cell: she stands at (-35.5, 41.5) now. The merchant's wide mask reads the same lists,
  his ways unchanged. F-13: the collision passes over the cart the player pushes or has hitched (OPEN-025). ROADMAP:
  BUG-8614 retagged fixed, OPEN-025 closed and logged fixed. Measured on main: the player walked through the huts and
  the signpost in 12 of 12 walks, a `navSteer` walker through a trunk in 12 of 12, sightlines through both huts clear; a
  pushed cart stopped him after 1.05 m.
- **#289 — Wave 62.3** (F-03, F-04): the merchant's team steps at a lone horse's cadence. RiggedProp's gait clock
  moves on once a frame (`stepGait`); before, the standalone block and the team's block each advanced it, so the team
  stepped at twice the cadence (BUG-8640). The rig chart's back-right roles for oc6095b3 are corrected in code
  (`lib/rigParts.ts`'s `ROLE_FIXES`, keyed by asset id, laid over the generated chart by `partRolesFor`): two tails, two
  upper legs, two lower legs. The tails swish per side. When his trading window opens the merchant now steps up the last
  of his half metre at his own pace and turns over his first steps (`data/merchantDay.ts`'s `settleOnSpot`: three times
  the angle left, a second; set on the spot within 1 cm) instead of snapping (BUG-8657). Premises held, with two
  corrections. On main the turn is 97.8 degrees, not 155: the cart fix already brought him in from the west, as the
  entry foresaw. And a merchant brought into his window by the clock (out of hiding, a load, a long frame) is still set
  on his spot, because the ease alone would have walked him in from the road's end. ROADMAP: BUG-8640 and BUG-8657
  retagged fixed. Measured on main (`w623_measure.mjs`, deterministic frames): every team leg at 2.00x RiggedProp's rate
  for its speed (9.44 rad/s at gaitSpeed 1.4), a lone horse at 1.00x, and both tails swinging through a leg's 1.1 rad.
  In the window's first frame he turned 97.8 degrees and hopped 0.488 m, and his team jumped 0.468 m.
- **#290 — Wave 62.4** (F-05): the card trees of eight destinations stand cut out instead of on opaque white or red
  cards (BUG-8219). They are bake materials, not PropModel's or setBuild's: one per card sprite (spr171, spr172, spr178-183,
  spr191, spr197), each a 3-channel PNG on one exact background colour the original game keyed out. `lib/cardCutout.ts` keys
  the corner colour to alpha 0 (filled with the kept pixels' mean, so no fringe) on a DataTexture copy of the map,
  alpha-tested at 0.5; `templateBake.ts`'s `CARD_TREE_MESHES` names the 30 meshes by destination, keyed by material,
  so decals, glass and water are untouched. Premises held, with two corrections: the texture is not a greyscale mask
  like l606400's and has no alpha to test, so PropModel's `fixAlphaMasks` was not lifted and a colour key was written
  instead; and CLN-22's thin-mesh count misses the trees (a card primitive spans the whole map), so the probe counts
  upright textured meshes with a green sprite on a one-colour background. ROADMAP: BUG-8219 retagged fixed; the trees
  this uncovered standing upside down logged as a new entry. Measured on main (`cln22_cards_probe.mjs`, all 14
  destinations): 30 card trees in 8 destinations (none at the challenge grounds), all 30 drawn opaque, 0% alpha.
- **#291 — Wave 62.5** (F-06): crash boundaries and an error log. A class boundary (`components/ui/ErrorBoundary.tsx`)
  round the panel dispatcher closes a panel that throws, with a notice, and the game goes on; round the Canvas it puts up
  "The World Has Faltered" with Reload, gives the pointer back and stops the autosave. A frame that throws never reaches
  React, so `FrameWatch` (`game/frameWatch.ts`, the world Canvas's own first and last useFrame) turns three failed
  frames in a row into a throw the scene's boundary sees. `app/error.tsx` and `global-error.tsx` catch the rest. The error log
  (`lib/errorLog.ts`: the last 20 with stacks, localStorage `kk_errors`, `window.__kkerrors`) takes the window's error
  and unhandledrejection and every boundary's catch. Crash hooks `__kkcrash.panel`/`.frame` (`game/crashTest.ts`, on
  production builds per OD-14). The recovery writer (`lib/recovery.ts`) is F-08b's no-op hook. Premises held, with three
  adaptations: React renders a tree that threw once more before its boundary takes the error, so a crash hook holds until
  set back rather than firing once; the probe harness `kk.mjs` already listened for `pageerror`; and BUG-8746's hunt (four
  runs on a development build, two on `main`) met no error at all, so #177 closes as captured on recurrence, the merchant
  left as he was. OD-17: the dead `'commands'` PanelId is gone. ROADMAP: BUG-8746 closed, OPEN-079 retagged closed, the
  crash fix logged fixed. Measured on main (`w625_crash.mjs`): a panel's throw white-screened the app (Next's
  "Application error", 0 frames); a frame's left the canvas up at 0 frames a second, 129 page errors in a few seconds;
  nothing logged anywhere.
- **#292 — Wave 63.1** (F-07): `npm run test:unit` is a step of CI's required "Typecheck & build" job, so a failing
  test now blocks the merge (OD-11); `vitest.config.ts`'s header and CLEANUP_PLAN.md's open question say so. Shown on the PR
  itself: its first commit carried one deliberately failing test, and the job failed and held the merge; the second commit
  took it out.
- **#293 — Wave 63.2** (F-08a): a save that fails is never silent. `persistSave` answers `{ ok }` or `{ ok: false,
  problem }` (a 500, a 413, signed out, unreachable, a guest's storage full or closed); Save & Quit leaves only on a
  written save (`game/autosave.ts`'s `saveAndLeave`), otherwise the pause menu shows "Not Saved" with the reason, Retry,
  Quit without saving and Back; the autosave is one timer re-armed after each try (`startAutosave`): 20 s, and after a
  failure 5, 10, 20 … at most 160 s, with a "Not saved · retrying" chip on the HUD until a save goes through. Premises
  held (line numbers moved: the autosave at GameScreen.tsx:222-231, saveAndQuit at :240-248); wave 62.5's
  `worldFailed` now stops the one timer, and a try in flight as it stops arms no other. ROADMAP: the defect logged
  fixed (it had no entry); a markSaved race the clock now hides logged for F-08b. Measured on main (`w632_save.mjs`):
  Save & Return with the PUT answered 500 or 413 went to the menu with no Continue and no word, the session lost; a
  guest with storage full the same, the autosave failing unseen; the autosave PUT every 20 s against a 500, nothing shown.
- **#294 — Wave 63.3** (F-08b): closing the tab never loses play. As the tab goes out of sight, or at pagehide if it did
  not first, the save is flushed whatever has changed (`game/autosave.ts`'s `flushOnLeave`, `lib/save.ts`'s
  `flushSave`): a guest's to `kk_guest_save` at once; a signed-in player's to a shadow copy (`kk_shadow_<id>`) and, at
  60 KiB or less, a `sendBeacon` to a new `POST /api/save` (PUT's own handler). Every save carries `savedAt`; `fetchSave`
  takes up a shadow only if it passes `parseSave` and is newer than the server's, and PUTs it on. A boundary's catch
  writes `kk_recovery_<id|guest>`, never the main key, and the menu offers "Restore recovered session" when it is newer
  — never loaded by itself. OD-12: the clock's mirror no longer marks the save dirty, and neither does the playtime
  tally. Absorbed from 63.2's review: Save & Quit with a save that cannot be put together shows Not Saved ("the game
  could not put it together") instead of hanging; the chip and the backoff are module state, kept behind Options and
  Help and reset at a session start; and the markSaved race the clock had hidden (a change counter: `saveMark`,
  `markSaved(mark)`). Premises held, with four corrections: no `savedAt` existed, so `toSave()` stamps one; the clock
  was not alone in marking an idle save — `flushStats` did every 4 s, measured, and is quiet too; `fetchSave` takes the
  account; and three saved changes never marked the save, the clock having covered for them — stabling a horse, a
  defender's mount (now `villagerSlice.ts` actions that mark it) and a crop coming ready (`tickPlots`). The flush and the
  recovery writer last while the game is on the screen stack (`game/sessionFlush.ts`), not the game screen's mount,
  which Options, Stats and Help replace. ROADMAP: the three 63.2 entries retagged fixed, F-08b logged fixed. Measured
  on main (`w633_flush.mjs`, `w633_dirty.mjs`): 6 PUTs in 120 s idle (the change 0); `dirty` set 45 times a minute idle (30 clock, 15 tally; the
  change 0); gold changed then the tab left — nothing written, guest or signed in; a crash left no recovery; a save is
  ~19.8 KB with six villagers and ten blueprints, plus ~86 B a wall: past the beacon's 60 KiB at about 480 pieces.
- **#295 — Wave 63.4** (F-09): a save taken while a building or the Grand Keep is carried keeps it. `buildSave`
  (`store/persistence.ts`) writes the carried piece back into its copy of `buildings` where it was picked up, and a
  carried keep as `cancelMove` rebuilds it (`{ x, z, ...carriedKeepExtra }`, which reaches it through `SaveLeaves`);
  only the serialised copy is patched, so every writer (autosave, Save & Quit, the tab-close flush, the recovery slot)
  is covered and the live carry is set down once. `buildSave` stamps `SAVE_VERSION`, `SaveGame.version` is a `number`,
  and `lib/saveSchema.ts` has an empty `SAVE_MIGRATIONS` and `migrateSave`, which `checkSave` runs on an older save;
  the `UNPERSISTED_SAVE_KEYS` comment is right now. OD-17: the dead `stabled`/`mounts` store copies are gone — still
  dead after 63.3's `stableHorse`/`setDefenderMount`, which write `riding.ts`'s leaf module — and the two keys are
  written by `buildSave` from it after the table (so they move to the end of the JSON) and stay optional, so old saves
  load; `SaveGame.playerPos` is documented as optional legacy. Premises held, with one adaptation: `movingBuilding` is
  store state but not persisted, so `buildSave` takes it through a `SaveSource` type rather than `SaveLeaves`. ROADMAP:
  the defect logged fixed (it had no entry); a carried keep losing its `y` (always 0 today) logged. Measured on main
  (`w634_carry.mjs`): carrying the keep, the autosave, the flush and Continue all had no keep (1 building of 2,
  `keep: null`); carrying a wall, the wall gone from all three.
- **#296 — Wave 64.1** (F-10a): input truth. The Collection Book defaults to O (`data/keybinds.ts`; it shared G with
  the emote wheel, and the hotkey switch obeys the first action on a code, so it had no key); `loadSettings` merges the
  stored map through `mergeStoredKeybinds`, which moves it to O only where the stored map still has it on the emote
  wheel's key and O is free — a deliberate rebind of either is kept. Options' rebind row warns "Also bound to …"
  (`keybindConflicts`). `interactLabel`/`clickHoldLabel` take the rebind tables (`Bindings`) and name the bound key or
  pad button; new `attackLabel`/`blockLabel`; `SWAP_HINT` is `swapHint(slot, device, bindings)`; How to Play is
  `helpSteps(bindings, device)` (its wrong "hold E" to gather is "hold left-click" on a keyboard); `MenuTabs`, the
  Satchel's Controls line and the Photo Mode hint read the keybinds; the HUD reads the prompt's key back with
  `splitPrompt`, which keeps two-word labels whole. `showTouchControls` makes Prompt style decide the on-screen
  controls: Touch shows them, Keyboard/Gamepad hides them where a mouse is there (never on a touch-only device), Auto detects. Premises held (GameScreen's line numbers had
  moved; the switch is unchanged), with one correction: the plan's "rebinding interact changes SWAP_HINT" cannot hold —
  the toast names aim/draw, not interact — so it follows the device and the pad's attack/block bindings. ROADMAP: a new
  fixed entry (the collision had none); OPEN-084 and OPEN-085 closed; the keyboard interact row's stale "Hold to
  Gather" label logged. CLEANUP_PLAN.md's KeyG question marked settled. Measured on main (`w641_keys.mjs`): G opens
  the emotes and O nothing with the defaults and with a stored collision; with interact on Z the Satchel and How to
  Play still name E; the crossbow says "RMB to aim" on Gamepad; pinned Touch shows no touch controls.
- **#297 — Wave 64.2** (F-10b): Escape closes Options, Credits and How to Play. A shared hook,
  `components/stacks/useStackEscape.ts`, pops the screen on Escape, as Back does — not while a key or pad rebind is
  listening (that Escape still cancels the rebind), not on an Escape a rebind row has already taken
  (`defaultPrevented`), not on a held key's repeats. The pad's rebind row now holds the listening state like the
  keyboard row (it never did, so the hook alone would have closed Options under it), and that state is a count, not
  one boolean (`holdRebindListening()`): two rows can listen at once, and the first to stop cleared the second's
  (found in review). The Sound tab's "Music & ambience"
  slider reads "Ambience" (OD-13). Premises held (line numbers moved with wave 64.1), with one correction: the pad row
  was not covered by `isRebindListening()`. ROADMAP: a new fixed entry (none existed); OPEN-078 closed; OPEN-103 closed
  as decided by OD-13; logged that the Ambience slider's `musicVolume` is read by nothing. Measured on `main`
  (`w642_escape.mjs`): Escape leaves Options, Credits and How to Play open, from the menu and from the game.
- **#298 — Wave 64.3** (F-11): blast kills are paid by who fired (OD-04). A `Cannonball` carries `byPlayer`
  (`fireCannon(cannon, byPlayer, aimYaw?)`): true from the crew's click (`locomotion.ts`) and the "fire" interaction
  (`performAction.ts`), false from `Emplacements.tsx`, a posted defender or not; `explodeBall` settles the player's
  shot as `cannonball` and an engine's own as a new cause, `emplacement`, with its own `RULES` row in
  `combat/kill.ts`. The cannonball and charge rows pay `KIND_XP`, the purse and Cedric's final stand; the emplacement
  row keeps the old 20/30 and hands over the purse; all three say "<kind> blasted!" from `KIND_LABEL`, with the
  haul. `detonate` says "💥 The charge goes off!" before the kill lines it now has. Premises held (every line
  reference still true), with three adaptations: the split is a separate cause rather than a flag the rules read, so
  `RULES` stays one row per cause; Cedric's line is "Cedric the Bull blasted!" (his `KIND_LABEL`, as the blade's
  line has it); the arena tally stays off, as the plan says (the arena cannot be claimed). ROADMAP: the open decision
  "what a cannon or a charge kill is worth" is now a decided-and-fixed entry, its table kept; logged that a home
  engine the player crews is also fired by the emplacement loop. CLEANUP_PLAN.md's blast-kill question marked
  settled. Measured on main (`w643_blast.mjs`): a crewed shot that killed Cedric's final stand read "Bandit
  blasted!", paid 35 combat XP and no purse, and the rebellion went on; an emplacement's kill of a bandit read
  "Bandit blasted!" with no purse.
- **#299 — Wave 64.4** (F-12): King Leo's fourth lore line shows the words its clip speaks, "Ignore Cedric! Let me see
  Richard's new recruit!" (`data/cast/court.ts`), not Richard's "Did you keep up alright? … the evil Cedric the Bull"
  (c1s01t4a, never imported). The id `lore_richard_cedric` keeps its name. A committed table,
  `data/loreTranscripts.generated.json`, holds each of the 11 lore audio ids' source clip and its transcript, verbatim
  (Windows-1252 decoded). It was generated once by the local `scripts/cln-tools/w644_gen_lore_transcripts.mjs`, which
  also checked each served WAV byte for byte against its clip. `loreTranscripts.test.ts` checks every lore line
  against it (curly apostrophes and whitespace normalised; one exception, Leo's "Do do you" stutter) and that table
  and lines cover exactly the `lore_*` sounds. Premises held: the copy script's `loreMap` now sits at :245-257, the
  other ten pairs match, and the served `lore_richard_cedric.wav` is byte-identical to `c1s04t1a.wav`. Nobody listened:
  the owner confirms the voice by ear once. ROADMAP: a new fixed entry (none existed); I42's comment in court.ts
  corrected. Measured on main (`w644_lore.mjs`): step 4/4 asks for `lore_richard_cedric` and shows "Did you keep up
  alright? … the evil Cedric the Bull."
- **#300 — Wave 64.5** (F-16): the same-market haggle floor (OD-07). `buyQuote` (`data/pricing.ts`) takes the offer (`{
  item, qty, price }`) and, for an item the merchant buys back (`SELL_PRICES`), floors the lot at `sellQuote(item,
  qty, +25%, haggle) + qty`: a gold a unit above what the same market pays at the player's current haggle at its
  dearest (`MARKET_SENSITIVITY`, the pressure's cap). The ceiling, not the pressure of the moment: the review showed a
  floor at the moment's pressure beaten by buying a flooded market up a lot at a time and selling it all back at +25%
  (on `main`, `w645_flood.mjs`: the Wit-10 iron bar +265 a round). G-31's regional multiplier must lift this ceiling
  with it. Wit stays uncapped; cross-market profit stays. The store's `buyOffer` (so `buyGuildOffer` too), `ShopPanel`'s and `GuildPanel`'s
  tickets all pass the same offer, so a ticket is what the purchase takes. Premises held (the line references still
  true; Wit's points are in `data/playerAttributes.ts`), with one adaptation: the floor reaches the guilds' stores as
  well, since a guild's purchase is a `buyOffer` on the same market pressure, and three guild bulk rows already printed
  gold at Wit 0 (stone ×8 for 14, cooked fish ×4 for 16, fish stew ×2 for 20; sold back for 17, 21, 22), which now cost
  28, 29 and 30; plank ×6 goes from 14 to 21 and the Brotherhood's iron bar ×3 from 30 to 33; the merchant's own stock
  at Wit 0 on a market at rest is unchanged. Tests: a property test in `pricing.test.ts` (every resold merchant and
  guild offer, Wit 0 to 1,000,000, every perk set, 11 market pressures, against the ceiling's payout) and
  `store/slices/inventorySlice.test.ts` (5,760 buy-then-sell loops through the real store: gold never rises, the charge
  equals the ticket; and a flooded market bought up to its cap then sold all at once, three rounds: every round
  loses). ROADMAP: a new fixed entry (none existed); CLEANUP_PLAN.md's haggle-cap question marked settled.
  Measured on main (`w645_loop.mjs`, the shop panel's own Buy and All buttons, Wit set through the store hook): gold
  rose in 12 of 20 loops — at Wit 10 by 1-3 gold, at Wit 25 by 3-15 (every offer at 1 gold), at Wit 100 by 9-39.
- **#301 — Wave 65.1** (F-14): the world keeps living in build mode and behind panels (OD-08); paused or in a ceremony
  it stops. `game/worldTick.ts` gains the gate (`worldTickOwner`: the controller's frame, the ticker's, or no one's),
  a once-a-frame claim (`beginWorldFrame`, `claimWorldTicks`), the sweep's countdown as module state (`sweepDue`; a
  session start still sweeps at once) and `tickWorldHeld`; a new always-mounted `components/world/WorldTicker.tsx`
  (frame priority -1, so it runs first and opens each frame) runs them while build mode or a panel holds the
  controller, from the published `playerState`; the controller keeps its two call sites, each behind the claim.
  Premises held (after CLN-26 `frozen` is PlayerController.tsx:102, `tickWorldFrame` still :130, the sweep :140-144;
  GameWorld is `components/world/GameWorld.tsx`, its swap still :131). Adapted by the audit: the fishing bite cycle is not run in a held frame (a bite nobody can answer would
  only toast "The fish got away!" every few seconds; the line waits, as on main); the build challenge's countdown is
  (its deadline was always wall-clock, so "Time's up!" is now said on time). No villager works a challenge ground, a
  ghost's `evalPlacement` never looks at villagers, and nothing marks the save more than once a sweep. Tests: five in
  `worldTick.test.ts` (the gate over 16 flag sets; one owner a frame; never twice; one countdown across remounts; the
  held frame). ROADMAP: a new fixed entry (none existed) and a logged one (the build challenge's clock runs through a
  pause, and its countdown hides in build mode); CLEANUP_PLAN.md's world-ticks question marked settled. Measured on
  main (`w651_build_ticks.mjs`, a crop with 1,000 s to grow): 10 s of open world grew it 10.00 s, 60 s in build mode
  0.00 s (a tree due back 5 s in still felled), 20 s behind the inventory 0.00 s, 10 s paused 0.00 s.
- **#302 — Wave 65.2** (F-15): destination hillsides walk smoothly and the eye stops trailing climbs (OPEN-063,
  OPEN-064). `playerPhysics/vertical.ts` gains `floorCarry`, which tells a slope from a step by the floor's continuity
  (this frame's floor against last frame's over the distance moved: a grade no steeper than 1.5 that turned by no more
  than 0.5 since last frame carries on; more than `STEP_UP` in a frame, or a move of more than 1 m, never does), and
  `fall` lets the grounded eye ride the floor's own rise or fall where it carries on; `locomotion.ts`'s `walk` uses it
  as `onOpenGround` at a destination, and `PlayerController` keeps its `FloorTrack`. Premises held (on the base,
  locomotion's `onOpenGround` :211, vertical.ts's `fall` :6, ledge test :15 and lerp :32, floorUnder floor.ts:86-121;
  the top raycast hit against the whole bake is templateGround.ts:59-60, `raycastGroundY`, reached through
  `destinationGroundY` :99). Adapted: the plan's cheap alternative (a raycast against ground-only materials) does
  not hold — `w652_groundmats.mjs` found the ground's own materials hold thousands of drops over 0.55 m (cliffs and
  terraces), so they cannot tell a slope from a ledge — and the plan's asymmetric follow (fast up, max-lag clamp) gave
  way to the eye riding a slope's own rise: a faster lerp only shortens the lag and its clamp would pop every step and
  mount, where carrying the rise removes the lag on a slope and leaves steps and mounts eased as before. The first move
  from a standstill has no grade to keep and is taken as a slope if no steeper than 1.5 (found live: a sprint started on
  a 1.2 grade otherwise launched off it, on `main` too). Review round: the back key reverses the walk in one frame, so
  turning back on a hill flipped the kept grade and launched the player (on `main` too); `floorCarry` now also forgets
  the grade when the heading turns more than 18° (`HEADING_KEEP`). Tests: fourteen in `playerPhysics/vertical.test.ts`
  (slopes at every speed on a jittering clock; reversals and turns across a slope; stairs, ledges, relocations and
  too-steep grades never carried; with `fall`: no falls and the eye on its place down and up a slope and turning back
  mid-climb, a step eased, a battlement dropped at once). ROADMAP: OPEN-063 and OPEN-064 closed and a new fixed entry
  (none existed), plus two "Seen, not fixed" entries: a sprint over a sharp brow onto a steep downhill still launches
  (as on `main`), and Photo Mode's free-fly leaves the player wherever the camera stopped, through any wall (for the
  Walls That Hold arc). Measured on main (`w652_slope.mjs`, template-02): walking down a 0.48 grade airborne in 125 of
  153 frames in 7 falls, sprinting 82 of 88 in 3; sprinting down 0.21-0.23 grades 4 falls; climbing, the eye 0.13 m
  (walk) and 0.23 m (sprint) under its place; turning back mid-climb (`w652_reverse.mjs`) 1-3 falls, 2.4 m clear on a
  1.2 grade. The change: no falls, the eye within 0.01 m; ledges and steps at template-02 and template-07
  (`w652_edges.mjs`) dropped the player at once on both builds.
- **#303 — Wave 65.3** (F-18): settlement residents stop filling the home roster. `data/villagers.ts` gains
  `homeVillagers(villagers)` (the folk whose `world` is home, absent or null), and `MAX_VILLAGERS` (still six) and
  `villagerRequirement` count only those: `recruitVillageFolk`'s cap, `checkVillagerArrival`'s cap and requirement
  (`store/slices/villagerSlice.ts`), and the next-arrival readouts in `VillagersPanel.tsx` and `BuildBar.tsx`, which the
  plan did not name but which said "fully settled" from the same count. Premises held (on the base, `MAX_VILLAGERS`
  villagers.ts:204, `villagerRequirement` :200-202, the caps at villagerSlice.ts:207 and :257-258, residents given
  `world` at empireSlice.ts:116). Corrected: `VillagerPortrait.tsx` has no row cap — it bakes each look once on one
  shared hidden canvas and every row is an `<img>` — so only its comment changed. Audited and kept: `OrderRadial` and
  `OrderStatus` count defenders, whom `Defenders.tsx` posts at home whatever their world, so they count what is drawn.
  Tests: four in `store/slices/villagerSlice.test.ts` (the selector; with the three settlements founded through
  `foundSettlement` and three at home, a newcomer arrives exactly at the fourth's beds and buildings; Alric joins;
  six at home still stops both). ROADMAP: a new fixed entry (none existed) and two "Seen, not fixed" entries: the home
  tax (and its prompt, and the dragon siege's scream line) counts the residents too, so they pay twice; and a resident
  made a defender from the Roster is posted at the homestead. Measured on main (`w653_arrival.mjs`: the three
  settlements founded through the store, six built beds and eleven torches at home, 15 s of sweeps): 9 villagers, none
  at home, Alric refused ("roster is full"), 0 arrivals; without the foundings Alric joined and five walked in within
  3.9 s. The change: Alric joined and five walked in within 3.9 s beside the nine residents (3.6 s on the
  implementer's run; the sweep's timing is wall-clock), stopping at six at home. **This closes the Ground Truth arc:
  waves 62.1-65.3, seventeen PRs (#287-#303).**
- **#304 — Wave 66** (G-01): the original bank comes in through a tracked manifest. `src/game/data/assetManifest.json`
  lists all 92 sounds (46 new, named for what they are; each eager or on-demand), the 196 challenge voice lines with
  their transcripts and owners (G-09's five barks `c1s03t1a-c`, `c2s01t2a`, `c2s02t4a`; every other line the
  campaign's, by challenge — G-12a, G-12b, G-13, G-14a, G-14b, with `c5s04t3b`/`t4b` G-14b's, G-14a's since wave 76.4), the 11 lore lines (F-12's
  `loreTranscripts.generated.json` folded in and deleted), all 92 clips and the four `c5_*` OBJ/MTL bricks for G-14a; the
  gitignored `scripts/prepare-assets.mjs` reads it (backed up as `.bak-w66` until the merge; this machine's worktrees
  share main's `public/assets`, which holds the import already; a fresh checkout runs `npm run prepare-assets`).
  `lib/audio.ts` gains an on-demand loader (16-entry cache, a 404 or failed fetch gives nothing played and no throw), a
  voice channel whose slow load never overtakes a later line, and a play log (`__kkaudio.played`). Catapult and stone
  thrower loose with snd060 (`trebuchet`), every ram blow is snd084 (`ram`), both eager. Premises held, with one
  correction: the 11 lore lines were voice in the eager preload, so they now load on demand too (start-up audio 57 WAVs,
  3.83 MB → 48, 1.05 MB; the only growth is the two siege samples, 68 KB). The siege tower keeps its stand-in (Cedric's
  bomb tower, not a trebuchet). Stale "15 clips" notes corrected in `ambient.ts`, `RiggedFigure.tsx`,
  `DragonSiegeController.tsx`, `data/melee.ts` and `ai/PROJECT_CONTEXT.md`/`PHASE_STATUS.md`, and the siege note. Tests: the manifest's
  consistency (6, always) and its disk (2, skipped without `public/assets`); the audio manager on a stand-in Web Audio
  (6); each engine role's sound and the ram's blow on a gate, a wall and the keep (3); a clip's extra tracks passed over (1, always) and one clip per
  family parsing and playing (10, skipped without the clips). Measured on main (`w66_audio.mjs`): every throwing arm
  `sword_swish` + `thud`, the ram `thud`, 11 voice WAVs fetched at start. The import was additive (1,047 files hashed
  before and after: 327 added, none changed or gone). ROADMAP: OPEN-004 closed, OPEN-013 noted (`anim_c_surprisestartle`
  is on disk, unwired), OPEN-054 stays open; a new fixed entry, and three "Seen, not fixed": a ram resting against an
  open gate still lands a blow every 0.9 s; the enemies' engines (Cedric's war party, the Siege Engineers) loose with no
  launch sound; and a preloaded voice line asked for before the preload ends is fetched twice. Review round (two
  lenses, both ship): the keep-socket blow pinned by a third siege test, two more stale clip notes corrected.
- **#305 — Wave 67** (G-36): socket sites — no visible change, by design. The keep is now one socket site among
  many (`game/sites/sites.ts`): a `SocketSite` is a KeepState with an id, a world, an optional `rot` and a layout
  (`grandKeep` = KEEP_SOCKETS); `siteSocketWorld` turns a socket by the site's rot and gives its footprint's bounds,
  absorbing fort.ts's footprints (exact at rot 0 and at a quarter turn). The home keep is site 'keep', still `st.keep`
  and saved as `keep` unchanged; other sites live in `st.sites`, saved in an optional `sites` field (one
  PERSISTED_FIELDS row; absent loads as none). KeepState gains optional `ruined` and `gateOpen` (nothing writes them
  yet; the carry keeps them). Generic `raiseSitePart` / `workSitePart` / `damageSitePart` take a site id, the keep's
  three actions are those on 'keep'; `damageKeepNear` became `damageSitesNear(world)`, `ramCheck` reads its ram's
  world, the fort seal stamps every home site; KeepAssembly became `SiteAssembly({ siteId })`, the socket panel and
  the socket prompts carry a site. Premises held, with one correction: the sites are read by the BLOW's world, not the
  player's — a home emplacement fires on while the player is away (Emplacements.tsx), and so does the raiders' ram, so a
  cannonball now keeps its engine's world (`Cannonball.world`) and a ram the world of its PlacedBuilding, else home.
  Measured live on main: a cannon standing at template-02 took the home keep's north run 24 → 6 and a charge there
  knocked the home gatehouse down (fixed for sites; the change left both alone); the buildings' half is logged. SAVE_VERSION stays 1, no migration: the keep's shape is unchanged and
  `sites` is optional (a save main's own toSave wrote loads and writes back its keep unchanged). Golden tests written
  first (`keepGolden.test.ts`, 13, and a save fixture made by the base's toSave) passed on the base and pass unchanged;
  `sites.test.ts` (12): the old footprints at rot 0, a quarter and a 30° turn, a second site at template-02 through
  fill, build, damage, refund and a save without the keep, damage by world (a ball, a charge, a ram), the refund's
  rounding. Live on production builds (`w67_keep_live.mjs`):
  a full keep built and battered (ram, two cannonballs, a charge, a raider's blow) — every part's HP, the refunds, the
  inventory, XP and notices identical on both builds; screenshots from three poses differ only where main differs from
  itself (HUD portrait, animals, a far hill), never on the keep. Unblocks G-05 (ruin at the one delete), G-02 (footprints,
  gateOpen), G-15b / G-26 / G-32a (sites in their worlds, drawn by SiteAssembly), G-16b (damageSitePart); OPEN-023 stays
  open, unblocked (a `rot` on KeepState and seven readers still adding `keep.x + sock.x`). Review round (two lenses,
  both ship): the charge's world and the refund's rounding pinned by tests, `CarriedKeepExtra` typed as what is
  carried, and the suite's test timeout raised to 30 s (`vitest.config.ts`: two exhaustive grids ran 3.9 and 5.4 s in
  the full parallel suite, past vitest's 5 s default, so CI could fail a merge at random). ROADMAP: a new fixed entry,
  OPEN-023's row updated, a fixed entry for the timeout, and two "Seen, not fixed": a blast or a ram lands on the
  buildings of every world at its coordinates; a keep foundation set down at a destination leaves its pieces at home.
- **#306 — Wave 68** (G-05): ruins and repair. A raid's blows leave ruins: `damageBuilding`'s `leaveRuin` is passed by
  the raiders' ram (`ramCheck`: the rammer is no PlacedBuilding), a siege crew's engine and Cedric's, beside the dragon
  (the player's own ram, balls and charges still knock down for half); a keep piece at 0 HP stays on its socket,
  `built` 0 and `ruined` set (G-36's field), with no refund. `PlacedBuilding.baseType` (written by the first blow)
  keeps what was placed through the damage phases: HP, refund, repair and rebuild are priced and restored by it, and a
  save from before it resolves a broken phase to the chain's phase 1 (`labIntactForm`: mc006; `game/repair.ts`'s
  `buildingBase`). New Repair interaction on a damaged standing building or keep piece, for `repairCost` (each material
  x HP lost / max, rounded up): a Castle Wall 5 stone at half, a Castle Gate 2 stone + 1 iron bar, a Crenellated run 7,
  the Gatehouse 5 + 1. A ruin is rebuilt free, by hammer or builders (wave 57's rule; OD-22 recommends it charge the whole
  bill); the builders take a keep ruin once no building site waits (`siteRuinIn`). Folded in: a
  blast or a ram no longer lands on another world's buildings (measured on main: a template-02 ball breached a home
  wall 30 → 12, a template-02 charge knocked one down), and the ram passes an open gate, a ruin and a bare socket by
  before its cooldown and sound (main: 4 blows in 3 s against an open gate). Premises held, with corrections: the
  straight chain charts phases 2 and 3 only, so the "phase-1 lookup" names mc006; the damage phases also gave a breached
  wall the broken mold's breach thresholds and refund (found measuring: main gave +2 stone for a 10-stone wall); ruins rebuild free,
  so a repair costs only while a piece stands. SAVE_VERSION stays 1 (`baseType` optional, resolved when read). Golden
  tests changed on purpose (OD-02): five in `keepGolden.test.ts`, two in `sites.test.ts` (and `knockdownRefund`'s test,
  removed with it), one in `siege.test.ts`. `ruins.test.ts` (16) with a `main`-written save fixture; each of 13
  take-outs fails its tests. Review round: the repair prompt offered beside a building's own, not in its place (a
  battered shut gate opens on a short purse); the ram passes an unfinished building; the raiders' ram makes for a gate
  at home; HP-by-base and the ruin's form pinned (`ruins.test.ts` 22). ROADMAP: a new fixed entry, OPEN-026 closed,
  the two logged bugs retagged fixed, three "Seen, not fixed" (every ruin's notice says "a smoking ruin"; demolish and
  undo still refund a battered building by its damaged form), and an open decision, OD-22 (R): a ruin's rebuild should
  charge its whole bill, for G-07. Visible beside the raid: a legacy save's damaged wall repairs to the plain Castle Wall
  (mc006); the player's own cannonball or charge refunds a building by what was placed (+5 stone for a Castle Wall, +3 on
  main) but leaves a keep piece a ruin with no refund; Cedric's ruin flag has no test and was not driven live.
- **#307 — Wave 69** (G-02): keep walls that stop people, and a gatehouse that opens and shuts. Each finished
  home-keep piece on a wall or corner socket is a turned box on its footprint (`keepSolids`, `game/fixedSolids.ts`,
  from `siteSocketWorld`), drawn with the huts (`drawnSolids`), so the player's collision, the home grid and line of
  sight take it; the raiders are put back out of it (`stopAtKeepWalls`). Left open: a bare socket, a piece going up, a
  ruin (a breach, OD-01), a gatehouse standing open, the bailey's hall. The list is remade whenever `st.keep` changes
  identity. The wall walks stay walkable (a keep box is stepped onto from `WALKWAY_STEP` below its walk). The
  Gatehouse (`KeepPart.gate`) opens and shuts by its own prompt ("Hold E — Close the Gatehouse", `toggleSiteGate`),
  beside its repair, never in its place; `gateOpen` absent is open (`siteGate`), so no old save is shut; a ram bursts
  it shut and passes it open; the raiders' ram makes for it shut; the fort's seal counts it open as a hole (OPEN-076
  in part). A raider with no way to a mark inside the keep makes for the shut gatehouse, else the nearest piece
  (`siegeWay`, at most `SIEGE_RETARGETS` = 2 ways tried) and batters it (`keepInReach`, now to the footprint, 0.8 m);
  he batters only when shut out (`Route.siege`), so one with a way in takes it. Shut out is the grid's word
  (`navReachable`, `NavGrid.reachable`: the regions of cells a walker can get between), not the search's null: the
  evidence pass found a far raider battering a corner beside the open gatehouse, the search's 4000-cell cap taken for
  a sealed ring; fixed before review — with a way he searches to the end (measured again: no blows, all three in by
  the gate). And the review found a raider at his piece never asked again — once battering, he kept on until it was
  down, a breach elsewhere or the gatehouse opened or not; fixed: he works his route out again on its timer while he
  batters, and leaves off for the way in (a `stepEnemy` test, and live: no blow after a breach's first 0.3 s). Premises
  held but two: `KEEP_INTERIOR` is the Keep's interior pocket, not the bailey's hall (the hall is
  skipped anyway, and logged); and the plan's consumers missed three the solids broke — the ladder's foot was a
  beeline (climbers pinned against the wall it leant on, found by `ladder_raid.mjs` on the change), a melee raider's
  mark inside the walls was a beeline, and a guard posted up on a wall drew his sightline from the ground inside it
  (`Defenders.tsx`). Folded in: the Photo Mode exploit (ROADMAP's logged entry, retagged fixed) — `photoReturn` puts
  the player back where the mode found him (`playerState.photoFrom`, kept across remounts), `keepFloorTrack` begins
  walk's track afresh after a frame it did not run, and nothing is acted on from the flown camera. Measured on `main`:
  a walk from 12 m south ends in the bailey (1.98 m south of the middle), a Photo Mode flight leaves the player there,
  the grid finds a way through every piece, the ram rammed the gatehouse to a ruin, and raiders crossed the walls (the
  ladder raid: 14 of 51 positions inside the wall, and 45 of 1,083 in the evidence pass's run); on the change the walk
  stops at 8.45 m, the flight puts him back, no way in with the gatehouse shut, the ram bursts it open, 0 of 49 (0 of
  1,134). `keepWalls.test.ts` (24); 23
  take-outs each fail 1 to 9 tests. ROADMAP: a new fixed entry, OPEN-022 closed, OPEN-076 partly done, the Photo Mode
  entry fixed, and nine "Seen, not fixed": a raider stopping his walk in 30 m out waits on chance to notice a player 26
  m off; villagers, guards and the merchant walk through a shut keep; the Great Hall stops nobody; the Gatehouse is
  drawn 4 m wide on its 8 m socket; a crossbow never hits a player on a wall walk or a tower; a fleeing or walking-in
  raider passes through the walls (and `stopAtShutGates` reads every world's gates); and, from the review, a raider shut
  in the bailey when the gatehouse shuts stays pressed against its inner face; the walls' path and grid work is unbounded
  per frame (an uncapped search per re-plan, the grid re-stamped on every keep change); a far skeleton stops at the walls
  instead of walking round to the gate.
- **#308 — Wave 70.1** (G-03): raiders peel off to different sides, the ram comes by the road, the ladder goes up where
  they are. A raid's sides are drawn from the day's seed (`game/directors/approach.ts`: `raidSeedFor`, `raidSides` — the
  road's bearing from home and one flank 75° round, or both) and kept in the directors' state (`state.ts`'s `raidPlan`,
  `__kkdirectors`) for G-04's arrow and G-19's informants; each raider takes the next side in turn, strayed by a hash of
  his id and the seed, on a ring 22 m round home (`approachPoint`: `nearestWalkable`, reachable, further out if shut
  off), walks in to it by a raider's way and closes in from there (`walkedIn`: at the point, or for a player met on the
  way, further out than it). The ram starts 8 m back along the road past `roadEntry()` (`ramSpawn`, `road.ts`'s
  `roadEntryOut`) and rolls a wide walker's way (`rollRaiderRam`, the merchant's mask) to 1.2 m off its gate's face, then
  into it. The ladder goes against the wall-walk nearest the raiders' mean approach point. A raider shut off from his
  mark batters through: `siegeWay` ranks the keep's shut gatehouse, a shut gate of the player's, then the nearest piece
  (the player's walls and shut gates by the grid's word, a face his and one not), those with his mark behind them before
  the outer of two rings; `keepInReach` finds a player's piece, and `batterKeep` leaves it a ruin (G-05). Folded in from
  wave 69, each retagged fixed: a raider shut in the bailey (siegeWay outward, `siteSocketOutside`'s `inside`); the
  walls' search work (capped at `HOME_NAV_CELLS`, `ROUTES_PER_FRAME` = 2 raiders' routes a frame, `keepSolids` kept
  while its boxes are the same); and the flight and the walk in passing through walls (`holdToTheWalls`, and
  `stopAtShutGates` on the enemy's world). Premises held, with corrections: the cited lines had moved (the ram's ring
  :174, the ladder's pick :191), the ram is `components/combat/RaiderRam.tsx`, `raiderRamGate` already made for the
  gatehouse, the "mean approach vector" is read as the mean approach point, and the raiders' ladder offers the player no
  Climb prompt by design (OPEN-094: none live on either build). Measured on `main` (`w701_raid.mjs`, four raids against a
  shut ring, the player in the bailey): walks in ended 30 m out on bearings 97-104°, every raid alike; the ram from
  (10.5, 32.3) straight through the south run, on 14-15 blocked cells, the gatehouse burst at 29.5 s; the ladder on the
  far (north-east) corner; findPath 3.1-4.2 calls and 1.1-2.4 ms a second, 7.6-9.5 ms the worst second. On the change:
  bearings such as 94/178/35° (three sides when the raid has three), 20-25 m out; the ram from (−12.5, 72.4) on the
  road, round the keep, the gatehouse at 72 s; the ladder on the south run; 4.8-6.2 calls and 0.8-1.5 ms a second,
  2.0-2.6 ms the worst. `raidApproach.test.ts` (21); 22 take-outs each fail 1-3 tests; the suite 97 files, 793. The
  evidence pass found two parts not working live, fixed in the worktree after it: a raider shut in turned back 1.1 m
  short of the gatehouse (`makePathStep` now walks a siege route's last point, never passes it), and a gate battered to
  a ruin still barred the raiders (`stopAtShutGates` now skips one not finished, as the player and the grid do; on
  `main` since wave 68); live, the shut-in raider batters the gatehouse to a ruin and is out at 13 s, and three raiders
  enter the player's ring through its ruined gate. The review round found two more, fixed: a raider walking in by a
  siege way (home ringed past every approach point, its gate shut) stood at the gate for good — his walk in now ends
  once he is up against the piece, and he batters it (live: the gate a ruin by 13.5 s, where `main`'s raiders walked
  through the palisades); and one closing in on a guard, Tam or a villager behind the player's walls walked through
  them — `walledIn` now asks the grid too (`navReachable`). ROADMAP:
  a new fixed entry, OPEN-016 and OPEN-017 closed, OPEN-094 noted, the three wave-69 entries fixed, and three "Seen,
  not fixed": a raider fleeing inside a shut keep stays against its walls; the ram can pick a gate's end face and ram the
  palisade beside it; a raider whose mark is out of reach for another reason may batter an unrelated pen's gate. Fixed
  on the way, on main since wave 68: a gate battered to a ruin still barred raiders. The ram takes 72 s, not 29.5, to a gate across
  the keep; with the raiders spread, fewer reach a ladder on one side (`ladder_raid` `KK_NEAR=1`: one climber, three on
  `main`).
- **#309 — Wave 70.2** (G-04): raids at any hour, after a horn; the day-rollover hook and the major-event arbiter. A raid
  sets out by a chance per hour (`game/directors/raidTiming.ts`: `raidChance(hour, pressure)`, the one curve to tune —
  weights 1 by day (06-15), 3 at 16:00, 10 at dusk (17-19), 7 then 6 in the evening, 5 to 2 through the small hours, scaled to `RAIDS_PER_DAY` = 0.9 — and `raidDue(day, hour)`, drawn from
  the day's seed), behind the cooldown, the homestead's gates and the arbiter; the 0.70-0.78 window is gone. A roll that
  comes up sounds the existing `'horn'` (`raidWarning`), draws the plan's sides and sets `raidPlan.incoming` to
  `warningLeadTime(st, world)` — 30 s, +15 s for each finished Watch Tower or keep Corner Turret with a defender posted,
  to 60 — and the raiders come when it runs out (`raidArrives`); away, a toast only. `RaidBanner.tsx` shows the sides
  and the seconds on its own layer over the panels (z-index 16; OD-08), and the minimap draws an amber arrow on each
  side; `raidPlan.sides` now clear when the raid ends (the review of 70.1). `game/majorEvents.ts`: each major event
  registers beside its state (the raid from its warning, Cedric's siege and final stand, either dragon, a settlement
  raid) and each asks `majorEventOn()` before it starts. `game/dayRollover.ts`: `rollDay`/`onDayRollover` from
  `DayNight.tsx`'s midnight and `wakeAtDawn` (the bed and the knock-out, which woke on the same day when begun before
  midnight). Premises held (the dusk gate had moved to :101, Cedric's checks to :205-209); the keep's Corner Turret
  counts as a watch post; the arbiter now also keeps a dragon off Cedric's siege and a raid, the omen off any event,
  Cedric off the black dragon. Golden tests first (`majorEventGating.test.ts`, 19, passing on the base and unchanged
  after); `raidTiming.test.ts` (12), `majorEvents.test.ts` (5), `dayRollover.test.ts` (5); 17 take-outs each fail 1-7
  tests; the suite 101 files, 834. The ten-day sweep: four raids — day 1 21:00, day 5 03:00, day 6 17:00, day 9 18:00
  (0.4 a day); over 1,000 days 0.375 a day through the 36-hour cooldown, 27% at dusk, 60% at night, 13% by day (`main`:
  0.5 a day, every one at dusk). Measured on `main`: nothing at noon in 75 s, a sleep at 0.9 woke on the same day.
  Live on the change: horn 0.7 s, banner 1.2 s, arrows on the plan's three sides, raiders at 31.8 s; the banner in
  build mode and over the Satchel; the sleep woke on the next day; Cedric's siege and the dragon still start alone
  (421 and 715 ms; `main` 648 and 1,051). ROADMAP: a new fixed entry, OPEN-018 closed, OPEN-020 partly done, and one
  "Seen, not fixed": a night event can roll twice in one night (its day count turns over at midnight inside it).
- **#310 — Wave 71** (G-06): plunder and pursuit. A raid is as big as the stores are worth
  (`directors/raidTiming.ts`: `stockpileValue` — each bulk good at the merchant's price — and `raidSize`, the leader
  and 2 followers below 500, 3 from 500, 4 from 1,500, 5 from 3,000), and every other follower from the first is a thief
  (`thiefSlot`: 1 of 2, 2 of 3-4, 3 of 5). A thief's mark is the nearest store standing at home (`storeFor`, ahead of
  every other mark, behind only a piece to batter through to it; home's middle with none), where he takes a bulk good
  every 0.5 s out of the global inventory, the biggest pile first and with no cap (OD-02), until he carries 20 or is
  struck (`game/plunder.ts`, `blows.ts`'s `takeFromStore`); struck empty-handed he fights. A raider who flees at home
  runs by a way to `roadEntry()` and along the road off the map (`movement.ts`'s `escape`, `roadExit`), battering out
  when shut in; a thief is gone only at the edge, one with nothing on him still at 44 m from the player. A thief
  carries the Barrel's or the Stockpile crate's mold on his back (`EnemyFigure.tsx`'s `CarriedLoad`). A kill drops his
  purse and his haul (`loot.ts`'s `lootFor`); an escape, or a thief standing at a knock-out, goes into the saved
  plunder ledger (`SaveGame.plunder`, `SAVE_VERSION` 2, `SAVE_MIGRATIONS[1]` an empty one for an old save); the raid's
  end names the goods lost and taken back. Folded in, each retagged fixed: a raider fleeing inside a shut keep (now the
  same escape: on `main` he stood against the north run for 41 s; on the change the gatehouse a ruin and he out by
  9.7 s, gone at 36.7 s), and an unrelated pen's gate (`siegeWay` takes a player's piece only with the mark behind it
  or its far side on the line between them). Premises held, the lines moved; "G-04's weight function" is read as a size
  function beside it. `plunder.test.ts` (14), a migration test in `saveSchema.test.ts`; 16 take-outs each fail 1-5
  tests; the suite 102 files, 851. Measured on `main`: three raiders worth 40 and 3,000, the stores unchanged through a
  60 s raid. Live on the change: three and six raiders; wood falling 2 a second at the store, the crate on the thief's
  back (screenshot), a kill +10 wood exactly, an escape gone at z 195.7 with `{ wood: 20 }` in the ledger and the end
  itemised; `findPath` 3.8 calls and 0.2 ms a second over the raid (`main` 3.1 and 0.1). ROADMAP: a new fixed entry,
  the two "Seen, not fixed" retagged fixed, and two new: a save mid-raid loses a thief's haul unledgered, and a fleeing
  raider with no way out and nothing to batter stands for good.
- **#311 — Wave 72** (G-08): arm the garrison. Tiered weapons for defenders (OPEN-050): `Villager.loadoutTier` (absent
  = base, no migration), `loadoutNeeds` swaps the tier's item into `LOADOUT_REQUIRES`, `setDefenderLoadout(id,
  loadout, tier)` and the unequip spend and refund it (the old loadout back before the stock check), `defenderStrike`
  adds the player's own tier step (`data/melee.ts`'s `meleeTierBonus`), `LoadoutGear` draws the tint; a Roster tier
  row, the tiered items in the Armory's donate row; a settlement's resident is refused a tier (the G-24a entry not
  deepened). The stacking rule (OPEN-051) stated once at `game/garrisonBalance.ts`'s head (all flat, one courage
  multiplier, `COURAGE_NEUTRAL` 1.0 for G-21; `defenderMaxHp` moved out of `Defenders.tsx`); `garrisonOutcome` /
  `garrisonBalance` pin held / pressed / lost for 1-4 defenders, unarmed to legendary, threat tier 0-5 and the stores
  worth 0 / 500 / 1,500 / 3,000 (`raidStrengthAt` added beside `raidStrength`). The rally order: 'Rally Here', the
  wheel's fifth sector, planted at the look point (`game/rally.ts`), refused away from home, on a solid or with no
  grid way from any defender who will rally; a rallied defender walks there by `navSteer`, then holds within 2 m
  mid-fight (`rallyFoe`, `holdWithin`, `rallySpot`). OPEN-030 closed by a `combat4` damage test (+1, armed and bare).
  Premises held but two: `MELEE_TIERS` was not exported (the helper reads it in place), and the Armory could not take
  a tiered item from the Satchel (its row listed the base four). Golden tests first (`Defenders.test.ts`, 7, on the
  unchanged base, unchanged after); new `garrisonBalance.test.ts` (9), `rally.test.ts` (9), 5 rally cases in
  `Defenders.test.ts`, 5 tier cases in `villagerSlice.test.ts`, a `LoadoutGear` case, the `combat4` delta; 28 of 30
  take-outs fail 1-4 tests (the two that survived alone, the rally's two clamps, were folded into one that its own
  test fails without); the evidence pass's 51 mutations, 47 caught. Review (correctness and scope) found three, each
  fixed with a test that fails without it: the Roster's chip for the loadout held re-armed a tiered defender at the
  base tier; a defender stopped at the rally's edge was left a rounding past it and out of the fight for a frame; a
  bow guard rallied off a tower still sighted from up there. Own check: a tier asked for the bow is the base tier;
  `plantRally` counts only those who will rally (all of them when none will) and measures a guard posted on a wall
  from where he steps down; a tier through a save pinned. Final counts: `rally.test.ts` 13, `Defenders.test.ts` 13, 8
  tier cases in `villagerSlice.test.ts`; the suite 105 files, 903. Measured on `main`: the hook's forged issue spent a
  base Sword and struck 3. Live on the change: Forged spent, blows 3.5; the rally planted at (0, 16) exactly through
  the wheel's key path, two defenders within 2.00 m of it through 503 frames of fighting; attack, scout and follow
  frame for frame as `main`; the tint screenshot. ROADMAP: a new fixed entry, OPEN-030/050/051 closed, notes on the
  settlement-resident and shut-keep walk-through entries, and three "Seen, not fixed": the Armory's stale halberd
  note, a guard off his post drawn at its height, and a rally planted by looking at a building landing behind it.
- **#312 — Wave 73** (G-07): lost raids. A pure, seeded resolver (`game/raidResolver.ts`) settles a raid the player
  falls out of by G-08's one fight model (`garrisonBalance.ts`'s stepping, now `garrisonFight`; `garrisonOutcome` and
  the pinned table unchanged) on the live garrison (each defender not downed at his live health, posted up or not:
  struck by no raider on the ground) against the raiders standing (live health, blow, cooldown, crossbow or not; a
  thief strikes no one; a bandit breaks at 2, `data/enemies.ts`'s `breakPoint`, shared with `breaksAndRuns`), and
  counts what it costs: goods stolen (each thief's grabs in `nextGrab`'s order from when he is at the stores), pieces
  ruined (pressed: a share of the batterable pieces; lost: one per raider standing), buildings razed (lost:
  `raidStrength()` x raiders standing x 0.5, one at least, nearest `raidPlan.sides` first, strayed by `raidSeedFor`;
  keep pieces to bare sockets, never the foundation; nothing ruined or razed once no raider who came to fight stands),
  defenders downed. `directors/raidSettle.ts` applies it (`wreckPieces`, `gotAway`, the downed fields a blow sets) at
  a knock-out, at home or away, in place of F-17's clear-all — held and pressed paid as a raid beaten back; lost pays
  nothing, and its notice says "tore down" only if something was, and "by dawn" only after a knock-out — and, away,
  once a raider is up at the homestead with no defender standing (measured on `main`: an away raid is stepped live,
  but with the garrison down it never ended). A raid-report panel (`RaidReportPanel.tsx`) opens at dawn or on return;
  an unread report is saved (`SaveGame.raidReport`, no version step). OD-22 built: a ruin's rebuild costs its whole
  bill (`repair.ts`'s `rebuildCost`, paid as the work starts, waiting with a notice when short — to the builders once,
  with no thud); demolish, undo and the wrecking tool's preview refund by what was placed, priced as the piece stands
  (`pieceWorth`: its bill less its repair, nothing for an unpaid ruin), so neither dodges OD-22 — a breached wall
  pulled down gives back 2 stone (`main` 3) and a ruin undone nothing (`main` 5), the fix pass's choice past the
  plan's literal "refund by `buildingBase`", for the owner to confirm. The report names every defender downed in the
  raid, and the guard at the merchant's camp is not home garrison (`homeGuard`). Golden tests first
  (`lostRaid.test.ts`, 4, on the unchanged base: the won ending unchanged, the three knock-out cases changed on
  purpose); `raidResolver.test.ts` (9), `lostRaid.test.ts`'s settle block (12), `ruins.test.ts`'s OD-22 (3), refund
  (4) and wreck cases; the implementer's 47 take-outs each fail; the evidence pass's 31 reverts, 29 caught (the
  wreck's ruin branch, now pinned by a test, and the `Panels.tsx` case, checked live); the own check's 8 take-outs
  each fail; the suite 107 files, 936. Calibrated live (six configurations, the player held out of it): the first
  build, two runs each, 10 of 12 agree; the final build, one run each, 5 of 6 — the lone level-1 sword on open ground
  forecast pressed, held live on the first build and still going at 150 s on the final; the forecast's theft runs
  kinder than live where a garrison stands on the ground (0 goods against 8-35). For the owner: one level-1 sword on
  the ground loses buildings in 14 of 18 cells (stores worth 500-3,000, tiers 0-5), two in 7; posted up on a keep's
  walks they hold every cell. ROADMAP: a new fixed entry, the refund entry FIXED, OD-22 decided and built, and three
  "Seen, not fixed": a ruin waiting on its bill holds the builders; the resolver leaves out the ladder, siege time,
  wall charges and engines; away, a raid kept out of a posted-up garrison's reach never ends.
- **#313 — Wave 74** (G-09): the cast finds its voice. A bark table and one gate (`game/barks.ts`: a cooldown per
  line, a 4 s gap per speaker, never a line twice in a raid, 'mute barks', a session record of lines barked for
  G-12a's runner); only the five lines the manifest gives to barks, a test reading every challenge-line id in `src`.
  Cedric: `c2s01t2a` in place of `greeting_cedric` as a raid he leads comes (and his war party), `c2s02t4a` once a
  raid when the player builds under it, `c1s03t1a-c` in order (a sequence going on only from a line spoken to its end)
  on coming within 14 m of his camp, ten minutes' cooldown; the jailed beat gets none (no bark line fits). The raiders
  take the GenB set (pack hail, a struck thief's grunt, `DEATH_BARK` for the rank and file), the defenders the GenG
  set the manifest names `villager` (an order answered, one knocked down), a newcomer greets in it; only Cedric's
  raids sound his war cry. The court's `randomSound`/`collisionSound` (Leo, the Queen, Richard, John, Storm) through
  `game/courtBarks.ts` in the player's frame: a walk into one (1.1 m), an idle mutter (5 s, 6 m, once a minute).
  Subtitles (`game/subtitles.ts`, `Subtitles.tsx`) from the voice channel, speaker and transcript, `aria-live`;
  nothing for a sound with no words. Options > Sound's 'Mute barks' (persisted) silences every bark, never a lore
  line. Folded in: `preload()` through `load()` and a 404 remembered (ROADMAP's "fetched twice" entry FIXED). Premises
  held, adapted: a court collision cannot come from `collide.ts` (no actor collision), so the walk-in is a distance in
  the player's frame; Richard's war cry (snd050) is left unused; the arrival had Weezil's greeting cut the leader's
  off on the voice channel, now beside it. Golden tests first, on the unchanged base, then changed on purpose: the
  raid's arrival voices, `DEATH_BARK`, the duel's collision fetch. Measured live (production builds, muted), `main`
  against the change: the preloaded line asked for at start-up fetched 2 / 1, a missing sound asked for twice 2 / 1;
  the Cedric-led raid `greeting_cedric, greeting_weezil` with no subtitle / `c2s01t2a` with its subtitle; building in
  it nothing / `c2s02t4a` once; a bandit's fall `random_weezil` / `random_raider`; into Richard nothing /
  `collision_richard`; his camp nothing / `c1s03t1a, b, c` once. 38 take-outs each fail (three after a test was
  tightened); the suite 108 files, 974. ROADMAP: a new fixed entry, the fetch entry FIXED, and one "Seen, not fixed":
  a dragon's descent sounds Cedric's war cry. Evidence pass (independent): every live number above re-measured the
  same on base-14 (3101) and the worktree (3102), plus 'mute barks' silencing the raid's taunt but not a lore line; 55
  take-outs, 44 fail a test, 11 not reached by one (four of them seen live; the thief's grunt, `placeRow`'s and the
  keep's taunt, the newcomer's greeting, the war party's taunt and the court's wait for a spoken line, neither); 'mute
  barks' leaves Cedric's war cry (`warcry`, snd053) playing. Own check (before the PR): the reviews' findings fixed,
  each with a test that fails without it (18 take-outs) — the war cry left sounding as a raid's alarm and the docs
  corrected, the record of lines heard kept as each begins to be spoken, a fall out of hearing spending nothing, a
  fall a last word past its speaker's gap, a line loading counted as spoken, the voice channel stopped on travel, the
  court silent in a fight and not idle in one (Storm's duel), a villager's greeting still muted, a keep part's taunt,
  the subtitle clear of the toasts at any width (live at 900×600: the replaced CSS overlapped two toasts, the new
  none; the camp's introduction cut on going home); the suite 108 files, 986; and one "Seen, not fixed": a lore line's
  subtitle under the dialogue panel. An adversarial check of the own check (cut off once by the usage limit, then run
  in full) found the rest: the duel's own lines now spend the court's cooldowns, a blueprint or a wall charge taunts,
  a fall cuts its speaker's own taunt, and the subtitle keeps 280 px on a phone-narrow screen (live at 480×800: 280
  px, 126 without the floor).
- **#314 — Wave 75.1** (G-10): weapon-true fighting. A clip table keyed by what a figure holds
  (`game/combat/fightClips.ts`: an enemy's kind, a defender's or Tam's loadout, the player's readied weapon and
  shield) picks the attack — the sword's swish, the halberd's sweep, the spear's thrust, the crossbow's shot, each
  with its shield variant, the longbow's shot — and the walk and run with a shield up or a bow carried, at the four
  sites (`enemyAi/step.ts` and `EnemyFigure.tsx`, `Defenders.tsx`, `PlayerAvatar.tsx`, Tam through `meleeEngage.ts`'s
  new `swingClip`). Each attack clip's hit and motion's end (`CLIP_TIMING`, read off the tracks), its timeScale fitted
  to the cooldown and clamped to 1-2.5 (the ceiling binds nowhere today). A *held* swing plays from its first frame
  and its blow waits for the hit: a crossbow bandit's shot lands 1.34 s after he raises it (×2.04), a caster's spell
  1.94 s (×1.41, `fireSpellBolt` on the release), a defender's bow 1.19 s (×2.29) — a draw (`engage.ts`'s `swingAt`,
  `Draw`), its next cooldown from its start so each cadence holds, let go at the head of any frame he did not swing on
  at the same mark (`dropStaleDraw`; the defenders' `draw` ref the same), so a shot never lands after its striker
  falls, runs, closes in or turns, and the downed defender's cry and the struck thief's grunt come once, at a blow
  that lands (a raider's last word only from a blow that lands: a shot let go fells no one). An *instant* swing (every
  melee blow, which still lands as its cooldown runs out, and the player's click) plays from its hit: the player's
  bolt and arrow leave on the clip's release frame with no wait added — the plan's spawn delay met the other way
  round, on purpose (no input lag). A readied ranged weapon takes his melee weapon out of his hand: with a longbow, an
  empty weapon hand (none is modelled), where `main` showed his melee weapon. The animator plays a clip again on a new
  `cue` and from a start frame (`RiggedFigure`'s `cue`, `from`). Premises held but two: the bow loadout holds a
  crossbow (so a defender archer plays the crossbow's shot; the longbow's is the player's), and the garrison table and
  the resolver model no first strike (every fighter swings at 0, then each cooldown), so no pinned verdict changed.
  Golden tests first, on the unchanged base, then changed on purpose: the pickers, the crossbow at a guard (13, 67,
  121 → 54, 108), the bow (1, 49, 97, 145 → 37, 85, 133), "a bow: shoots from range" (health 2 → 4). Measured live on
  production builds (frame-exact, `w751_live.mjs`), `main` against the change: the crossbow bandit the swish ×1.8 /
  `crossbowshot` ×2.04, struck at his clip's frame 41 (the release), 116 frames apart on both; the halberd guard the
  swish / `halberdswipe` from 29, the same hit frames; the bow guard the swish / `crossbowshot`, struck at its frame
  41.4, 103 apart on both; the shieldbearer `c_walk`, `c_run`, the swish / `walkwithshield`, `runwithshield`,
  `swordswishwithshield`; the player's spear thrust the swish's first 9 frames / `spearstrikewithshield` for 0.69 s;
  d3d11 screenshots mid-attack, each pose reading. 23 take-outs, 22 failing at first and the clamp's ceiling once its
  test was added; the evidence pass's first crossbow shot showed at clip frame 28.6, the clip fetched on first use
  (logged); the suite 109 files, 1013. Four "Seen, not fixed": a figure keeps the old timeScale on its playing clip
  (the dodge's run), no longbow modelled for a figure, Tam walks as a court figure, a fight clip shows late the first
  time. Reviews: a finisher or a parry landed mid-draw no longer lets the shot through (the draw goes on only at a
  cooldown of 0; live, a finisher on frame 40: the guard struck on 242 — unstaggered, on 87, where before the fix the
  draw ran on through the stagger), and the knockdown test now fails its variant. Own check: an emote and a gather
  after a cut no longer play at the cut's pace or freeze (live), an enemy squares up at rest until his first swing in
  the stance (live: 0.4 s, frames 79-103, then the cut), one `RANGED_CD`; the suite 109 files, 1017. An adversarial
  check of the own check found a raider battering his way out at rest between his blows (fixed: his stance kept across
  `escape`'s chase) and the attack clip's first fetch moved to the swing (fixed: each figure preloads its attack clip
  as it appears), and seven doc corrections.
- **#315 — Wave 75.2** (G-11): knockdowns. A knocked state beside `mob.state`, never a value of it
  (`game/combat/knockdown.ts`: `mob.knock`, `knocks`, `knockGuardT`; every reader of `mob.state` checked, all key on
  `'dying'`, so the raid's end, its settling, the arena, targeting and perception take a man down for one in the
  fight), entered on a combo's finisher (`melee.ts`), a cannonball or a charge on every enemy it leaves standing
  (`siege.ts`) and the player's ram — a placed one; the raiders' never knocks down its own raiders — on whoever its
  head runs into (1.5 m, shoved 1.2 m, its own 0.9 s cooldown, no damage). By the hit against his facing: on his back
  from in front, on his face from behind, a blast throwing him through the air away from it (2.5 m, an arc 0.6 m
  high); a shield's fall and stand where they exist. Down 2 s (the fall or flight 0.7, the stand 1.3), then guarded 3
  s (longer than the slowest chain, 2.85 s: no run of finishers keeps a man down); while down no blow, no draw (let
  go), no step of his own, no shouldering apart, his knockback kept; up into his stance at rest, his blow 0.4 s on; a
  finisher's 1.8 s stagger runs inside the knockdown, and staggers alone while he is down or guarded; killed as he
  lies, he falls apart at once with one death bark. Not a rider, a siege engineer at his engine, a man on a ladder,
  the dying, nor Storm. `EnemyFigure.tsx` plays the fall and the stand once each knockdown (cue `knocks`), holding the
  last frame, fitted into their part of the 2 s (the stand from backward from its frame 60, past a failed sit-up).
  Premises: the clips could not be played as they stood — the animator measured a one-shot's hips from its first
  frame, faded them from the rest height, and moved them at a `unitScale` some five times the rig's, so a man lying
  lay 1.05 m under the ground (live); one-shot hip heights below the rest pose's are now a share of the hip height
  (lying, 0.142 m), faded from where they were (Richard's story fall lies on the ground too); the run's and jump's
  exaggerated bob logged, not changed. `take_cover` gains its `not_downed` gate (OPEN-019 closed). The garrison table
  and the resolver model no finisher, blast or ram: no pinned verdict changed. Golden tests first, on the unchanged
  base, then changed on purpose: the finisher's cooldown 1.8 → 2.4 and its target down, a blast's survivor down (its
  damage and skips as they were), the player's ram knocking down and shoving. 27 take-outs, all failing a test (the
  evidence pass's 55: 10 not caught, the riskiest since pinned); the suite 111 files, 1041. Live on production builds
  (`w752_live.mjs`), `main` against the change: the finisher — no fall / the fall from frame 40, the stand, up on 166,
  his next blow 1.81 s / 2.92 s after it; a cannonball among three bandits — 4 blows on the player in 3 s / 1, all
  three flying; the player's ram (held still) — passed by, 2 blows / down, shoved 2.6 → 3.8 m, none (a knock the own
  check removed: see below); d3d11 screenshots mid-fall, rising and all but up, each pose reading. One "Seen, not
  fixed": a figure's hips move five times as far as its clip moves them. Review fix: a siege engineer is never knocked
  down (his catapult, drawn in his own group, flew and rose with him; live, he stands at his engine). Own check: a
  raider on a wall-walk knocked flat where he stands, no hover; the ram knocks only run or swung into him (moving his
  way at 0.3 m/s, its last check fresh; live, held still it knocked no one in 3 s, walked into a bandit it knocked him
  on frame 17); a hit square to the side counts as from the front; tests for the ram's own cooldown, the stop at the
  keep's walls and the state kept beside the stance (9 take-outs, after a baseline run); the suite 111 files, 1050.
- **#316 — Wave 76.1** (G-12a): Richard's Challenge I, and the minigames become Trials. A script
  (`game/data/campaign.ts`: 15 steps {objective, trigger, speaker, lines}) and its runner (`game/campaign.ts`, ticked
  last in ChallengeRunner.tsx's frame beside the untouched minigame dispatch): each step waits on a real event — a
  place reached, the King, the Queen or John spoken to through DialoguePanel, the drawbridge then the portcullis held
  open with E at the drawbridge's foot (the bake's gates cannot move: their sound, the story on) — then says its lines
  in order on G-09's voice channel, each subtitled with its trimmed manifest transcript, the objective in the HUD. 24
  of Challenge I's 40 G-12a lines played, G-09's c1s03t1a-c as Cedric's introduction (each left out once heard), 16
  cut for teaching the 2000 interface (screen edges, the challenge arrow, zoom, Play, Action, clicking a gate, the
  recap), their gaps carried by the objectives; speakers worked out from words, scene and pitch (two unsure: c1s04t6a,
  given to Richard, and the wordless c1s03t2c, Cedric's by its scene). A line is said when the channel is quiet, done
  at its end, said again if cut — once begun or while its file still loads — and passed only when it cannot be had
  (`playVoice`'s new `onFail`: no file, a failed fetch, no audio, 'mute barks' on a bark line): nothing throws without
  voice files, and nothing the player does skips a line. Progress (beats done
  by ground) saved (`SaveGame.campaign`, `PERSISTED_FIELDS`); a save loaded mid-challenge lands at home and resumes on
  the ground at its beat, a line said again from its start. `presence.ts`'s `castIn` stands the King, the Queen, John
  and Richard at the ground while it runs (one instance each, by day and night), derived, so restored when done, on
  leaving and on a load. `WorldDestination.requires`: each ground needs the one before it (done, or been to while
  unscripted), with the grandfather rule (been there, or progress there); the map pins it locked and says what opens
  it, `travelTo` refuses it. The minigames behind a "🏆 Trials" button at every ground (`game/trials.ts`,
  `TrialsEntry.tsx`). OD-17: `scheduledCourtNpcs` and `CourtNpc.schedule`'s night walk deleted; courtSync.ts gives
  every NPC `castIn` places a 'court' Agent. Golden tests first on the unchanged base (dispatch, presence, the map's
  grounds), then changed on purpose: II-VI locked on a fresh game, an Agent spawned where its NPC stands now. 24
  take-outs after a baseline run, all failing; the evidence pass's 30 mutations, 25 caught by a unit test — the other
  5 wiring lines (`findTarget`'s `castIn` and its gate target, `performAction`'s `campaign_gate`, ChallengeRunner's
  `tickCampaign` call, `courtBarks`'s `castIn`) shown live, but for the last, which the own check unit-tested (and a
  sixth, DialoguePanel's quiet over a claimed conversation, shown live only); the
  suite 116 files, 1085. Live (`w761_live.mjs`), `main` against the
  change: all six open / II-VI locked (IV and V open on a pre-G-12 save that had been to IV); at Challenge I no line /
  the 27 script lines in order with 26 subtitles, a save loaded mid-line resuming on that line, "Challenge I complete!";
  the Build Race's own button / Trials opening to it. Relaunched once (the first implementer cut off by the usage
  limit): its work reviewed and finished; a cut line now said again rather than skipped, a claimed dialogue's close no
  longer cuts its line, and the gates' foot named while not awaited (a hold run on past the drawbridge returned the
  player home: logged as "Seen, not fixed" for every held act at a destination). Review fix: a line cut while its file
  still loaded was skipped for good (measured live on the pre-fix build); `onFail` now tells a line that cannot be had
  from one overtaken. Own check: the gates held while a Trial runs, no errand from a court member met at the ground
  before his own reveal, `courtBarks` at the ground unit-tested, the travel card's test named for what it checks; its
  adversarial check found two more, fixed — the gates' foot left with no target during a Trial (a held E fell through
  to "Return Home"; it names the gate now), and a conversation the challenge waits on silent during a Trial (it speaks
  as usual now) — 7 take-outs after a baseline run, all failing; walked on the change's production build, every reach
  step reached, each court member talked to and both gates worked, and Challenge Ground III's card a disabled
  "Locked"; on the final build, the Trial's held gate and the King's greeting during a Trial. For the owner: a talk
  at the ground also counts for a main quest's "present yourself" objective.
- **#317 — Wave 76.2** (G-12b): Richard's Challenges II-III, the wall and the cannon platform. Two scripts on wave
  76.1's runner (`game/data/campaign.ts`): II — Richard's welcome, Cedric's taunt and jeer (G-09's c2s01t2a, c2s02t4a,
  left out once heard), a walk up to Richard by his statue, a Challenge Wall raised on its marked site; III — the sawing
  in the forest, a Field Cannon built, why it should stand higher, the cannon pushed up onto the ground's raised
  platform (found in its bake: a slab 25 m up, x -68 to -2 from the origin, open at its east end) and set down on the
  marked spot. 14 of the 55 G-12b lines played, 41 cut for teaching the 2000 interface (Play, the Model Bucket,
  click-and-drag, the flashing target, Turn Model, the Toolbar, Move, the Control key, the shadow, snapping, the
  recaps), each with its reason; speakers by words, scene and pitch (all Richard's but Cedric's two; three flagged);
  the four identical wordless clips a success chime, played as the wall stands and the cannon is set down. Two new
  triggers, each the state a real event leaves: `{ build, site? }` (a piece finished there, on its site) and
  `{ place, site, floor }` (a piece that pushes set down on its site, up on the platform); the awaited site ringed on
  the ground; the challenge's piece placeable on its site wherever the ground was claimed. Catalogue entries
  `c2_wall` and `c3_cannon` (no unlock; each its own ground's alone, `Buildable.onlyAt`); the push made a flag
  (`Buildable.pushable`, on the two rams and the cannon — no other engine pushes; only a ram batters), and a cart carried at a destination stands on the bake's ground and is
  set down there. Found and fixed at the root: the player could work nothing placed at a destination (findTarget's
  destination branch answered "Return Home" first — measured on main: a site 3 m ahead not offered, a cart not taken
  up; so, by inference, the Build Race could not be won by hand: no probe ran it); its own sites and carts are offered
  now. III opens on Challenge II done, and IV on Challenge III
  done (a 76.1 save that only visited II finds III locked again until then, and one that visited II and III but not IV
  finds IV locked until Challenge III is done: accepted, for the owner). Goldens first on the base (catalogue, push,
  Trials at II-III, travel lock), three changed on purpose; 30 new tests, 15 take-outs after a baseline run, all
  failing; the suite 117 files, 1117. Live, walked (W held, steered) on production builds: main no line at II-III and
  "Return Home" at a placed site; the change both challenges through in order (6 and 10 lines, their subtitles), the
  wall hammered up on its ring, the cannon pushed up onto the slab (20 to 44.6) and set down on its spot, Trials
  starting the Gather Race and Defend the Plot; d3d11 screenshots of the wall and the cannon on the platform. Review
  fixes: a held gamepad/touch interact no longer runs a finished site straight into "Return Home" (holdToAct: a
  completed hold fires no instant act until the control is let go — measured live first, the player sent home as the
  wall stood; it also closes wave 76.1's logged hold); the wall and the cannon limited to their grounds; IV's re-lock
  said to the owner. Own check: the scripts' line order pinned by a test, the fault's claims made exact; its
  adversarial check found, each fixed with a test or measured: the hold rule blocking a harvested plot's planting (the
  same spot's same act let through again), the hold forgotten when a mouse-worked site crossed a keyboard player's
  view (now remembered by the control that completed it), Tam's greeting before "Let go of …" (E could not set a cart
  or the cannon down with him beside the player), and the build view's cursor caught on a plane at sea level at a
  destination — measured the player's way (B, the Build Bar, the mouse on the ring, a held click): the wall laid
  20.8 m off the site before, 0.8 m after, then raised and Challenge II done; 6 take-outs after a baseline run, all
  failing. Logged, not fixed: a claim's one level under a challenge site's piece outside it; a claim made on III's
  platform lets the cannon be built on its spot, skipping the push (for the owner); the castle gate's prompt at I
  hiding the player's own sites within 8 m of it. The suite 119 files, 1130.
- **#318 — Wave 76.3** (G-13): Richard's Challenge IV, the engines manned and Cedric's tower brought down. A script on
  the runner (`game/data/campaign.ts`): Richard's alarm at the attack tower, his cannon manned, the tower brought down
  ("a first class shot"), the giant catapult — "the mobile trebuchet" — shown, manned and fired, Richard's soldiers
  marching together at its shot, and the finale (a fully-fledged soldier in King Leo's court, the kingdom open, two
  challenges in the workshop and a Knighthood, farewell). 11 of the 31 G-13 lines played, 20 cut for teaching the 2000
  interface (the Action button, clicking a model to fire it, the view ball, the Target button, Plus and Minus zoom, the
  Play button, the Floppy Disk and the Tick button, Richard's picture), each with its reason; c4s04t7a and c4s04t7d
  kept though half lesson, for the story; every kept line Richard's, three flagged by pitch; c4s02t1b 76.2's wordless
  chime. The ground's bake explored: a board at y 20 along the road, and at the arrival the original's tower, oc6096-1
  (not the plan's oc6096b3, which is not in the original's world), 75 m tall at the bake's scale and as static as the
  grounds' statues. So the tower is the challenge's own (`game/campaignSiege.ts`): the catalogue's oc6096-1 at its
  playable size rolling up and down 28 m of the road, its bomb ticking (snd067), with hit points and a hit test of its
  own (a ball strikes it in flight or bursts at its foot: one blow brings it down, and it tips over); the engines are the
  challenge's own fixtures (`c4_cannon`, the Field Cannon's mesh, and `c4_catapult`, oc6032 itself; a new `fixture`
  flag: never built, free shots), crewed standing (lab overrides), stood on the board as it runs; the column three
  scripted soldiers in G-10's shield walk. Three new triggers, each the state a real event leaves: `{ man }`,
  `{ fire }` (a shot loosed from the engine he mans: `crewState.loosed`), `{ down: 'tower' }`. Crewing at a
  destination: findTarget's engine prompt (moved out of the home sweep whole) offered among a destination's own
  pieces, so any engine there is manned as at home. Found and fixed at the root: a ball fired at a destination fell on
  through the bake's floor (it burst at home's y 0.18 — measured on main: 20.13 m under the floor, 40 m out; on the
  change it bursts on the floor, 16.8 m out). V opens on Challenge IV done (a 76.2 save that visited IV but not V finds
  V locked again until then: for the owner). Goldens first on the base (crewing and firing, man_engine home-only, a
  burst's targets, IV's Trial, the travel lock), two changed on purpose; 34 new tests; take-outs: the implementer's
  19, all failing; the evidence pass's 32 reverts, 31 failing (the survivor Cannonballs.tsx's floor wiring, covered
  live only); 6 for the review fixes, 5 failing; 7 in the lead's own check, all failing. The suite 121 files, 1171.
  Live on production builds: the challenge played through, the Joust Gauntlet still IV's Trial; in the lead's own
  check with the player's controls only (W and the arrow keys to walk and steer, E, the mouse to aim, the attack
  button; the start and the travel by the store's hooks): the tower downed with one shot 17.5 m off, 11 lines in order
  (the 10 with words subtitled), the column halted in file. Review fixes: the tower forgotten at a session start (kept
  brought down for the page's life, a New Game's step passed with no shot fired), the column's march on the game's
  frames, nothing of the challenge stood or marched during a Trial, the possessive prompt ("Man Richard's Cannon"). An
  adversarial check found the deepest engines' crews stood past their own reach, so E held at the trebuchet stepped
  down onto the destination's instant "Return Home" and sent the player home mid-challenge: fixed (an engine is
  offered from past where its crew stands; E held 1.6 s there live, at IV throughout); and a fixture could be moved
  (duplicated in the save) or caught in a blueprint: fixed. Logged, not fixed: the tower stops no walker (no
  collision) and its wheels do not turn; the engines stand through the Trial; a fixture's 15 hit points and rubble
  notice; the soldiers and tower mounted in every scene; an E a step short of an engine is "Return Home".
- **#319 — Wave 76.4** (G-14a): Richard's Challenge V, his jail built — the workshop's first set. A script on the runner:
  Richard has nowhere to lock Cedric up and "here's a good spot"; at his workbench he shows the finished jail ("Not bad
  eh!"); the player builds it, E held for each piece where a red brick flashes — three bricks up the back, the barred
  window, and, Cedric having turned up to jeer that it has no door, the door, two roof plates; Richard's battlements go
  up, Cedric's "Oh No!", and one challenge is left to a Knighthood. 26 of the 48 lines said, 22 cut for teaching the
  2000 interface, each with its reason. Cedric's `c5s04t3b`/`t4b` are said here, in the original's order, no longer
  G-14b's (the lead's decision, for the owner); "Oh No!" given to Cedric by its place, unsure, as are two of Richard's
  lines in the Queen's pitch range. The ground's bake holds the jail twice, finished and as the challenge began it (layout instances 122-131, not
  known to the plan), hanging 20 m up; the player's is the challenge's own, life-size on the meadow by the arrival. The
  plan (`game/data/jailSet.ts`, the tenth of `SET_PLANS`) is read off the original: the four `c5_*` bricks match its
  parts vertex for vertex; its walls and battlements come from `models/challenge 5` (one new `objrig` entry, `c5_ground`;
  on this machine already; like all of `public/assets`, and the script that makes it, it is not in the repository). A module may now have one scale and a place in its set,
  and `loadModuleParts` hands every asker its own parts; the nine sets' plans are unchanged. One new trigger, `{ set }`:
  the pieces laid are the challenge's cursor, so saves resume half built and the home bench's set is never touched. Done,
  the jail is in `builtSets`, first in the home workshop's list; it is marked a jail as the Jail Cell and the Jail Tower
  are (`isJail`, for G-18a), and stands at Ground V alone until Challenge VI has the player place one. VI opens on Challenge V
  done (an earlier save that visited V but not VI finds VI locked again until then: for the owner). Found and fixed at the root: every set part of one material — 226 of the nine sets' 688 —
  was laid unseen on the home bench (measured on main: 222 of 679, each set at its last piece but one). Goldens first on the base (12), five
  changed on purpose; 29 new tests; 27 take-outs, all failing. The suite 123 files, 1213. Live, on the code as it ships: the
  challenge played with W, the mouse, the arrow keys and E, Tam at the player's side, 26 lines in order; the half-built home
  set untouched, the Gather Race still V's Trial. The review found that Richard's workbench kept the player from working a
  site, a cart or a cannon of his own near it until the challenge was done; the adversarial check, that with Tam beside him
  he still could not, and that the bench's reach ended just behind the jail's back wall, where E sent him home: all fixed.
  Logged, not fixed: **a placed piece at a destination stops nobody — the jail is walked
  through — and G-15b's strongholds need it to**; the home workshop offered only to a look above the bench, and its list
  shut while a set is laid out; Tam beside the player takes every other E; the challenges' fixtures stood whatever is there;
  E already down as a challenge completes is "Return Home" at once (for wave 76.5, whose ceremony starts then).
- **#320 — Wave 76.5** (G-14b): Richard's Challenge VI and the Knighthood — the campaign's end. At his workbench the
  player paints the finished jail — a colour, then its door, its window, its battlements, as the voice line says it;
  saved (`jailPaint`), and worn by every Richard's Jail he has — and is given it: `c6_jail`, in the Build Bar at home
  and on any claimed plot, at the Jail Cell's price, free on the ring Richard marks. He raises it there, and the
  original's scene 4 plays, as we read it — the plan did not know it: it has no words, and two figures of its own —:
  Princess Storm, sword drawn, marches Cedric into it, his hands up, and the door shuts on him. Cedric's word behind the bars is G-09's
  `c1s03t1b` (for the owner: none was written). 9 of the 17 lines said, 8 cut for teaching the 2000 interface; all
  Richard's, "Good!" too short to be sure of. Then the deed "Knight of Leo's Court" and the King's ceremony for a title:
  one sequence, two ways in (`beginCeremony`, `bestowTitle`; **G-34b's endings can call it**), no rank, experience, perk
  or unlock touched, never on top of a rank's, the same for a player sworn to Cedric (for the owner). Found and fixed at
  the root: every knighting was held under the hill, the King 15 m over the player's head, undrawn by night and before
  his reveal (0 meshes of him at the player's height on main, 8 on the change), and once he could be seen he had no sword
  to knight him with, and vanished as it ended; **a leap took a figure metres up** (the King's congratulation 2.7 m, the
  villagers' idle fidget as high, the player's "Grr!" over 5: a clip played once has the hips at the rig's own scale now,
  the walk's and the run's bob still as they were, wave 75.2's logged entry); "Return Home" answered a control already down
  (76.4's logged entry: it answers only a press made on it now); a piece on a marked site was laid at the claim's height, so
  Challenge II's wall could go up 20 m under its site, and a site far from the claim was out of the build view's reach;
  **Tam**: every E beside him was "Talk to Tam" (nothing chopped, hammered or opened; he is greeted last now, by a player who
  looks at him), and E on "Return Home", or a knock-out, left him kilometres behind. Goldens first on the base (26, 21 of
  them new), seven cases changed on purpose; 92 new tests; 119 take-outs, all failing. The suite 127 files, 1305. The review
  found five more, fixed: the ceremony held unseen under the pause menu or in Photo Mode (a line's end now counts in the
  runner's next frame, for all six challenges), the player's jail half built at Ground V, the paint open under a Trial, the
  gift to be had again and again, and eight wires no test held. Live on the change: the challenge played with the
  player's controls, ten lines in order, the jail built again at home; saves reloaded at the painting and in the middle
  of the march; all six challenges to their ends. Logged, not fixed: the HUD's buttons stay up in a ceremony, and one cut short by closing the page is not
  held again. The jail's shut door stops nobody (76.4's entry; G-15b's to settle). **This closes the campaign: waves
  76.1 to 76.5.**
- **#321 — Wave 77.1** (G-15a): Outlaw hideouts grow and drive raid pressure. Two bands with names of their own lie up
  away from home — the Reed Wolves at The River Landing, the Broken Lances at The Sister Keep —, their sites data
  (`data/hideouts.ts`, held by `validate.ts`: not Cedric's world, nor a settlement's, nor a ground; 40 m square on the
  walkable rects, measured live level to 2 mm, y 14.33 and 15.69, **the spots for 77.2's camps**). A saved row a site
  (`SaveGame.hideouts`; an old save begins them on its own day). On G-04's day hook a band grows a strength every two or
  three days by the day's count, about eleven to full, the same by the clock, a bed or a knock-out; `burntOut` waits for
  G-16a. ONE number, `hideoutPressure`, scales `raidDue`'s curve, adds raiders and, from strength 4, the ram and the
  ladder; the raids it adds are the bands' (a source settled as the horn sounds; main's mix exactly with none), for a
  Cedric-sworn player too (under a bandit of their own, not Gilbert), named once scouted; settlements are raided by
  them, a neutral player's too from day 2, wherever their pressure is the higher (this wave's rule for OD-20's 'adds a
  source': one sworn to a house to the full meets only the other's riders there), the source kept to the fight's end; the caravan's quote and its roll one number, with the reason. The player pushes back (the lead's
  addition, until G-16a): a band's raid beaten off costs it a strength. Scouted by a visit (45 m), a tamed falcon, or
  G-19's call; a found band has its dot and its line on the travel map, **no waypoint** — no camp yet. OPEN-087 closed:
  POIs have a kind, and Cedric's camp, the crypt, the arena and Richard's post at each ground are on the map, each behind
  its own lock, Richard's post with his face. Notices at strength 2 (unfound) and 4, each again when a beaten band climbs
  back. OD-06: at the pressure's top 0.507 raids a day (0.367 with none).
  Goldens first (11), two changed on purpose; 48 new tests; 33 take-outs and the lead's 9, all failing. The suite 129
  files, 1364. Live on
  the change: fourteen nights in a bed grew both bands to 5, the Reed Wolves found on foot and on the map, a save
  reloaded, a home raid of Gilbert and four with the ram, a neutral settlement raided and held, the caravan at 32%; main's
  own save continued on it, the bands begun on its day and grown by the bed and by the clock. A player who beats off
  every band's raid holds the two at 3.8 of 10 on average before he meets Cedric (6.2 with Cedric at large, 8.2 sworn to
  him). The adversarial check: whose raid it is follows the oath as the raiders come, and a saved list not the sites'
  own is made theirs. Final build fbx0PzgQ_9es_v50ZSYo7: every probe
  run again, all clean, the nine places by their dots; a player sworn to Cedric met five bandits and the ram, no
  Gilbert.
- **#322 — Wave 77.2** (G-15b): Camps and castle-set strongholds stand in the world. A band at 1-2 keeps a camp at its
  spot — its fire, three canvas tents, an armory stand and stores, on the ground measured in 77.1 — with a sentry a
  strength, plain bandits hostile to all (never Gilbert; Cedric's own guards unchanged); scattered or burnt out, the cold
  fire and nobody. From 3 its stronghold, the first socket site off home (`st.sites`, layout `'stronghold'`): 32 m
  square, four corners and twelve runs of the keep's own castle set, its gate turned to the arrival — at 3 bastions and
  low walls, the gate's gap open; from 4 turrets, crenellated runs and the shut gatehouse, with crossbowmen on the runs
  beside the gate (and at 5 the side walls), standing on the walk as drawn (3.84 m, measured: the part's 3.6 is 0.24 under
  it) and shooting the player over the parapet. Raised at the band's dawn (a 77.1 save's at its next), left standing when
  it is beaten back, the band's and never the player's. Solid to the player, the walkers, line of sight and the enemies
  there; a ruin is a breach. Settled with it: placed pieces at a destination stop the player (Richard's jail, a claimed
  plot's walls) and are on the walkers' grid there (its band was measured from 0, metres under the bake's ground, so no
  piece at a destination was ever on it), an enemy there routes on that grid; the keep's foundation is refused away from
  home, its tile locked with the word. The map's dot stays card-only. Goldens first (6), none changed; 21 new tests; 18
  take-outs, all failing. The suite 131 files, 1391. Live on the implementer's last build `UNB7ljHOCJgQkurqjN2UX` beside
  main's: the stronghold stops him at its wall and gate and lets him through the gap, the crossbowmen and sentries took
  him from 10 to 3.34 in two seconds (the crossbow alone: 10 to 6.87 in five, the evidence pass), the jail and a wall on
  a claimed plot stop him (main: through), a bandit goes round the
  wall (main: through it); save, reload, Continue the same. (evidence pass, 2026-12-15: independent re-runs on main
  `CqGKxfXGbW4bxiITtdfC6` (3101) and the change `W8cjHcp_Uqla_k3mJ09Y3` (3102), see ROADMAP.md's three entries —
  confirmed but for one number: the crossbow alone takes 10 to 6.87 in 5 s; the 3.34 in two seconds had the band's
  sentries, made up again, on him too. 30 of 33 independent reverts fail a test; the three that do not are named in
  ROADMAP.md, the one that matters `step.ts`'s walls at a destination.) (fix stage, 2026-12-15, on the rebuilt
  `Rv4PHqTLI6V8j6rr-deej`: the gate's sentries are now counted by their homes, not by number. A camp's men walled in
  the bailey when the band grew while the player was away had kept them away, and now the two come before the gate
  beside them. A `stepEnemy` test now holds a bandit outside the shut ring. Both new tests fail without their fix. The
  suite is 1393 tests, and the wave's probes were run again on that build with the same numbers; see ROADMAP.md.) (own
  check, 2026-12-16: the diff read whole; Cedric's guards still come at the player on their destination's grid, as on
  main; the camp's weapons rack, which drew as a toy castle tower, is the Armory Stand; and a fault of main's logged in
  ROADMAP.md — the raiders of Defend the Plot and of a settlement's raid come up 75-135 m off and never come to the plot,
  so a band's settlement raid is outlasted, and counted beaten, without a fight.) (the lead's skeptic and
  its fixes, 2026-12-16/18, each with a test: the player's bolts passed through every enemy at a destination and his bar
  was drawn in the ground; a crossbowman was struck from below his wall and knocked off into the air; a felled man stood
  again at the next tick; a band's men never left when it weakened; a Castle Wall was walked through on a slant at the
  seam of its boxes, at home too; Storm was silenced by a band man 110 m off; a ranged enemy at a destination shot
  through the player's walls. The suite 131 files, 1401.) (final build `TTEb5LCjOgLXgCIy3_ijG`, 2026-12-18:
  20 runs beside main, every one clean — the build view's wall stops him from both sides, straight and on a slant (main:
  through it all four ways); his bolts land on a sentry and the readout names him (main: four bolts, none lands); as he
  comes the band stands as its strength calls for, the camp's two gone; see ROADMAP.md.)
- **#323 — Wave 78.1** (G-16a): Storm a camp and burn it out. A new attacker-side runner (`game/assault.ts`: an origin
  and a radius at one destination, phases in order, a win, a loss — gone from the destination, a knock-out with it, or
  past the radius —; one at a time, the arbiter's `'assault'`, not saved), reused next by G-16b's breach (it begins at
  the waves), G-24b and G-33a; only waveDefense's spawn timer reused (`spawnDue`, its goldens unchanged). The band's side
  (`game/hideoutAssault.ts`, `HideoutAssaultRunner.tsx`, `AssaultBanner.tsx`): a band at 1-2 is stormed as the player
  comes within 25 m of its fire or strikes one of its men (within 60 m) — no menu, "Storm the Reed Wolves' camp!"; a
  stronghold's (3+) is G-16b's, and one beaten below 3 is stormed through its walls only while their gate is not shut.
  *Sentries* (the director holds, making none up; a man who flees is out of the fight), *waves* (1: one of two; 2: two
  of three; on a ring 14-18 m about the fire on the band's own walkable ground, never waveDefense's ring), *torch* (the
  camp has no stockade — its three tents, crates and barrels are what burns: E held 1.2 s at each, 8 s of fire with a
  dragon's blaze, then charred). Won: burnt out 5 days (strength 0, no pressure, no growth till then), 40 gold and 40
  xp a strength, half the plunder ledger paid back once and the ledger emptied; the camp drawn charred and the map's
  card "burnt out — quiet for N days". Lost: the band as strong, the counter-attack gone, the burnt standing again, its
  men made up by the director. A home raid waits on the assault, and no assault begins over another major event.
  Goldens first (6), none changed; 16 new tests; 35 take-outs, all failing. The suite 133 files, 1423. Live on the
  change's last build `P7L-UHq4er5WgHolEJzMQ` beside main `c7_-RKfKFSxLT8Hfj2T8Y`: by the map and on foot the assault
  began 24.9 m from the fire, the sentries fell to the attack button, each part burnt by E held at its prompt; the band
  0 / burntUntil 5, +80 gold, 6 stone and 3 wood logs back, pressure 1.30 → 1.00; a loss at 60.0 m on foot; a save
  mid-assault reloaded to the camp as it was. Main: no assault. A live run found the fleeing-sentry loss (fixed, with a
  test). (Evidence pass, independent: tsc clean, 1423 tests, the build clean (`hWYwBsipow8zGgqnowGos`); 31
  reverts, 29 fail a test, the spawn refactor passing by design and `campGround`'s walkable check untested (live, all
  1 080 ring points walkable on the grid); live beside main the same story — main no assault, men made up within 40 s;
  the change begun at 24.9 m, burnt out, +80 gold, 6 stone / 3 wood back, pressure 1.30 → 1.00, lost at 60.2 m, a
  load mid-assault as it was; see ROADMAP.md.) (Review fixes: a dawn mid-assault no longer grows the band stormed —
  it raised its stronghold round the fight and kept the walls after the win —, and the waves' walkable check is tested
  against a walled camp's grid; 1425 tests; live on `tfHNAPl8Wx2SLtUd2APAu` a dawn mid-assault left the band at 2 with
  no walls, and the dawn after the loss grew it to 3.) (Own check: a wound a sentry carries no longer begins the storm
  again as the player comes back within 60 m — only a strike now does, with a test that fails on the old rule; a part
  alight now sends up a column of smoke, the flames alone reading from 10 m as faint glows; 1426 tests.) (Final build
  `nFORnAblp-zH_l1HPwpHi`: the storm, the loss, the load, the dawn and the strike all as above, beside main's no
  assault; see ROADMAP.md.)
- **#324 — Wave 78.1a** (F-19, not in the plan as written: a fault logged by wave 77.2 and fixed before 78.2 at the
  owner's word): The raiders of Defend the Plot and of a settlement's raid come to the plot. Both came up about the
  destination's origin, 95-170 m from the claimed flag, and wandered there, so the fights were won by waiting, and a
  band was the weaker for a raid outlasted. Now each comes up 20-30 m about the flag, on walkable ground with a way to it
  (`game/plotRaiders.ts`, handed to `waveDefense.ts`'s core as `send`), makes for the flag and keeps to it (`mob.plot`),
  and turns on the player within 10 m, or from as far as any enemy once struck. A band's raid weakens it only if it was
  fought: a raider felled there, or struck till he ran. Goldens first; those for where a raider comes up and for a band's
  raid held changed on purpose. 12 take-outs, all failing; the suite 135 files, 1440. Live, the player idle at the flag:
  main (`cHV8-WkmMjmzkuHmXd_k6`) — no raider within 76 m of either flag, both plots whole, the band 4 → 3; the change
  (`BKAUSPoNVZpL6f42HOSqR`) — at the plot in 4-11 s, the Trial lost at 22.8 s, the raid at 24.5 s, the band still 4. A
  new character of level 0 is knocked out 16-30 s into a settlement's raid at every size, logged in ROADMAP.md for the owner. (Evidence pass, `lUknOk0XK4C_WdfLslnRy` beside main's
  `cHV8-WkmMjmzkuHmXd_k6`: main's raiders never nearer the flag than 59 m, both plots whole, the band 4 → 3 unfought; the
  change's at the plot within 3-18 s, the idle player's plots lost at 26.6 and 20.7 s, a lost raid leaving the band as it
  was and one held and fought taking it 1 → 0; 18 reverts each caught. Invulnerable and fought, Defend held 1 of 2 and a
  settlement's raid 1 of 5 — see ROADMAP.md.) (The review's fix: the plot's drain, set when no raider ever came, from 5
  a second a raider (the Trial) and 6 (the raid) to 1 for both — one raider at the plot the whole fight does not take
  it, two do. On `h7o7D9CNoEHUyFG1kU75-`, idle, both still lost (45.3 and 80.7 s); fought, invulnerable, two runs at
  each size, all held — Defend 79 and 91 of 100, the raid at 3, 4 and 5 live 58-119 of 120.)
- **#325 — Wave 78.1b** (F-20, not in the plan as written: a fault logged by wave 77.2 and fixed before 78.2 at the
  owner's word): The battlement bonus measured from the ground under the player. `onBattlement()` and the HUD took him
  to be on a battlement whenever his feet stood more than 1.75 m above 0 — at every destination, its ground 13-16 m up the
  bake, and on home's hills — so every bolt and arrow there did 1.25 times its damage and the HUD said "Battlement —
  bonus damage" on open grass. Now his walk publishes the ground under him (`playerState.groundY`: the bake away from
  home, the bare terrain at home) and the rule measures from it; the HUD reads the one rule. 6 new tests (on main's code
  4 of the first 5 fail, the keep's walk passes); 3 take-outs, each failing. The suite 136 files, 1446. Live on
  `XnCZcZhhLOEJPb9OQWVAQ` beside main `RXdViMkqt6-BErhV5vt6m`: at The River Landing main says "Battlement — bonus
  damage" and a bolt does 8.75, the change neither (7); on the home keep's wall-walk, climbed by a Siege Stair, both say
  it and do 8.75. The review: ship; its one defect, fixed — a knighting, the walk held still, stood him on a battlement
  15 m over the home ground it had last published. Every ranged hit away from home is now a fifth weaker than on main
  (a bolt 8.75 → 7) — for the owner. Final build `XE8DRLMH1Hf9BRKqsVtcu`.
- **#326 — Wave 78.1c** (F-21, not in the plan as written: a fault the owner met mining, fixed before 78.2): Rocks
  drawn where they stand. three works an instanced batch's culling sphere out once, the first time it culls it, and
  keeps it. A quarry mined out takes its batch down; the first boulder back mounted it again, and every one back after
  it, outside that boulder's sphere, was drawn only while the first one's spot was in view — gone looked at straight,
  in part as he turned away. Away from home the batches kept home's quarry's sphere, 3 km off, and The Frozen Pass's
  rocks were never drawn. Now `InstancedSubMeshes` sets each batch's sphere from where its instances stand each time
  they change (`instancesSphere`); culling stays on. 4 new tests; the take-out fails all 4. The suite 137 files, 1450. Live on
  `K0uLbua4Xml3T_I63PX48` beside main `RXdViMkqt6-BErhV5vt6m`, the quarry mined out with the held button and every
  boulder back: main — 7 of 8 outside their sphere, the last back not drawn looked at straight, its shadow there; the
  change — all drawn, at every turn. Final build `A4u8wT4dt8QR0vA8pl0D2` beside main
  `goPFqKJmhGwqGOCnar6f1`: the same, and The Frozen Pass's two rocks in view drawn (main: never). The review: ship,
  no defect.
- **#327 — Wave 78.2** (G-16b): Besiege a stronghold. A band whose stronghold has no way in (`strongholdWayIn`: its
  gatehouse standing shut and no piece in ruins — from 4, or beaten back below it behind the walls it kept) is besieged; one with
  a way in (the gap at 3, a ruined or burst gate, any ruin: OD-01) is stormed as a camp is (`stormable` widened; walled,
  its sentries are its men on the ground and its waves come up in the bailey, never in a wall's box). The siege
  (`game/siegeCamp.ts`, `game/strongholdSiege.ts`, `SiegeCamp.tsx`; a major event, `'siege'`; not saved): a camp raised
  with E held 26 m out on the gate's axis (no claim); each finished home engine a copy in the train, deployed with E held
  — a free, `gift`, `siegeOf` copy, never saved, carried or blueprinted, packed at the end — on the next bearing 15°-45°
  off the axis at the distance the ball itself is flown to reach the gate (`stepBall`, now Cannonballs.tsx's step too),
  aimed by its placed `yaw`; a ram before the gate. Copies reload (2.4 s after the player's shot, 4.2 s after a crew's);
  crews hired at the camp's tent (15 gold a strength, buyOffer's way) loose theirs at the gate for free, at automatic
  credit (OD-04 A); the band sallies every 40 s (1/2/3 at 3/4/5). A stronghold's pieces take x12 HP (`siteMaxHp`); a ram
  batters its gate and bursts it only at a quarter. The breach hands on to the storm (`stormHideout(dest, 'waves')`,
  within 50 m of the fire), three waves (9/11/13 at 3/4/5); won, the band's men still there go. The siege and a storm
  where he stands hold the band's growth and its dawn mend; Return Home is held 1.5 s mid-siege; a knock-out ends it
  before its dawn (through `knockOutHooks.ts`, a leaf: no import cycle). Also: Emplacements skips the crewed engine; every engine's launch sound is positional, the enemies'
  too. Cut: (H) the charges at the gate (78.2b). Live beside main `8LCDye0j_nwX7fDzGkb_i`: one crew 4.40-4.80 HP/s (90-98
  s a gatehouse); the crew and the player crewing 10.0 HP/s (43 s), or fighting two sallies 3.6 HP/s; breached 67-100 s
  after the hire. The review (two): fix first — a held E at the tent hired a crew every 0.6 s (now one a press: a
  `once` target), and four fixes no test pinned (now pinned). The own check: the import cycle the knock-out's import
  closed (its hand-off NaN with `hideoutAssault.ts` loaded first) broken; packed copies' HP records cleared; a band
  beaten back below 3 behind whole walls besieged, and not promised a mend; the storm banner's sentry count. Final
  build `UUaWyZfkunIUXWTJsSjtu`; the suite 140 files, 1486 tests; the import graph the same as main's.

## Owner decisions

(A) = asked and answered by the owner on 2026-10-31. (R) = settled by the plan's recommendation; the owner may override it at any time, and the items it touches name it.

| Id | Decision | Answer | Items |
|---|---|---|---|
| OD-01 | (A) Should finished keep walls stop raiders, the player and line of sight? | Solid to everyone. Raiders enter by gate, ram or ladder, or batter a wall or gate piece; a destroyed piece is a breach until repaired. | G-02, G-03, G-05, G-15b, G-16b, G-32a |
| OD-02 | (A) Can raiders take goods, and what may a lost raid cost? | HARSH: uncapped theft (what a raider carries drops when he is killed before escaping); battered pieces become repairable ruins; a lost raid (player knocked out and garrison beaten, or raiders holding the field) destroys buildings outright, scaled by raid strength. | F-17, G-05, G-06, G-07, G-17a |
| OD-03 | (A) Should Richard's voiced campaign replace the challenge grounds' minigames? | Campaign first: the voiced campaign is the grounds' main mode, ending in Knighthood; the minigames stay replayable from 'Trials'. | G-12a, G-12b, G-13, G-14a, G-14b |
| OD-04 | (A) What should a cannonball or charge kill pay? | Split by who fired: crewed shots and player-placed charges pay full XP, the purse and final-stand credit; automatic emplacements (including villager- and mercenary-crewed ones) pay the purse with the right name at today's lower XP. | F-11, G-13, G-16b, G-32a |
| OD-05 | (A) What may an unattended settlement lose to an off-screen raid? | Besieged, then lost: yield paused, garrison wounded, a raven warns; if not relieved within about 2 in-game days it changes hands and must be retaken with the hideout-storm encounter. | G-24a, G-24b, G-33b |
| OD-06 | (R) How often, and at what hours, may home raids come? | Any hour by a per-hour chance weighted to dusk and night, averaging at most about one raid per in-game day, always after a 30-60 s horn; hideout pressure scales the same curve. | G-04, G-15a |
| OD-07 | (R) How are buy-then-sell haggle loops stopped? | A same-market floor: a buy price is never below the sell price of the same item at the same market for the player's current haggle; Wit stays uncapped; cross-market profit is intentional; ships in Ground Truth (F-16). | F-16, G-31 |
| OD-08 | (A) Should world ticks run in build mode and behind panels? | Run in build mode and behind panels; freeze only when paused or during a ceremony. | F-14, G-04, G-20 |
| OD-09 | (R) Enforce 'the homestead is uniquely free-build' at settlements? | Settlements stay free-build (empire decision 4 formally reversed); town plans are additive. | G-23, G-26 |
| OD-10 | (R) How is the workshop introduced, and what does the campaign grant? | The campaign's jail is the workshop's starter set; the campaign grants a Knighthood deed and a non-rank ceremony variant without changing rank formulas. | G-14a, G-14b |
| OD-11 | (R) Make the unit tests gate merges? | A step inside the existing required job, so tests gate auto-merge at once with no settings change. | F-07 |
| OD-12 | (R) Should the clock mirror stop marking the save dirty? | The clock mirror stops marking the save dirty; time is still written with any other change, at Save & Quit and in F-08b's tab-close flush. | F-08b |
| OD-13 | (R) Music: ratify ambience-only, or source tracks? | Ambience-only is ratified (no music exists in the extraction); the slider is renamed 'Ambience'. | F-10b |
| OD-14 | (R) Keep the window.__kk* debug hooks in production builds? | Keep them; every evidence pass probes production builds through them. | F-06 |
| OD-15 | (R) Who can besiege the Rival Castle, and for whom? | Any allegiance: crown-sworn players take it for King Leo, others for their own house. | G-32a, G-32b, G-33a, G-33b |
| OD-16 | (R) What does reaching an Act III ending mean for the save? | An ending plays a ceremony and epilogue that change the realm, then free play continues with NG+ offered. | G-34b |
| OD-17 | (R) Housekeeping: dead stabled/mounts store copies, scheduledCourtNpcs/CourtNpc.schedule, the 'commands' PanelId, SaveGame.playerPos? | Delete the dead stabled/mounts store copies (with F-09), scheduledCourtNpcs/CourtNpc.schedule (with G-12a) and the 'commands' PanelId (OPEN-079, with F-06); keep SaveGame.playerPos optional and documented. | F-06, F-09, G-12a |
| OD-18 | (A) What do the siege engines attack first, and how is the climax built? | Strongholds, then the castle: bandit strongholds built from castle-set catalog pieces (fully breakable and solid) are the first siege target; the Rival Castle capture is the climax, with breakable sections overlaid where a geometry probe of template-05 allows and ladders over the baked walls. One multi-site socket model (G-36) serves both and the town plans. | G-36, G-15b, G-16a, G-16b, G-32a, G-32b, G-33a, G-33b |
| OD-19 | (A) How does the plan run? | Run all waves, one PR each, without stopping except for real design questions. | — |
| OD-20 | (R) Whose men hold the hideouts, and whom do they raid? | Outlaw bands hostile to every allegiance. Their pressure adds an outlaw raid source at settlements even at neutral standing (a deliberate change to settlementRaid.ts:69-75), and Cedric-sworn players face them too. No hideout sits at CEDRIC_WORLD. | G-15a, G-24a |
| OD-22 | (R) Should rebuilding a ruin cost materials? (logged by wave 68) | Yes: a ruin's rebuild charges its repair bill at 0 HP, the piece's whole cost, the dragon's ruins included, so letting a piece fall is never cheaper than mending it. Built in wave 73 (#312): `repair.ts`'s `rebuildCost` (repairCost at 0 HP), paid as the work starts; short, the rebuild waits with a notice (told the builders once, not every sweep). A ruin pulled down or undone gives nothing back, and a battered piece refunds what it is worth as it stands (`pieceWorth`: its bill less its repair), so no pull-down or undo dodges the bill. (Waves 68-72 raised a ruin free, as the dragon's always were.) | G-05, G-07 |
| OD-21 | (R) Should the graphics-quality tier cap population? | A uniform population cap; the graphics tier limits only how many villagers are simulated as agents, so yields and caravans never depend on a rendering setting. | G-23 |

## Arcs

- **Ground Truth.** Clear every logged bug and every defect that loses progress, money or trust (saves, carry, raid payouts, hotkeys, blast credit, haggle loops, the global roster cap) before the game grows. Unit tests gate every merge from Wave 63 on.
- **Walls That Hold.** Make castle design decide raids: one multi-site socket model, repairable ruins before anything batters a wall, solid keep walls with a real gatehouse, road-borne raids from chosen sides at any hour after a horn, uncapped plunder with pursuit, a garrison armed from the forge, and lost raids that cost buildings.
- **Voices and Steel.** Use the original extraction the remake left on the shelf (77 clips, the missing sounds, 196 voiced challenge lines): recorded voices with subtitles, weapon-true fighting, knockdowns, and Richard's voiced campaign to Knighthood and the workshop's first set.
- **Bandit Country.** Give raids a source: outlaw hideouts that grow into castle-set strongholds, the first siege target (storm, burn, siege train, mercenary crews, breach), named captains who remember you, and prisoners whose fates feed gold, intelligence, allegiance and population.
- **A Living Realm.** Turn the village and the settlements into an economy that consumes and grows: hunger, warmth and morale, a tavern and infirmary, population growth, a realm overview with raven dispatches, garrisons that hold settlements off-screen, settlements that can be besieged, lost and retaken, and town plans.
- **The War of Two Houses.** Give the allegiance axis a story and an ending: richer errands, Chronicle Act II, a realm control map with regional markets, the siege and capture of the Rival Castle, and Act III's decisive battle and endings, after which free play continues.

## Waves at a glance

Every row is one PR. A sub-wave label (63.4) is its own PR; a lettered id (G-12a) is one part of a split item.

| Wave | Item | Title | Size | Kind | Arc |
|---|---|---|---|---|---|
| 62.1 | F-01 | A raid survives Options/Stats: director counters move out of Enemies refs | S | fix | Ground Truth |
| 62.1 | F-17 | A knock-out mid-raid no longer pays the raid out as a victory | S | fix | Ground Truth |
| 62.2 | F-02 | One world-solids list: huts and signpost stop everyone; trees and rocks steer walkers | M | fix | Ground Truth |
| 62.2 | F-13 | No 'glue' when walking at a cart you just grabbed | S | fix | Ground Truth |
| 62.3 | F-03 | Merchant team: one gait clock per frame, tails no longer charted as legs | S | fix | Ground Truth |
| 62.3 | F-04 | The merchant eases into his stall instead of turning in one frame | S | fix | Ground Truth |
| 62.4 | F-05 | Tourney Grounds card trees cut out instead of drawing white cards | M | fix | Ground Truth |
| 62.5 | F-06 | Crash boundaries and an error log (absorbs React #177) | M | robustness | Ground Truth |
| 63.1 | F-07 | Unit tests run inside the required CI job | S | robustness | Ground Truth |
| 63.2 | F-08a | Saves never fail silently: Save & Quit stays in game on failure; autosave retries | M | robustness | Ground Truth |
| 63.3 | F-08b | Tab-close flush, a shadow copy and a recovery slot; the clock stops dirtying the save | M | robustness | Ground Truth |
| 63.4 | F-09 | buildSave keeps a carried piece or keep, and stamps SAVE_VERSION | S | robustness | Ground Truth |
| 64.1 | F-10a | Input truth: the Collection Book key, rebind conflicts, hints that name your keys, a touch toggle that works | M | fix | Ground Truth |
| 64.2 | F-10b | Escape closes Options, Credits and Help; the music slider becomes 'Ambience' | S | fix | Ground Truth |
| 64.3 | F-11 | Blast kills name the right foe and hand over the purse; who fired decides the XP | S | fix | Ground Truth |
| 64.4 | F-12 | King Leo's 4th lore line shows the words its audio actually speaks | S | fix | Ground Truth |
| 64.5 | F-16 | The same-market haggle floor: buy-then-sell loops stop printing gold | S | fix | Ground Truth |
| 65.1 | F-14 | The world keeps living in build mode and behind panels | M | robustness | Ground Truth |
| 65.2 | F-15 | Destination hillsides walk smoothly; eye height stops trailing climbs | M | fix | Ground Truth |
| 65.3 | F-18 | Settlement residents stop filling the home roster | S | fix | Ground Truth |
| 66 | G-01 | Import the original bank through a tracked manifest, with an on-demand voice loader | M | foundation | Voices and Steel |
| 67 | G-36 | Socket sites: the keep's single socket model becomes a multi-site socket and section state | M | foundation | Walls That Hold |
| 68 | G-05 | Ruins and repair: battered pieces become repairable ruins | M | feature | Walls That Hold |
| 69 | G-02 | Keep walls stop people; the keep gatehouse opens and shuts | M | feature | Walls That Hold |
| 70.1 | G-03 | Raiders peel off to different sides, the ram comes by road, the ladder goes up where they are | M | feature | Walls That Hold |
| 70.2 | G-04 | Raids at any hour, announced by a horn; the day-rollover hook and the major-event arbiter | M | feature | Walls That Hold |
| 71 | G-06 | Plunder and pursuit: raiders strip your stores and run for the road | M | feature | Walls That Hold |
| 72 | G-08 | Arm the garrison: tiered weapons for defenders, a rally order and a pinned balance table | M | feature | Walls That Hold |
| 73 | G-07 | Lost raids: the garrison fights on while you are down, and a lost raid razes buildings | M | feature | Walls That Hold |
| 74 | G-09 | The cast finds its voice: Cedric's taunts, court barks, soldier voices, and subtitles | M | content | Voices and Steel |
| 75.1 | G-10 | Weapon-true fighting animation | M | feature | Voices and Steel |
| 75.2 | G-11 | Knockdowns: finishers, blasts and ram strikes knock enemies flat | M | feature | Voices and Steel |
| 76.1 | G-12a | Richard's Challenge I: the voiced campaign begins, and the minigames become Trials | M | content | Voices and Steel |
| 76.2 | G-12b | Richard's Challenges II-III: raise the wall; haul the cannon onto the platform | M | content | Voices and Steel |
| 76.3 | G-13 | Richard's Challenge IV: man the engines and bring down Cedric's tower | M | content | Voices and Steel |
| 76.4 | G-14a | Richard's Challenge V: build the King's Jail, the workshop's first set | M | content | Voices and Steel |
| 76.5 | G-14b | Richard's Challenge VI and Knighthood | M | content | Voices and Steel |
| 77.1 | G-15a | Outlaw hideouts grow and drive raid pressure | M | feature | Bandit Country |
| 77.2 | G-15b | Camps and castle-set strongholds stand in the world | M | feature | Bandit Country |
| 78.1 | G-16a | Storm a camp and burn it out | M | feature | Bandit Country |
| 78.1a | F-19 | The raiders of Defend the Plot and of a settlement's raid come to the plot | S | fix | Bandit Country |
| 78.1b | F-20 | The battlement bonus measured from the ground under the player | S | fix | Bandit Country |
| 78.1c | F-21 | Rocks drawn where they stand: an instanced batch culled against its instances as they are | S | fix | Bandit Country |
| 78.2 | G-16b | Besiege a stronghold: siege train, mercenary crews, breach | M | feature | Bandit Country |
| 79.1 | G-17a | Nemesis captains | M | feature | Bandit Country |
| 79.2 | G-17b | Captain traits and trophies | M | feature | Bandit Country |
| 80.1 | G-18a | Take prisoners: bind the knocked-down and march them to a jail | M | feature | Bandit Country |
| 80.2 | G-18b | Jails that hold: a clanging door, prisoners in the cells, captured captains | M | feature | Bandit Country |
| 80.3 | G-19 | Prisoner fates: ransom, informants, reform, hand-over and jailbreaks | M | feature | Bandit Country |
| 81.1 | G-20 | Villagers eat from your stores | M | feature | A Living Realm |
| 81.2 | G-21 | Warmth and morale | M | feature | A Living Realm |
| 82 | G-22 | Civic buildings: the tavern and the infirmary | M | feature | A Living Realm |
| 83 | G-23 | Populations grow, at home and in settlements | M | feature | A Living Realm |
| 84 | G-25 | Ravens and the realm overview; Stats joins the menu | M | feature | A Living Realm |
| 85.1 | G-24a | Garrisons hold settlements while you are away; off-screen sieges | M | feature | A Living Realm |
| 85.2 | G-24b | Settlements lost and retaken | M | feature | A Living Realm |
| 86 | G-26 | Settlement town plans | M | feature | A Living Realm |
| 87.1 | G-28a | New errand goal kinds: escort, reach, protect, capture, timed delivery | M | foundation | The War of Two Houses |
| 87.2 | G-28b | Errands from the state of the realm; calling hooks | M | feature | The War of Two Houses |
| 88 | G-29 | Chronicle Act II: the Bull's war | M | content | The War of Two Houses |
| 89 | G-30 | The War of Two Houses: a realm control map | M | feature | The War of Two Houses |
| 90 | G-31 | Regional markets and the settlement charter | M | feature | The War of Two Houses |
| 91.1 | G-32a | The Rival Castle: a geometry probe, a breakable gate, and the siege | M | feature | The War of Two Houses |
| 91.2 | G-32b | Ladders over the baked walls; crossbows on the wall-walk | M | feature | The War of Two Houses |
| 92.1 | G-33a | Storm the courtyard and defeat the castellan | M | feature | The War of Two Houses |
| 92.2 | G-33b | The Rival Castle as a prize settlement | M | feature | The War of Two Houses |
| 93.1 | G-34a | Chronicle Act III: the decisive battle | M | feature | The War of Two Houses |
| 93.2 | G-34b | Three endings, an epilogue, and NG+ | M | content | The War of Two Houses |

65 PRs in all — sizes: 12 S, 53 M.

## The waves, and why each sits where it does

- **Wave 62.1 — A raid survives Options/Stats; a knock-out is not a victory** (F-01, F-17): BUG-8726 is a logged raid-loss bug. The knock-out payout is a closely related bug in the same director bookkeeping (raidActive with zero raiders), so the two share one PR. Module-level director state also makes every later raid wave testable in vitest.
- **Wave 62.2 — One world-solids list; no cart glue** (F-02, F-13): BUG-8614 is logged; OPEN-025 is a logged two-id skip in the same collide.ts building loop. The shared solids module is what keep walls, strongholds and the Rival Castle plug into.
- **Wave 62.3 — Merchant team gait and turn** (F-03, F-04): Two small, closely related logged bugs on the same merchant.
- **Wave 62.4 — Tourney Grounds card trees** (F-05): A logged visual bug whose fix depends on what the probe finds, so it ships alone.
- **Wave 62.5 — Crash boundaries and an error log (absorbs BUG-8746)** (F-06): Closes the last logged bug the way the brief asks; every later probe then captures page errors in context.
- **Wave 63.1 — Unit tests in the required CI job** (F-07): About 535 tests protect nothing while auto-merge ignores them. Placed inside the required job, the step gates the ~55 PRs that follow.
- **Wave 63.2 — Saves never fail silently** (F-08a): A failed Save & Quit discards the session today: the worst data-loss defect.
- **Wave 63.3 — Tab-close flush, shadow copy and recovery slot** (F-08b): Needs F-08a's result type. It also carries the OD-12 clock change, which is only safe once a tab-close flush exists, and the recovery slot F-06's boundaries write to.
- **Wave 63.4 — buildSave correctness** (F-09): Both defects live in buildSave and must be fixed before the plan adds save fields (sites, hideouts, captains, prisoners, control).
- **Wave 64.1 — Input truth: Collection Book key, conflicts, hints, touch toggle** (F-10a): The Collection Book has had no working key since KeyG was double-bound; hints that name the wrong key are the same defect seen from the other side.
- **Wave 64.2 — Escape closes the stack screens; the Ambience slider** (F-10b): 'Esc to close' is a promise the screens do not keep. The slider rename (OD-13) rides along in the same file.
- **Wave 64.3 — Blast kills named and paid by who fired** (F-11): 'Bandit blasted!' for Cedric is a plain bug, and engines matter far more once raids, the campaign and sieges land.
- **Wave 64.4 — King Leo's 4th lore line** (F-12): A confirmed text/audio mismatch; its committed transcript table is what G-01 and G-09 check every pairing against.
- **Wave 64.5 — The same-market haggle floor** (F-16): High Wit prints gold today. Fixing it now (OD-07) instead of at the markets wave closes a 25-PR exploit window and gives G-31 a test to keep green.
- **Wave 65.1 — The world keeps living in build mode** (F-14): Crops freezing in build mode reads as a bug, and village hunger (G-20) must not freeze there either (OD-08).
- **Wave 65.2 — Destination hillsides** (F-15): The live terrain-feel pair, met on every walk at a destination; rescoped to a classifier that works on merged bakes.
- **Wave 65.3 — Settlement residents stop filling the home roster** (F-18): Founding all three settlements already blocks every home arrival and recruitment; population growth (G-23) and reformed prisoners (G-19) stand on a per-world count.
- **Wave 66 — Import the original bank through a tracked manifest** (G-01): Retires the asset risk early and ships the trebuchet and ram sounds at once; voices, combat animation, the campaign, jail and civic buildings all build on it.
- **Wave 67 — Socket sites: one multi-site socket and section model** (G-36): The owner's siege restructure: the singleton keep becomes one site among many, so ruins, solid walls, strongholds, town plans and the Rival Castle all share one state, one helper and one damage path.
- **Wave 68 — Ruins and repair** (G-05): Raiders already batter keep parts today and a knocked-down piece is deleted at a half refund. Under harsh raids (OD-02) recoverable damage must land BEFORE walls become solid and battering becomes the standard raider plan.
- **Wave 69 — Keep walls stop people; the gatehouse opens and shuts** (G-02): The biggest gap in what the castle means (OD-01), built on F-02's solids, G-36's helper and G-05's breach semantics.
- **Wave 70.1 — Raiders choose sides; the ram comes by road; the ladder goes up where they are** (G-03): Once walls block, the approach side, the ram's route and the ladder's placement decide the fight.
- **Wave 70.2 — Raids at any hour, after a horn; the day-rollover hook and event arbiter** (G-04): Same director. Raids outside dusk are fair only once they come legibly by road with a warning; the day hook and arbiter it adds are reused by hideouts, garrisons and sieges.
- **Wave 71 — Plunder and pursuit** (G-06): Uncapped theft (OD-02) lands once walls, sides, warnings and repair exist to answer it.
- **Wave 72 — Arm the garrison and rally it** (G-08): Harsher raids need a forge-to-garrison answer, and its pinned balance table is what G-07's resolver reads, so it comes first.
- **Wave 73 — Lost raids: the knock-out resolver and razed buildings** (G-07): Closes the arc with OD-02's harsh consequence. Its resolver is reused by settlement garrisons (G-24a) and its outcomes promote captains (G-17a).
- **Wave 74 — The cast finds its voice** (G-09): Uses G-01's loader and F-12's transcript table; Cedric's taunts land on the newly varied raids.
- **Wave 75.1 — Weapon-true fighting** (G-10): The first visible use of G-01's clips, across every fight.
- **Wave 75.2 — Knockdowns** (G-11): Adds the knocked state prisoner capture (G-18a) needs.
- **Wave 76.1 — Richard's Challenge I and the Trials entry** (G-12a): The voiced campaign becomes the grounds' main mode (OD-03) once voices and the runner's assets exist.
- **Wave 76.2 — Richard's Challenges II-III: the wall and the cannon platform** (G-12b): Two build-and-place objectives on the same runner.
- **Wave 76.3 — Richard's Challenge IV: shoot down Cedric's tower** (G-13): Proves crewed engines at a scoped destination, which the stronghold siege and the Rival Castle reuse.
- **Wave 76.4 — Richard's Challenge V: the King's Jail, the workshop's first set** (G-14a): OD-10: the campaign's jail is the workshop's starter set.
- **Wave 76.5 — Richard's Challenge VI and Knighthood** (G-14b): Completes the campaign with a non-rank ceremony.
- **Wave 77.1 — Outlaw hideouts grow and drive raid pressure** (G-15a): Raids get a source once the home raid loop is solid; feeds G-04's probability function through its day hook.
- **Wave 77.2 — Camps and castle-set strongholds in the world** (G-15b): The first non-home socket sites: rendered and solid at a destination, the target the siege waves need.
- **Wave 78.1 — Storm a camp and burn it** (G-16a): The player's answer to hideouts, and the attacker-side runner reused by settlement retakes and the Rival Castle courtyard.
- **Wave 78.1a — The raiders reach the plot** (F-19, added 2026-12-18 at the owner's word, ahead of 78.2): A logged fault of main's: both hold-the-plot fights were won by waiting, and a band weakened by a raid nobody fought.
- **Wave 78.1b — The battlement measured from the ground** (F-20, added 2026-12-18 at the owner's word, ahead of 78.2): A logged fault of main's: away from home the player always counted as on a battlement — 1.25 times every bolt's and arrow's damage, and the HUD saying so on open grass.
- **Wave 78.1c — Rocks drawn where they stand** (F-21, added 2026-12-23 at the owner's report, ahead of 78.2): A fault of main's the owner met mining: a boulder vanished as he looked straight at it to mine it, and showed in part as he turned away — the flowers' fault of #134 again.
- **Wave 78.2 — Besiege a stronghold: siege train, mercenary crews, breach** (G-16b): The first siege (owner's choice): engines finally attack, on G-13's destination crew work and G-15b's breakable sections.
- **Wave 79.1 — Nemesis captains** (G-17a): Raid leaders now come from hideouts, so they can persist; promotion reads G-07's outcomes.
- **Wave 79.2 — Captain traits and trophies** (G-17b): Makes each captain a distinct fight and a remembered kill.
- **Wave 80.1 — Take prisoners** (G-18a): Uses G-11's knocked state; jails already exist as buildables, with Richard's jail as one more.
- **Wave 80.2 — Jails that hold: door, cells, captured captains** (G-18b): Presents prisoners and moves captain capture here from G-17.
- **Wave 80.3 — Prisoner fates and jailbreaks** (G-19): Connects prisoners to gold, scouting, allegiance and population (on F-18's per-world roster).
- **Wave 81.1 — Villagers eat** (G-20): Gives farming, fishing and cooking a consumer; the base morale builds on.
- **Wave 81.2 — Warmth and morale** (G-21): A saved morale that raids, hunger and fires move, re-pinning G-08's table.
- **Wave 82 — Tavern and infirmary** (G-22): Services that restore what G-20/G-21 drain; the tavern's arrival bonus feeds G-23.
- **Wave 83 — Populations grow, at home and in settlements** (G-23): Food, beds, morale and the tavern now exist to drive arrivals.
- **Wave 84 — Ravens and the realm overview; Stats joins the menu** (G-25): Moved before garrisons so G-24's raven warnings write straight into the dispatch log; caravans, hideouts and jailbreaks already produce dispatches.
- **Wave 85.1 — Garrisons hold settlements; off-screen sieges** (G-24a): Growing settlements under hideout pressure need defending; reuses G-07's resolver and G-08's table.
- **Wave 85.2 — Settlements lost and retaken** (G-24b): OD-05's second half, built on G-16a's attacker runner.
- **Wave 86 — Settlement town plans** (G-26): Settlements now have people, garrisons and stakes; plans are G-36 sites at destinations.
- **Wave 87.1 — New errand goal kinds** (G-28a): Acts II and III need escort, reach, protect, capture and timed goals.
- **Wave 87.2 — Errands from the state of the realm; calling hooks** (G-28b): The generator reads hideouts, sieges and unbuilt plots, all shipped by now.
- **Wave 88 — Chronicle Act II** (G-29): Ties the existing climaxes and the new raid, bandit and settlement systems into a story.
- **Wave 89 — The realm control map** (G-30): Fed by hideouts, prisoners, garrisons and errands.
- **Wave 90 — Regional markets and the charter** (G-31): Control now bends local prices; F-16's floor stays green per market.
- **Wave 91.1 — The Rival Castle: geometry probe, breakable gate, siege** (G-32a): The war's climax siege, on G-16b's siege train and G-36 sections, after the probe says where the bake allows them.
- **Wave 91.2 — Ladders over the baked walls; crossbows on the wall-walk** (G-32b): The way in where the bake cannot break.
- **Wave 92.1 — Storm the courtyard; the castellan** (G-33a): Finishes the assault with a bespoke boss fight.
- **Wave 92.2 — The Rival Castle as a prize settlement** (G-33b): Turns victory into a holding on the control map.
- **Wave 93.1 — Act III: the decisive battle** (G-34a): The story's ingredients (control, garrisons abroad, siege) have shipped.
- **Wave 93.2 — Three endings, epilogue, NG+** (G-34b): Closes the chronicle (OD-16); free play continues.

## Items

Grouped by arc, in wave order within each arc (the table above gives the order they ship in). Every file:line below was read on `main` at 74a9dd3 (2026-10-31). Re-check before relying on one: each wave starts by researching its item against the code as it then is.

### Arc: Ground Truth

#### F-01 — A raid survives Options/Stats: director counters move out of Enemies refs

*Wave 62.1 · S · fix*

**What it gives.** Opening Options or Stats mid-raid no longer forgets the raid. Coming back within dusk no longer starts a second one, the raid pays out once, and the ram and ladder stand down. Loading a save while the scene is mounted no longer carries a stale raid flag over.

**Scope.** New src/game/directors/state.ts holds tick, skelTimer, raidCooldown, raidActive, campGuardTimer and a raidLost flag (used by F-17) as module {current} cells. Enemies.tsx passes them to raidDirector/nightSkeletonDirector/campGuardDirector unchanged; they reset in an onSessionReset hook (sessionHooks.ts:16), not on mount. exposeDebug('__kkdirectors') keeps the same shapes. Measure on main first whether the enemy store survives the remount; the resolve step handles 'active with zero raiders' explicitly (raidLost decides lost vs won). Ships in one PR with F-17. Out of scope: the any-hour window (G-04) and Stats in MenuTabs (G-25).

**Builds on.** src/components/combat/Enemies.tsx:118-122 (refs), :125-127 (__kkdirectors), :144; src/components/App.tsx:55-64 (screen swap unmounts the scene); src/game/directors/raidDirector.ts:65-92; src/game/store/sessionHooks.ts:16 onSessionReset

**Depends on.** nothing in this plan

**Risk.** Low. nightSkeletons and campGuards relied on reset-on-mount; check each against the reset hook.

**Verification.** vitest: raidDirector with the module cells across a simulated remount (state kept) and a session reset (state cleared). Live probe on production builds of main and the change: time 0.71, raid starts, pause, open Options, back, resume, kill raiders via hooks. Expect one 'beaten back' notify, rewards once, ram/ladder inactive, no second raid on the change; measure main's failure first.

**Sources.** BUG-8726

#### F-17 — A knock-out mid-raid no longer pays the raid out as a victory

*Wave 62.1 · S · fix*

**What it gives.** Getting knocked out during a home raid no longer earns the 'beaten back' rewards on the next tick. The raid ends as lost, with no payout, until G-07 adds the real consequences.

**Scope.** playerDamage.ts:131-145 clears useEnemyStore and jumps to dawn (time 0.27) but leaves raidActive set, so raidDirector.ts:65-82 pays the win next tick (plank 4, stone 4, iron_ore 2, 60 combat XP, 40% Armory drop). The home knock-out path sets F-01's raidLost cell; the resolve step pays nothing, notifies 'The raiders had the field', clears raidActive and starts the cooldown. Away knock-outs unchanged. Shares 62.1's PR with F-01 (same cells). Out of scope: losses (G-07).

**Builds on.** src/game/combat/playerDamage.ts:131-145; src/game/directors/raidDirector.ts:65-82; src/game/directors/state.ts (F-01)

**Depends on.** F-01 (wave 62.1)

**Risk.** Low.

**Verification.** vitest: a raid with raidLost set resolves with no rewards and starts the cooldown. Live on production builds of main and the change: start a raid, set player HP 0 via hook, read inventory/XP deltas after dawn (win rewards on main, none on the change).

**Owner decision.** OD-02 (raid stakes, HARSH): this interim fix only removes the false reward; harsh losses arrive with G-07.

**Sources.** verifier G-07: knock-out pays the raid win (raidDirector.ts:65-82)

#### F-02 — One world-solids list: huts and signpost stop everyone; trees and rocks steer walkers

*Wave 62.2 · M · fix*

**What it gives.** The village huts and the signpost become solid for the player, villagers and raiders, and block arrows. Walkers steer around trees and rocks. Every reader of 'what stops a walker' starts from one list, keyed by world, which later waves extend to keep walls, strongholds and the Rival Castle.

**Scope.** Extend src/game/fixedSolids.ts with an oriented-box kind (huts at yaw 0.2pi and 1.3pi) and a circle kind, and a per-world key (home only for now). Move wideSolids' drawn boxes in; wideSolids keeps feeding the merchant's wide mask from the shared list. Consumers: collide.ts OBB push-out beside its :170 loop; grid.ts rebuild (:459-510) rasterises each OBB grown by AGENT_RADIUS (:42), keyed by identity like builtFixed; lineOfSight.ts tests the OBBs. Trees and rocks become steering circles; they enter the blocked mask only if a measurement shows nearestWalkable (grid.ts:613) still lands gatherers within reach. Measure Alric's (-40,38) and Beda's (-35,42) cells with huts stamped first. Ships with F-13. Out of scope: keep sockets (G-02).

**Builds on.** src/game/data/world.ts:121-123 (SIGNPOST), :129-134 (VILLAGE_HUTS); src/game/playerPhysics/collide.ts:170, :221; src/game/nav/grid.ts:42, :459-510, :516-545, :613 nearestWalkable; src/game/nav/lineOfSight.ts:54-63; src/game/fixedSolids.ts:37-50; src/game/nav/wideSolids.ts:20-46; data/cast/village.ts:20

**Depends on.** nothing in this plan

**Risk.** Growing boxes by 0.55 m on a 1 m grid could swallow Alric's or Beda's cells or gatherers' approach cells; measure first, fallback is nudging their posts.

**Verification.** vitest (nav.test.ts): isWalkable false at each hut centre and the signpost, true at Alric's and Beda's spots; collide() pushes out of a turned hut; LOS blocked through a hut. Live: cart_road_probe.mjs on production builds of main and the change samples Alric, Beda, villagers and raiders against hut boxes (0 inside on the change); walk the player into a hut and the signpost.

**Sources.** BUG-8614, idea: Defence Engineering 2.0: walls that hold, fronts that matter

#### F-13 — No 'glue' when walking at a cart you just grabbed

*Wave 62.2 · S · fix*

**What it gives.** Walking into a cart you are pushing or have hitched no longer pins you against its stale saved position.

**Scope.** collide.ts's building loop (:167-200) tests collisionBoxesFor at the stored b.x/b.z before locomotion.ts:185-196 writes cartLivePos. Skip b.id === cartState.pushingId || hitchedId, since the player drives that cart. Ships in F-02's PR (same loop). Note honestly: the nav grid and raiders still meet the stale stored box until settleCart, because cartLivePos is read only by Buildings.tsx, carts.ts, locomotion.ts and buildSlice.ts; that stays out of scope, as does per-instance cart scale (OPEN-060).

**Builds on.** src/game/playerPhysics/collide.ts:167-200; src/game/playerPhysics/locomotion.ts:179, :185-196 cartLivePos; src/game/carts.ts:15-19

**Depends on.** F-02 (wave 62.2)

**Risk.** Low.

**Verification.** vitest: collide() with a pushed cart at a stale b.x/b.z does not push the player. Live on production builds of main and the change: grab a cart, walk 2 m, sample displacement (stuck on main, moving on the change).

**Sources.** OPEN-025

#### F-03 — Merchant team: one gait clock per frame, tails no longer charted as legs

*Wave 62.3 · S · fix*

**What it gives.** The merchant's two-horse team walks at the same cadence as a lone horse, and its tails swish instead of kicking like hind legs.

**Scope.** Hoist one gait.current advance above the standalone and team blocks in RiggedProp.tsx as a pure helper. part_roles.json is generated and gitignored, so add a per-asset override table in src/lib/rigParts.ts partRolesFor for oc6095b3: 056_shape23/098_shape40 tails, 041_shape17/083_shape36 BR upper legs, 044_shape19/086_shape38 BR lower legs. Per-side tail swish mirroring :236-240. Out of scope: clip-driven gaits (deferred with G-35).

**Builds on.** src/components/world/RiggedProp.tsx:213-214, :236-240, :254-255; src/lib/rigParts.ts:4, :32 partRolesFor; src/lib/propRig.ts:107-108; src/game/merchantTeam.ts

**Depends on.** nothing in this plan

**Risk.** Low; key the override by asset id and test the lookup, not the JSON.

**Verification.** vitest: partRolesFor('oc6095b3') returns the corrected roles; the gait helper advances once per frame. Live on production builds of main and the change: leg rotation.x over 2 s for the team and a lone horse at equal gaitSpeed (same frequency on the change, double on main); GPU screenshot of the team.

**Sources.** BUG-8640

#### F-04 — The merchant eases into his stall instead of turning in one frame

*Wave 62.3 · S · fix*

**What it gives.** When his trading window opens, the merchant walks the last half metre and turns smoothly instead of snapping 155 degrees in a frame.

**Scope.** In Merchant.tsx's 'present' branch replace the snap with a clamped walk to MERCHANT_SPOT (about 0.5 s) and yaw easing wrapAngle(diff)*min(1, dt*3); pin s.x/s.z within 1 cm so putOnSchedule and save/reload are unchanged. findTarget and the Minimap already use the constant spot. Out of scope: schedule changes.

**Builds on.** src/components/world/Merchant.tsx:305-312, :336, :362-364; src/game/data/merchantDay.ts:77 WALK_STOP; src/game/interaction/findTarget.ts:700; src/components/hud/Minimap.tsx:355

**Depends on.** nothing in this plan

**Risk.** Low; the towed team must follow without a jump.

**Verification.** vitest on the easing helper. Live with cart_road_probe.mjs on production builds of main and the change: yaw delta between last walk sample and first window samples (about 155 degrees in one frame on main, under 10 per frame on the change); no jump over 0.05 m per frame for merchant or team.

**Sources.** BUG-8657

#### F-05 — Tourney Grounds card trees cut out instead of drawing white cards

*Wave 62.4 · M · fix*

**What it gives.** Card trees at the Tourney Grounds show their foliage outline instead of opaque white rectangles, and any other destination with the same fault is fixed in the same pass.

**Scope.** Investigate first: extend cln22_cards_probe.mjs at template-02 to record, per thin textured mesh, its loader (template bake, TemplatePopulation PropModel or setBuild), material, texture source and whether the image has alpha below 1. Fix in that loader's normalisation: alphaTest 0.5 with transparent false if the texture has alpha; if it is a greyscale mask like l606400, lift PropModel's fixAlphaMasks into a shared src/lib helper applied by asset id or material name. Run the probe on all 14 destinations. Out of scope: new textures.

**Builds on.** src/components/world/PropModel.tsx:21 ALPHA_MASK_ASSETS, :23-50 fixAlphaMasks, :97; src/components/world/TemplateWorld.tsx; src/lib/setBuild.ts:93; src/lib/propRig.ts:174; src/game/data/worlds.ts:213-215

**Depends on.** nothing in this plan

**Risk.** Unknown loader until the probe runs; a blanket alphaTest could punch holes in glass or water, so key by asset or material.

**Verification.** vitest on the shared alpha-mask helper. Probe count of opaque thin textured tree meshes drops to 0 on the change across 14 destinations. GPU screenshots (--headless=new --use-angle=d3d11 --mute-audio) of fence_from_richard and main_template-02 on production builds of main and the change.

**Sources.** BUG-8219

#### F-06 — Crash boundaries and an error log (absorbs React #177)

*Wave 62.5 · M · robustness*

**What it gives.** A broken panel closes itself with a notice instead of white-screening the game. A scene crash shows a card saying the world failed and the last autosave is safe, with Reload. Every error is logged with its stack, so the React #177 seen once is caught in context next time.

**Scope.** (1) src/app/error.tsx and global-error.tsx with reload. (2) Class ErrorBoundary around the Canvas subtree (GameScreen.tsx:210) and the panel dispatcher (Panels.tsx:29); the boundary calls a recovery-writer hook that is a no-op until F-08b fills it. (3) window error/unhandledrejection ring buffer (last 20) in localStorage via exposeDebug('__kkerrors'), plus crash-test hooks that throw in a panel and in a useFrame. (4) pageerror listener in the standard smoke probe. (5) BUG-8746: run cln26_probe.mjs a few times on a development build for #177's unminified message; fix a named component here (suspect setState in useFrame, Merchant.tsx:311-312, 371-379), else close as 'captured on recurrence'. (6) OD-17 ride-along: delete the dead 'commands' PanelId member (OPEN-079, uiSlice.ts:13). Out of scope: the recovery slot and restore flow (moved to F-08b), external telemetry.

**Builds on.** src/components/stacks/GameScreen.tsx:210; src/components/hud/Panels.tsx:29; src/lib/debugHooks.ts:9-10 exposeDebug; src/game/store/slices/uiSlice.ts:13 PanelId; src/components/world/Merchant.tsx:311-312, 371-379

**Depends on.** nothing in this plan

**Risk.** Errors inside R3F's reconciler or useFrame may bypass a DOM boundary outside Canvas; the window logger catches those, test both placements.

**Verification.** vitest: the boundary renders its fallback and calls the recovery hook, never the main save key; the ring buffer caps at 20. Live on production builds of main and the change: fire the panel throw (panel closes, game continues on the change; main white-screens) and the useFrame throw (card shows on the change); __kkerrors holds the stack.

**Owner decision.** OD-14 (R, keep debug hooks in production): the crash-test hook must be reachable on the production build the probe runs against. OD-17 (R): the dead 'commands' PanelId is deleted here.

**Sources.** GAP-error-boundaries, BUG-8746, OPEN-079

#### F-07 — Unit tests run inside the required CI job

*Wave 63.1 · S · robustness*

**What it gives.** The roughly 535 vitest cases run on every PR and gate auto-merge at once, so no wave can merge a regression the tests already catch.

**Scope.** Add `npm run test:unit` (package.json:12, vitest run) as a step inside the existing `verify` job named 'Typecheck & build' (.github/workflows/ci.yml:62), after tsc (:81). Ruleset 19820810 already requires that check, so the step gates the moment it merges; no settings change is needed. Update vitest.config.ts's header (it says tests are deliberately not a CI gate). Little quarantine work is expected: no test reads public/assets, the only fs test (src/lib/server/db.test.ts) uses os.tmpdir(), no locale/timezone use; vite ^7.3.6 needs Node ^20.19, which setup-node '20' resolves. Out of scope: ESLint and browser tests in CI.

**Builds on.** .github/workflows/ci.yml:62 (job verify), :75 npm ci, :81 tsc, :88 next build; package.json:12; vitest.config.ts (src/**/*.test.ts, environment node)

**Depends on.** nothing in this plan

**Risk.** Low; a Linux-only failure would surface on the PR's own run.

**Verification.** The PR's own CI run shows the step passing inside 'Typecheck & build'. A throwaway commit breaking one assertion fails the job; revert before merge.

**Owner decision.** OD-11 (R): unit tests run as a step inside the existing required job, so they gate auto-merge at once.

**Sources.** Q-vitest-in-ci

#### F-08a — Saves never fail silently: Save & Quit stays in game on failure; autosave retries

*Wave 63.2 · M · robustness*

**What it gives.** If a save fails (server down, too large, storage full), the player is told and nothing is thrown away. Save & Quit keeps them in game with Retry or Quit without saving, and the autosave shows a 'Not saved, retrying' chip. Part a of the L item F-08.

**Scope.** persistSave returns {ok, problem} mirroring fetchSave's SaveResult (save.ts:28-45) instead of a bare boolean with .catch(() => null) (:21). The 20 s autosave (GameScreen.tsx:178-187) shows a persistent HUD chip on failure and retries with capped backoff from a single timer (no stacked intervals). saveAndQuit (:195-203) calls resetTo('menu') (:202) only on ok; otherwise a Retry / Quit-without-saving dialog. Out of scope: tab-close flush and the clock-dirty change (F-08b), save slots (OPEN-090).

**Builds on.** src/lib/save.ts:8-23, :21, :28-45; src/components/stacks/GameScreen.tsx:178-187, :195-203, :202; src/app/api/save/route.ts (GET :9, PUT :19, 413 via MAX_SAVE_LENGTH saveSchema.ts:15)

**Depends on.** nothing in this plan

**Risk.** Backoff must not hammer a server that is down.

**Verification.** vitest: persistSave reports ok/problem for a stubbed 500, a 413 and QuotaExceeded; the saveAndQuit decision helper does not reset on failure; backoff never stacks timers. Live on production builds of main and the change: route /api/save to 500 and press Save & Quit (main lands on the menu; the change stays with the dialog and chip); fill localStorage as a guest and see the chip.

**Sources.** GAP-save-failure-feedback

#### F-08b — Tab-close flush, a shadow copy and a recovery slot; the clock stops dirtying the save

*Wave 63.3 · M · robustness*

**What it gives.** Closing the tab never loses play: guests are flushed synchronously, signed-in players get a local shadow copy that is reconciled next load. A crashed session leaves a recovery snapshot the menu offers to restore. The clock no longer marks the save dirty every 2 s, so server writes drop sharply. Part b of F-08.

**Scope.** (1) pagehide/visibilitychange flush: guests write localStorage synchronously; signed-in players write a per-account localStorage shadow copy and, when the payload is under about 60 KiB, a same-origin sendBeacon to a new POST handler on /api/save with PUT's auth and MAX_SAVE_LENGTH checks. fetch keepalive is NOT a fallback (it shares the same ~64 KiB in-flight quota). (2) At the next fetchSave, a shadow newer than the server copy that validates through parseSave is adopted and pushed. (3) Recovery slot: F-06's boundaries write a toSave() snapshot to a separate key; the main menu offers 'Restore recovered session' when it is newer, validated through parseSave and never auto-loaded. (4) OD-12: DayNight.tsx:128's setTimeOfDay stops setting dirty (worldSlice.ts:220); time is written with any other change, at Save & Quit and in this flush. Measure a mature save's size during the probe.

**Builds on.** src/lib/save.ts:8-45; src/app/api/save/route.ts; src/lib/saveSchema.ts:15, parseSave; src/components/world/DayNight.tsx:128; src/game/store/slices/worldSlice.ts:220; F-06's recovery hook

**Depends on.** F-08a (wave 63.2), F-06 (wave 62.5)

**Risk.** Shadow reconciliation must never adopt an older or invalid copy; compare savedAt and validate.

**Verification.** vitest: the flush writer picks localStorage vs beacon by size; reconcile adopts only a newer valid shadow; the clock no longer dirties; the recovery snapshot never touches the main key. Live on production builds of main and the change: dispatch pagehide and confirm the write lands; crash via F-06's hook, return to menu and see the restore offer; count /api/save writes over 2 minutes idle (far fewer on the change).

**Owner decision.** OD-12 (R): the clock mirror stops marking the save dirty; time is still written with any other change, at Save & Quit and in this flush.

**Sources.** GAP-save-failure-feedback, Q-autosave-cadence

#### F-09 — buildSave keeps a carried piece or keep, and stamps SAVE_VERSION

*Wave 63.4 · S · robustness*

**What it gives.** An autosave that fires while the player carries a building or the whole Grand Keep no longer loses it if the tab then closes or crashes: it comes back where it was picked up. Saves stamp the real schema version, so the first breaking change can migrate.

**Scope.** In toSave/buildSave, write movingBuilding back into buildings at its original x/z, and rebuild the keep from carriedKeepExtra as cancelMove does ({x: mv.x, z: mv.z, ...extra}, buildSlice.ts:584-597). buildUndo is module state (store/storeCounters.ts), not PersistedState, so pass carriedKeepExtra through SaveLeaves. Only the serialised copy is patched. Replace the literal { version: 1 } (persistence.ts:238-239) with SAVE_VERSION, widen SaveGame.version to number (types/save.ts:41), add an empty migrations table keyed by version in saveSchema.ts with a test, and fix the wrong UNPERSISTED_SAVE_KEYS comment (persistence.ts:35). OD-17 ride-along: delete the dead stabled/mounts store copies (the riding.ts leaf module stays the live truth, persistence.ts:137-141, sessionSlice.ts:76-84) and document SaveGame.playerPos as optional.

**Builds on.** src/game/store/slices/buildSlice.ts:100-101, :570-582, :584-597; src/game/store/slices/keepSlice.ts:168-184, :175; src/game/store/persistence.ts:35, :137-141, :238-239; src/game/types/save.ts:41, :82-87; src/lib/saveSchema.ts:11, :36-39

**Depends on.** nothing in this plan

**Risk.** Low. Restore from the original x/z, never the ghost; the live carry must not duplicate when placed.

**Verification.** Persistence vitest: pick up a building and a composed keep, toSave(), both present at original positions (sockets and HP equal) while live state shows them carried; buildSave stamps SAVE_VERSION; parseSave runs a stub migration in order. Live on production builds of main and the change: pick up the keep, force an autosave via hook, reload; keep present on the change, gone on main.

**Owner decision.** OD-17 (R): the dead stabled/mounts store copies are deleted here; playerPos stays optional and documented.

**Sources.** Q-save-mid-carry, brief: buildSave stamps a literal version 1 (GAP-save-versioning itself is closed)

#### F-10a — Input truth: the Collection Book key, rebind conflicts, hints that name your keys, a touch toggle that works

*Wave 64.1 · M · fix*

**What it gives.** The Collection Book opens from its own key again, a rebind that collides is flagged, and every hint, help line and menu tab names the player's actual binding and device. The touch-control toggle really forces touch controls.

**Scope.** Bestiary defaults to KeyO (keybinds.ts:80; KeyO is free of the build hotkeys R [ ] U Q E F X G in src/components/build/useBuildHotkeys.ts:56-102); stored settings migrate only where bestiary === emotes (appStore.ts:147 merges stored maps, :206 writes the whole map). OptionsStack's rebind row shows a conflict warning naming the other action. interactLabel/clickHoldLabel (inputMode.ts:48, :58) take the keybind map (interactLabel returns a hard-coded 'E' today); SWAP_HINT (melee.ts:66-72), HelpStack strings (:20-59, including :25's wrong 'hold E' to gather) and MenuTabs hints (:10-16) are built from them and codeLabel (keybinds.ts:96). TouchControls honours settings.inputMode (TouchControls.tsx:42-43 uses only detectTouch). Out of scope: an accessibility pass (GAP-a11y, deferred).

**Builds on.** src/game/data/keybinds.ts:76, :80, :91, :96; src/components/stacks/GameScreen.tsx:81; src/game/store/appStore.ts:147, :206; src/components/stacks/OptionsStack.tsx; src/game/inputMode.ts:48, :52-58; src/game/combat/melee.ts:66-72; src/components/stacks/HelpStack.tsx:20-59; src/components/hud/MenuTabs.tsx:10-16; src/components/hud/TouchControls.tsx:42-43, :61

**Depends on.** nothing in this plan

**Risk.** The migration must not overwrite a deliberate rebind; it touches only the exact collision. Static hint tables become functions of the keybind map.

**Verification.** vitest: no two default play-mode bindings share a code; the migration splits a stored collision only; hint strings follow inputMode and rebinds. Live on production builds of main and the change: O opens the bestiary on the change, G opens emotes on both; rebinding interact changes SWAP_HINT and the help text; forcing touch mode shows touch controls on desktop.

**Sources.** Q-keybind-collision, OPEN-085, OPEN-084

#### F-10b — Escape closes Options, Credits and Help; the music slider becomes 'Ambience'

*Wave 64.2 · S · fix*

**What it gives.** 'Esc to close' finally works on the stack screens, and the slider stops promising music the game does not have.

**Scope.** A shared useStackEscape hook pops Options, Credits and Help unless isRebindListening() (keybinds.ts:91); OptionsStack handles Escape only while listening today (:47, :90-93) and HelpStack.tsx:80, CreditsStack.tsx:47 have only Back. Stats is left to G-25, which moves it into MenuTabs. Relabel the 'Music & ambience' slider (OptionsStack.tsx:218) to 'Ambience'. Out of scope: Stats.

**Builds on.** src/components/stacks/OptionsStack.tsx:47, :90-93, :201, :218; src/components/stacks/HelpStack.tsx:80; src/components/stacks/CreditsStack.tsx:47; src/game/data/keybinds.ts:91

**Depends on.** nothing in this plan

**Risk.** Low; Escape must not fire while a rebind listens.

**Verification.** vitest: the hook pops unless listening. Live on production builds of main and the change: Escape pops Options, Credits and Help on the change only; a rebind of Escape still works; the slider reads 'Ambience'.

**Owner decision.** OD-13 (R): ambience-only is ratified; the slider is renamed 'Ambience'.

**Sources.** OPEN-078, OPEN-103

#### F-11 — Blast kills name the right foe and hand over the purse; who fired decides the XP

*Wave 64.3 · S · fix*

**What it gives.** A cannonball that kills Cedric says 'Cedric blasted!', every blast kill drops its purse, and a shot the player fired or a charge the player placed earns full XP and can end Cedric's final stand. Automatic emplacements pay the purse at today's lower XP.

**Scope.** aimYaw does not mean crewed: the automated emplacement passes one (Emplacements.tsx:88-90) and the player's interact passes none (performAction.ts:197-198), so the siege.ts:84-86 docstring is wrong. Add an explicit byPlayer argument to fireCannon (siege.ts:87), stored on the Cannonball and read by explodeBall's resolveEnemyKill (:126): true from locomotion.ts:99 (crewed) and performAction.ts:198, false from Emplacements.tsx:90 (including villager-manned posts, Emplacements.tsx:85, which count as automatic). Every charge is player-placed, so charges always pay full (performAction.ts:199-201 and the proximity trigger Emplacements.tsx:59-61). In kill.ts RULES (cannonball and charge rows, ~:63-70) the line uses KIND_LABEL and the purse always drops; KIND_XP and finalStand credit only when byPlayer or a charge. Arena tally stays false. Update kill.test.ts:158-169. Out of scope: siege ammunition (deferred).

**Builds on.** src/game/combat/kill.ts:16-30 KillCause, ~:63-70 RULES; src/game/siege.ts:84-87, :126, :152, :163; src/game/playerPhysics/locomotion.ts:99; src/game/interaction/performAction.ts:197-201; src/components/world/Emplacements.tsx:59-61, :85-90; src/game/combat/kill.test.ts:158-169

**Depends on.** nothing in this plan

**Risk.** Low; XP shifts only for player shots and charges.

**Verification.** kill.test.ts rows for byPlayer vs automated cannonballs and charges across kinds (Cedric, royal knight, skeleton): line text, purse, XP, finalStand. Live on production builds of main and the change: fire a crewed cannon at a debug-spawned Cedric and read notify text, XP delta and purse; let an emplacement kill a bandit and read its line and purse.

**Owner decision.** OD-04 (A): split by who fired; crewed shots and player-placed charges pay full XP, purse and final-stand credit; automatic emplacements pay the purse with the right name at today's lower XP.

**Sources.** DEC-7147, Q-blast-kill-rewards

#### F-12 — King Leo's 4th lore line shows the words its audio actually speaks

*Wave 64.4 · S · fix*

**What it gives.** King Leo stops showing Richard's 'Did you keep up alright? ... the evil Cedric the Bull' over a recording that says 'Ignore Cedric! Let me see Richard's new recruit!'.

**Scope.** court.ts:39's text is c1s01t4a's transcript, but prepare-assets.mjs:249 copies challenge1/c1s04t1a.wav to lore_richard_cedric.wav. Change the line to c1s04t1a's transcript. Add a committed table (src/game/data) of the source transcript for each lore audio id, generated once from the sibling texts (CI cannot read them), and a vitest that each loreLines text equals its transcript after normalising Windows-1252 apostrophes (0x92), double and trailing spaces, with one explicit exception for c1s04t2a's stutter ('Do do you like my castle?' vs court.ts:36). The other 10 pairs already match. The audio id stays misnamed (renaming touches the gitignored script). The owner confirms by ear once. Out of scope: new lines (G-09).

**Builds on.** src/game/data/cast/court.ts:35-40, :85-87, :144-146, :151; scripts/prepare-assets.mjs:241-253 (gitignored); sibling pak/system/challenges/texts/challenge1/c1s01t4a.txt, c1s04t1a.txt, c1s04t2a.txt

**Depends on.** nothing in this plan

**Risk.** Low; the normaliser must be strict without being brittle.

**Verification.** vitest: every court lore line matches its committed transcript under the normaliser. Dialogue-panel screenshot on the change. The owner listens once (who speaks c1s04t1a is unconfirmed by ear).

**Sources.** idea: Cedric's voice in the world (taunts and lore barks)

#### F-16 — The same-market haggle floor: buy-then-sell loops stop printing gold

*Wave 64.5 · S · fix*

**What it gives.** Haggle still pays, but buying an item and selling it back at the same market can never turn a profit, at any Wit. Cross-market trade stays profitable on purpose.

**Scope.** In pricing.ts, buyQuote's per-unit price is floored at sellQuote(same item, same market, same haggle) + 1 gold, applied after trade.ts:189's marketPriceMultiplier and in inventorySlice buyOffer (:110-125). No haggle cap is needed: sellQuote adds wit*0.04 + 0.15 + 0.08 + 0.02 uncapped (pricing.ts:33-49) and Wit grows with total skill level (playerAttributes.ts:15-19), so the floor is relative, not a maximum. A property test over haggle 0..very large and every BUY_OFFERS item that SELL_PRICES also buys. G-31 must keep it green per regional market. Out of scope: regional prices (G-31).

**Builds on.** src/game/data/pricing.ts:21-49; src/game/data/trade.ts:~111 BUY_OFFERS, :189 marketPriceMultiplier; src/game/store/slices/inventorySlice.ts:110-125; src/game/playerAttributes.ts:15-19

**Depends on.** nothing in this plan

**Risk.** A few high-haggle buy prices rise; shop panel totals must match (ShopPanel.tsx:76, :94).

**Verification.** pricing.test.ts property test: buyQuote/qty > sellQuote at the same market for every offer and haggle value. Live on production builds of main and the change: set Wit high via hook, buy then sell an item at one market (gold rises on main, falls on the change).

**Owner decision.** OD-07 (R): a same-market floor; Wit stays uncapped; cross-market profit stays intentional; ships in Ground Truth.

**Sources.** Q-haggle-arbitrage

#### F-14 — The world keeps living in build mode and behind panels

*Wave 65.1 · M · robustness*

**What it gives.** Crops grow, villagers arrive, nodes respawn and challenge timers run while the player plans in build mode or reads a panel. Pause and ceremonies still freeze the world, and returning from build mode no longer credits a free half second.

**Scope.** Respect worldTick.ts:6-13's ordering constraint (per-frame ticks after movement and BEFORE targeting/performAction; the sweep after them). Keep tickWorldFrame (PlayerController.tsx:130) and the sweep (:139-144) in PlayerController while it is mounted and unfrozen; add an always-mounted WorldTicker in the Canvas that runs them only while the controller is frozen by build mode or a panel, or unmounted (GameWorld.tsx:131 swaps in BuildController). A gate in worldTick.ts decides per OD-08 (run in build mode and behind panels; freeze when paused or in a ceremony) and guarantees one run per frame. The sweep countdown moves from a component ref to module state. In build mode, sweepWorld's px/pz (stationsInReach, tickFishing distance) come from the published playerState leaf. Audit fishing and challenge 1's 90 s build timer.

**Builds on.** src/components/fps/PlayerController.tsx:98-147 (frozen at :101, :130, :134, :139-144); src/game/worldTick.ts:6-17, :67; src/components/GameWorld.tsx:131

**Depends on.** nothing in this plan

**Risk.** Double-ticking in one frame, or a villager arriving into a placement ghost; the gate test covers the first.

**Verification.** vitest: the gate runs or freezes by build, panel, paused and ceremony flags; exactly one owner per frame; the countdown persists across a remount. Live on production builds of main and the change: plant a crop, sit in build mode 60 s, compare growth (frozen on main, advancing on the change).

**Owner decision.** OD-08 (A): run in build mode and behind panels; freeze only when paused or in a ceremony.

**Sources.** Q-world-ticks-build-mode

#### F-15 — Destination hillsides walk smoothly; eye height stops trailing climbs

*Wave 65.2 · M · fix*

**What it gives.** Walking downhill at the Tourney Grounds, Old Ruins and other destinations no longer bounces and stutters, and climbing no longer leaves the camera lagging below the head.

**Scope.** Rescoped: a destination bake is one glTF mesh (one node; 35-82 primitives, one per material, which three.js loads as one object each, e.g. mesh_0_47), and floorUnder returns the top raycast hit against all of them (templateGround.ts:99). Check one alternative first: where a template draws its ground in materials nothing else uses, a raycast against those objects alone is a terrain-only height; use it where it holds. Elsewhere (and as the default), classify by floor continuity instead: compare this frame's floorY with last frame's against horizontal distance moved (|dy|/dxz under a slope limit is slope; a jump above about STEP_UP over a short move is a ledge), smoothed over a few frames against dt jitter, so locomotion.ts:211's onOpenGround (always false at destinations) can be true there and vertical.ts:15's ledge test stops firing on descents. Unsure cases fall back to today's path. Make vertical.ts:32's eye follow asymmetric (fast up with a max-lag clamp; current rate down). Out of scope: home terrain (declined cluster), an offline terrain heightfield.

**Builds on.** src/game/playerPhysics/locomotion.ts:210-212; src/game/playerPhysics/vertical.ts:6, :15, :32; src/game/playerPhysics/floor.ts:86-121; src/game/templateGround.ts:99

**Depends on.** nothing in this plan

**Risk.** Misreading a stair as slope could let the player glide off a ledge; test template-02 and template-07 stairs and battlements at walk and sprint.

**Verification.** vitest on the extracted classifier (slope vs step vs ledge sequences with jittered dt) and the vertical step (eye lag bounded on a 0.5 m step, monotonic descent). Live on production builds of main and the change: walk a known slope at template-02 and template-07 sampling eye y per frame (far fewer dy sign flips on the change) and the eye-minus-ground lag on a climb.

**Sources.** OPEN-063, OPEN-064

#### F-18 — Settlement residents stop filling the home roster

*Wave 65.3 · S · fix*

**What it gives.** Founding settlements no longer silently stops newcomers and recruits arriving at the homestead. Today the three foundings add nine residents to a global cap of six, and nobody comes home again.

**Scope.** MAX_VILLAGERS = 6 (data/villagers.ts:204) is checked against st.villagers.length (villagerSlice.ts:202 recruitVillageFolk, :252 checkVillagerArrival), which counts settlement residents with world = destId; villagerRequirement(villagers.length+1) (villagers.ts:198-202) inflates the same way. Count only villagers whose world is home in all three, through one homeVillagers() selector; audit other consumers (OrderRadial.tsx:19, OrderStatus.tsx:21, VillagerPortrait.tsx:9's row cap). Settlement caps come with G-23. Out of scope: raising the cap.

**Builds on.** src/game/data/villagers.ts:198-204; src/game/store/slices/villagerSlice.ts:199-226, :250-273; src/game/store/slices/empireSlice.ts:116 (residents get world); src/components/hud/VillagerPortrait.tsx:9

**Depends on.** nothing in this plan

**Risk.** Low; the roster panel may now list more than six rows in total, which the portrait cap must handle.

**Verification.** vitest: with 9 settlement residents and 3 home villagers, arrival and recruitment are allowed and villagerRequirement uses 4. Live on production builds of main and the change: seed three founded settlements via hook, advance time, see a home arrival on the change and none on main.

**Sources.** verifier G-23: global MAX_VILLAGERS counts settlement residents

### Arc: Walls That Hold

#### G-36 — Socket sites: the keep's single socket model becomes a multi-site socket and section state

*Wave 67 · M · foundation*

**What it gives.** No visible change on its own, by design: the Grand Keep becomes one 'socket site' among many, so ruins, solid walls, bandit strongholds, settlement town plans and the Rival Castle all share one state, one world-position helper and one damage path instead of five copies of a singleton.

**Scope.** New src/game/sites/: SocketSite {id, world, x, z, rot, layout, parts, built, hp, ruined, gateOpen} and a layouts table whose 'grandKeep' layout is KEEP_SOCKETS (keep.ts:40-50). siteSocketWorld(site, socketId) applies the origin rotation (site.rot ?? 0, so OPEN-023's hard-coded 0 stops being baked in) and absorbs fort.ts:133-142's footprint math (wall 8x2.4, corner/centre 4x4). The home keep is site 'keep', still backed by st.keep (keepSlice.ts:75-76) so saves keep the `keep` field; ruined and gateOpen become optional fields on it; other sites save in a new optional `sites` field (types/save.ts plus a PERSISTED_FIELDS row, parseSave default []). Generic fill/construct/damageSitePart/refund take a site id; keepSlice.ts:141-162 damageKeepPart and siege.ts:22-31 damageKeepNear/ramCheck become wrappers that read sites by world. KeepAssembly becomes SiteAssembly(siteId) and the keepSocket panel takes a site id. Out of scope: rendering non-home sites at destinations (G-15b), solids (G-02), ruin behaviour (G-05), letting the player rotate the keep (OPEN-023 stays open, unblocked).

**Builds on.** src/game/data/keep.ts:40-50, :56-70, :99; src/game/store/slices/keepSlice.ts:75-76, :141-162, :168-184, :201; src/game/fort.ts:133-142; src/game/siege.ts:22-31, :190-224; src/game/types/save.ts:78; src/game/store/persistence.ts:91; KeepAssembly

**Depends on.** F-09 (wave 63.4)

**Risk.** A broad refactor of a working system; golden tests of today's keep behaviour (fill, build, damage, refund, fort seal) must pass unchanged before and after.

**Verification.** vitest: golden keep tests unchanged; siteSocketWorld matches fort.ts's old footprints at rot 0 and rotates correctly at a quarter and an odd angle; a second test site in another world fills, builds, damages and saves round-trip without touching the keep. Live on production builds of main and the change: build and damage a keep via hooks and compare part HP, refunds and screenshots (identical).

**Owner decision.** Siege target (A): one multi-site socket model serves strongholds, town plans and the Rival Castle.

**Sources.** owner: siege target (strongholds, then the castle), OPEN-023, critic: keep rotation hidden dependency

#### G-05 — Ruins and repair: battered pieces become repairable ruins

*Wave 68 · M · feature*

**What it gives.** A wall smashed by a ram, an engine or a raider's axe leaves a ruin to rebuild instead of vanishing for a half refund, and any damaged building or keep piece can be repaired for a cost that scales with the missing HP. Builders patch things up after a raid. Raids get teeth without wiping out hours of building.

**Scope.** Real non-dragon causes (the merged plan's list was wrong; raider ladders deal no damage and the ram bursts gates open rather than damaging them): ramCheck (siege.ts:221, with a raider-vs-player-ram cause flag), fireEngine (blows.ts:206), the CedricSiege engines (CedricSiege.tsx:105), and raider blows on keep parts (blows.ts:170-180 via G-36's damageSitePart). damageBuilding (buildSlice.ts:152-203) passes leaveRuin for these, as dragonfire.ts:81/92 does; a ruin is built:0, so it already leaves collide and the grid, and the builder pass already rebuilds it (villagerSlice.ts:618-660). Site parts at 0 HP keep their part with ruined[socketId] = true (G-36 field) instead of deleting at a half refund; ruined parts render as their damaged form and join the builder queue. New: a Repair interaction (findTarget prompt) on damaged standing buildings and site parts, costing def cost x missing/max HP. Damage phases overwrite b.type (~:160-166) and labDamagedForm never un-breaks (labCapabilities.ts:326-338), so store a baseType on PlacedBuilding, with a straightChain phase-1 lookup for old saves. Out of scope: outright destruction (G-07), decay.

**Builds on.** src/game/store/slices/buildSlice.ts:152-203, ~:160-166; src/game/dragonfire.ts:81, :92; src/game/siege.ts:190-224; src/game/enemyAi/blows.ts:170-180, :206; src/components/world/CedricSiege.tsx:105; src/game/store/slices/villagerSlice.ts:618-660; src/game/data/labCapabilities.ts:326-338; src/game/interaction/findTarget.ts; G-36 sites

**Depends on.** G-36 (wave 67)

**Risk.** Repair costs need tuning; old saves without baseType must repair to the right type.

**Verification.** vitest: each listed cause leaves a ruin; a site part at 0 HP is ruined not deleted; repair restores type and HP and charges the expected cost; an old-save building repairs via the chain lookup. Live on production builds of main and the change: ram a wall to half and to 0 HP and batter a keep wall via hooks (deleted on main, ruins on the change), then repair and rebuild.

**Owner decision.** OD-02 (A, HARSH): pieces battered during a fight become repairable ruins; outright destruction is reserved for a lost raid (G-07). OD-01 (A): a ruined piece is a breach until repaired.

**Sources.** OPEN-026, critic: ruins before battering (keepSlice.ts:149-158 deletes at a half refund)

#### G-02 — Keep walls stop people; the keep gatehouse opens and shuts

*Wave 69 · M · feature*

**What it gives.** A finished Grand Keep works as a castle. Its walls stop the player, raiders and arrows; the gatehouse opens and shuts on command, and the ram bursts it. Raiders who cannot get in hack at the gatehouse or the nearest wall piece instead of walking through stone, and a ruined piece is a breach.

**Scope.** Finished, non-ruined home-keep sockets join F-02's solids as boxes from G-36's siteSocketWorld, keyed on st.keep identity; skip the hall socket (KEEP_INTERIOR already collides, collide.ts:268-278). Consumers: collide.ts (replace the 'keep' skip, :175-181); grid.ts rebuild (:459-491; the keep's own PlacedBuilding is 0.3 m, below WALK_LOW 0.55, so it never blocked) and forEachObstacleBox (:101-125); lineOfSight.ts's box cache (:57-63); enemy movement (movement.ts:222-226 handles shut gates only). New keep gatehouse state: G-36's gateOpen on the keep site, a findTarget toggle, and ramCheck (siege.ts:194-204) bursting a shut gatehouse open like a door. Wall-walks stay standable (floor.ts:79 keepWalkwayAt). The single raider fallback (owned here, extended by G-03): when findPath to the keep fails, target the shut gatehouse, else the nearest keep piece, with capped retargets, through keepInReach (targeting.ts:32-53) and blows.ts:170-180. OPEN-076's seal test (fort.ts) uses the same helper. Out of scope: approach sides and player-built wall targets (G-03).

**Builds on.** src/game/playerPhysics/collide.ts:175-181, :268-278; src/game/nav/grid.ts:45, :101-125, :459-491; src/game/nav/lineOfSight.ts:57-63; src/game/enemyAi/movement.ts:222-226; src/game/enemyAi/targeting.ts:32-53; src/game/enemyAi/blows.ts:170-180; src/game/siege.ts:194-204; src/game/playerPhysics/floor.ts:79; src/game/fort.ts:133-142; src/game/fixedSolids.ts (F-02); G-36

**Depends on.** F-02 (wave 62.2), F-01 (wave 62.1), G-36 (wave 67), G-05 (wave 68)

**Risk.** A sealed ring could stall raiders or the pathfinder; the fallback test covers it. Players with decorative keep walls will find raids harder.

**Verification.** vitest: cells under a finished wall are blocked, the open gatehouse walkable, a ruined wall walkable; collide() pushes out of a wall; LOS false across a wall; a raider with no path picks the gatehouse, then a wall, within the retarget cap. Live: the ladder_raid probe (KK_NEAR=1) on production builds of main and the change plotting raider tracks (no wall crossings on the change); walk the player into a wall; toggle the gatehouse.

**Owner decision.** OD-01 (A): finished keep walls are solid to everyone; entry by gate, ram or ladder, or by battering a piece.

**Sources.** OPEN-022, DEC-7738, OPEN-076, idea: Defence Engineering 2.0: walls that hold, fronts that matter

#### G-03 — Raiders peel off to different sides, the ram comes by road, the ladder goes up where they are

*Wave 70.1 · M · feature*

**What it gives.** Raids look like an assault. Foot raiders already walk in by the road; now they spread to two or three sides before converging, the ram rolls up the road on a real path, and the siege ladder goes up on the wall nearest the raiders. With no ladder or ram they batter the gatehouse, a player-built gate or the nearest wall. Where you build walls and towers decides the fight.

**Scope.** A per-raid seed in director state (F-01). Each raider gets an approach ring point from hash(raider id, seed), biased to the road side and snapped through getNavGrid().nearestWalkable (grid.ts:613); it paths there, then converges. The ram spawns back along the road from roadEntry() (raidDirector.ts:103-104, replacing the 34 m ring reset at :159-166) and follows a findPath route to its gate instead of RaiderRam.tsx:62-66's straight drive; it targets building gates (isDoorLike) and now the keep gatehouse. The ladder socket is the walkway socket nearest the raid's mean approach vector (replacing the random pick at :172-183). Extend G-02's fallback preference order to player-built walls and gates: a new raider-to-damageBuilding blow path (raiders damage only keep parts today, blows.ts:180), leaving ruins per G-05. Record approach sides in director state for G-04's arrow and G-19's informants. Live-check the player's Climb prompt on the raiders' ladder (OPEN-094). Out of scope: shared avoidance (OPEN-015), formations.

**Builds on.** src/game/directors/raidDirector.ts:97-110, :103-104, :159-166, :172-183; src/game/enemyAi/movement.ts:101-134 walkIn, :187-189; src/components/world/RaiderRam.tsx:62-66; src/game/raiderRam.ts:34-42; src/game/enemyAi/climb.ts:45-47; src/game/enemyAi/blows.ts:180; src/game/nav/grid.ts:613

**Depends on.** G-02 (wave 69), F-01 (wave 62.1)

**Risk.** Approach points must land on walkable cells; more distinct paths raise findPath cost (measure calls per second against main); the ram's path may meet printed-road obstacles.

**Verification.** vitest: offsets spread over at least 2 sides across 20 seeds; the ram spawn is roadEntry-derived and its path reaches the gate; the ladder socket is nearest the approach vector; the fallback order picks gatehouse, then player gate, then wall. Live on production builds of main and the change: ladder_raid probe plotting approach bearings, the ram's first-seen position and track, the ladder socket vs approach side, and the Climb prompt.

**Owner decision.** OD-01 (A): walls are solid, so the approach side and breach point matter.

**Sources.** OPEN-016, OPEN-017, OPEN-094, DEC-7738, idea: Defence Engineering 2.0: walls that hold, fronts that matter

#### G-04 — Raids at any hour, announced by a horn; the day-rollover hook and the major-event arbiter

*Wave 70.2 · M · feature*

**What it gives.** Raids are no longer clockwork at dusk. They can come at any hour, most often after dark, but a horn always sounds first, and a defender posted in a tower spots them earlier and shows the approach side on the minimap. Only one major event (raid, dragon siege, Cedric siege, settlement raid) happens at once.

**Scope.** Replace the 0.70-0.78 gate (raidDirector.ts:86-93) with a per-hour probability curve weighted to dusk and night, averaging at most about one raid per in-game day, behind the cooldown (:92) and the 4-building/mining gates, seeded per day from dayCount. Raids already roll and resolve while the player is away by design (raidDirector.ts:45-58); while away the warning is a notify only. A 30-60 s 'raid incoming' phase: horn (existing alarm or a G-01 import), HUD banner, minimap arrow toward G-03's approach side (Minimap.tsx draws only the player arrow today). warningLeadTime(site) is one function: a built tower (catalog.ts:153) with a posted defender (stationId, Defenders.tsx:96-103) lengthens it; G-26's watchtower and G-25's dispatches read the same function. The probability is a function G-15a feeds. New: onDayRollover hook fired from DayNight.tsx:72 and sleep (no rollover event exists), used by G-15a, G-23, G-24a. A small major-event arbiter generalising CedricSiege.tsx:204-211's checks and dragonAir.busy, reused by G-16a/b, G-24a, G-32a, G-34a. Out of scope: a new post model.

**Builds on.** src/game/directors/raidDirector.ts:45-58, :86-93; src/components/world/CedricSiege.tsx:204-211; dragonAir.busy; src/components/world/DayNight.tsx:72; src/game/data/buildables/catalog.ts:153; src/components/world/Defenders.tsx:96-103; src/components/hud/Minimap.tsx; src/game/directors/state.ts (F-01)

**Depends on.** G-03 (wave 70.1), F-01 (wave 62.1)

**Risk.** Frequency needs owner tuning; the arbiter must not change existing trigger behaviour (golden tests of Cedric siege and dragon gating).

**Verification.** vitest: a 10-day seeded sweep: raids outside dusk, never in the cooldown, never during another major event, always at least 30 s after a warning, a manned tower lengthens it; onDayRollover fires once per day from both sources; arbiter golden tests. Live on production builds of main and the change: force a noon roll via hook and see banner, arrow, then spawn on the change.

**Owner decision.** OD-06 (R): any hour, per-hour chance weighted to dusk and night, at most about one raid per in-game day, always after a 30-60 s horn. OD-08 (A): the warning reaches a player in build mode.

**Sources.** OPEN-018, OPEN-020, idea: Realm Events Director, idea: Raids With Stakes: plunder, pursuit and ransom

#### G-06 — Plunder and pursuit: raiders strip your stores and run for the road

*Wave 71 · M · feature*

**What it gives.** Raiders who get inside head for the storehouses and load up on bulk goods for as long as nobody stops them, then make for the road with sacks on their backs. Every one cut down drops what he carried; the ones who escape take it with them and it shows up later in their hideout. A rich homestead draws a hungrier raid.

**Scope.** A storehouse target in targeting.ts beside keepInReach (:32). A raider at a store takes bulk goods (storage.ts:49) at a steady grab rate with no cap (OD-02), decrementing the global inventory (storage.ts:96-100), until he is hit or the haul passes a run threshold, then flees. New pathed escape to roadEntry with despawn at the map edge, independent of player distance, replacing flee()'s straight line and 44 m-from-player despawn (movement.ts:145-172) for thieves. A carried barrel or crate prop on the enemy rig (new EnemyFigure attachment from existing props). A kill drops exactly the carried goods through combat/loot.ts:8-20. A saved plunder ledger records what escaped (G-16a pays a share back). Raid size grows with stockpile value through G-04's weight function (today fixed 1+2, raidDirector.ts:140-155). The resolve notify itemises goods lost and recovered. Out of scope: knock-out losses (G-07).

**Builds on.** src/game/directors/raidDirector.ts:71, :140-155; src/game/enemyAi/targeting.ts:32; src/game/storage.ts:49, :96-100, :118-131 bestStore; src/game/enemyAi/movement.ts:145-172; src/game/combat/loot.ts:8-20; EnemyFigure; G-04 weight function

**Depends on.** G-03 (wave 70.1), G-04 (wave 70.2), G-05 (wave 68)

**Risk.** Uncapped losses must stay legible and answerable: itemise them, keep thieves visible with props, and despawn only at the map edge so pursuit is always possible.

**Verification.** vitest: the grab rate over time; a kill drops exactly the carried goods; the escape path reaches roadEntry and despawns only at the edge; the ledger records escapes; raid size at stockpile thresholds. Live on production builds of main and the change: stock the store, open the gate, let a raider load up, then kill one and let one escape; inventory deltas match (no change on main).

**Owner decision.** OD-02 (A, HARSH): uncapped theft; what a raider carries drops when he is killed before escaping.

**Sources.** idea: Raids With Stakes: plunder, pursuit and ransom

#### G-08 — Arm the garrison: tiered weapons for defenders, a rally order and a pinned balance table

*Wave 72 · M · feature*

**What it gives.** Forged, crested and legendary weapons from your forge can be issued to defenders, and the tier shows in their hands and their blows. A rally order plants a point the defenders hold mid-fight. A pinned balance table keeps the garrison in step with raid strength, so smithing protects the realm.

**Scope.** The Armory already holds tiered ItemIds (save.ts:127, types/core.ts:67,75); add loadoutTier on the villager and make setDefenderLoadout (villagerSlice.ts:454-475) and LOADOUT_REQUIRES consume tier stock. defenderStrike (defenders.ts:73-79) reads the tier bonus from an exported MELEE_TIERS helper (melee.ts:208); LoadoutGear (Defenders.tsx:472) renders the tint via weaponParts. A vitest-pinned table of defender HP and damage by level, gear and traits against raid strength, snapshotting difficultyState (raidStrength() takes no argument, difficulty.ts:220-222), with one courage/morale multiplier fixed at a neutral 1.0 that only G-21 drives; G-07 and G-24a read the table. A 'rally' order in Defenders.tsx's order branches (:173-371): the command wheel (commandWheel.ts:16-45, sector only) plants the point at the player's look point; hold scoring is a pure extracted helper. A combat4 melee test closes OPEN-030. Out of scope: squads (deferred), the reasoner migration (OPEN-014).

**Builds on.** src/game/defenders.ts:51, :73-79; src/game/store/slices/villagerSlice.ts:454-475; src/game/types/villagers.ts:21; src/game/data/melee.ts:208; src/game/combat/melee.ts:183; src/game/difficulty.ts:220-222; src/game/data/defenderOrders.ts:17-22; src/game/commandWheel.ts:16-45; src/components/world/Defenders.tsx:173-371, :472; src/lib/weaponParts.ts

**Depends on.** G-06 (wave 71)

**Risk.** Balance drift, made visible by the pinned table; the rally state must slot into the large FSM.

**Verification.** vitest: defenderStrike by tier; tier stock consumed and refunded; the table snapshot; rally hold helper; combat4 +1 melee. Live on production builds of main and the change: issue a forged sword via hooks and read damage on a debug bandit; set a rally point and confirm a defender holds within 2 m; GPU screenshot of the tinted weapon.

**Sources.** OPEN-050, OPEN-051, OPEN-030, idea: Field Command: squads, formations and rally points

#### G-07 — Lost raids: the garrison fights on while you are down, and a lost raid razes buildings

*Wave 73 · M · feature*

**What it gives.** If raiders knock the player out, the defenders keep fighting, and the player wakes at dawn to an itemised account: what was held, stolen, wounded and burned. A raid that is truly lost (player down and garrison beaten, or raiders holding the field) razes buildings outright, more for a stronger raid. Walls, gear and garrisons now decide whether the homestead survives.

**Scope.** A pure, seeded resolver: defender strength from G-08's table (defenderStrike, live defenderState HP) against the remaining raiders, returning held / pressed / lost. At home during a raid it replaces F-17's interim 'lost, no losses' and playerDamage.ts:131-145's clear-all: pressed applies G-06 theft and G-05 ruins in proportion; lost also destroys buildings outright, the count scaled by raidStrength and surviving raiders, weighted to the approach side, removed with no refund (keep pieces razed to bare sockets, the foundation never), each named in the report. Wounded defenders are marked downed. Then clear and jump to dawn as today, with a raid-report panel (no event chronicle exists; ChroniclePanel is a lore-line gallery, so G-25 later archives the report as a dispatch). Measure on main how a raid resolves while the player is away (raidDirector.ts:45-58); if raiders are not stepped off-scene, the same resolver settles it on return, with the same lost-raid consequence. G-24a and G-17a reuse the resolver and its outcome. Out of scope: OPEN-014.

**Builds on.** src/game/combat/playerDamage.ts:131-145; src/game/directors/raidDirector.ts:45-58, :65-82; src/game/defenders.ts:73-79; G-08 balance table; G-05 ruins; G-06 theft; src/game/difficulty.ts:220

**Depends on.** G-06 (wave 71), G-08 (wave 72), G-05 (wave 68), F-17 (wave 62.1)

**Risk.** Harsh by design: tune so a walled, garrisoned keep usually holds, never harsher than fighting on; check against live probe fights.

**Verification.** vitest: resolver over a table of garrison vs raid strengths (strong garrison holds; none loses; destruction count scales with strength; deterministic per seed); the foundation is never razed. Live on production builds of main and the change: during a raid set player HP 0 via hook with a strong and an empty garrison; read the report, losses and razed buildings on the change (no losses on main after F-17).

**Owner decision.** OD-02 (A, HARSH): a lost raid (player knocked out and garrison beaten, or raiders holding the field) destroys buildings outright, scaled by raid strength; battered pieces stay repairable ruins.

**Sources.** idea: Raids With Stakes: plunder, pursuit and ransom, OPEN-021

### Arc: Voices and Steel

#### G-01 — Import the original bank through a tracked manifest, with an on-demand voice loader

*Wave 66 · M · foundation*

**What it gives.** Catapults fire with the real trebuchet sample and rams boom with their own. Behind that, all 92 original clips, the missing sounds and the 196 voiced challenge lines become available without bloating start-up, and later asset changes show up in PRs instead of a gitignored script.

**Scope.** (1) Move the copy lists (soundMap prepare-assets.mjs:186-233, loreMap :241-253, anims :258-267) into a tracked src/game/data/assetManifest.json the local script reads; add a manifest-vs-disk checker; fold in F-12's transcript table and an ownership column (bark vs campaign) for each voice line. (2) Import the 77 missing clips (~7.5 MB JSON), the missing SFX (~1 MB) and the challenge 1-6 voice bank (196 WAVs, ~50 MB) with transcripts, plus the c5 OBJ/MTL for G-14a. (3) audio.ts:31-45 preloads every SOUNDS entry, so voice ids and rare SFX stay out of SOUNDS and go through a new on-demand loader with a small LRU; graceful absence everywhere (CI and fresh worktrees have no assets; loadClip's fetch().json() 404 is caught at the play site). (4) An audio play log on __kkaudio (audio.ts:159) for probes. (5) Wire snd060 to catapult fire and snd084 to the ram blow (siege.ts:54-82 substitutes). (6) Tests only for already-built behaviour: MinifigAnimator.ts:108-111 skips non-JOINTS tracks (anim_g_fallbackward ships a 'Null' track today); one clip per family (g_, r_, c_, horse, dragon) parses. (7) Correct ambient.ts:8, RiggedFigure.tsx:34-37 and siege.ts:54-82 comments and the ROADMAP rows: OPEN-004 unblocked and shipped, OPEN-013 arguably covered by anim_c_surprisestartle, OPEN-054 stays open (no sit/sleep/eat clip). Out of scope: the remaining mechanism sounds (deferred), using the new clips (G-10 on).

**Builds on.** scripts/prepare-assets.mjs:186-267 (gitignored, .gitignore:52); src/lib/audio.ts:31-45, :87, :119, :159; src/lib/audioCatalog.ts:3-17; src/lib/rig/clips.ts:11-18; src/lib/rig/MinifigAnimator.ts:108-111; src/game/siege.ts:54-82; src/ai/actions/ambient.ts:8; src/components/character/RiggedFigure.tsx:34-37; sibling extracted/animations (92), extracted/sounds (92), pak/system/challenges/{sounds,texts}

**Depends on.** F-12 (wave 64.4)

**Risk.** Every worktree must re-run prepare-assets; code must never crash on a missing file. Voice must never enter the eager preload.

**Verification.** vitest: manifest ids unique and resolvable; the on-demand loader tolerates a 404; clip family parse; non-JOINTS tracks skipped. Live on production builds of main and the change (muted): fire the catapult and ram a gate via hooks and assert the play log names snd060/snd084 on the change and substitutes on main; network log shows no voice WAV fetched at start.

**Sources.** OPEN-004, OPEN-013, idea: Import the full original animation bank (92 clips), idea: Missing mechanism sounds (snd060 and 30 more)

#### G-09 — The cast finds its voice: Cedric's taunts, court barks, soldier voices, and subtitles

*Wave 74 · M · content*

**What it gives.** Cedric's recorded voice gives the villain a personality from the first raid ('Nobody can defy Cedric the Bull. Your defences are useless!'), a jeer near his camp, and 'Build all you want to!' when you build under siege. Bump into Richard and he protests; court figures mutter their own lines; Bull raiders stop borrowing Cedric's voice. Every voiced line gets a subtitle.

**Scope.** (1) A new subtitle overlay driven by voice plays (no subtitle system exists; lore text pairs only inside DialoguePanel loreLines, types.ts:113), with a mute-barks option. (2) A bark table {event, line, speaker, cooldown} through audio.playVoice (audio.ts:87) and G-01's loader: c2s01t2a at a Cedric-led raid start (raidDirector.ts:128-138, already plays greeting_cedric), c2s02t4a on build-while-raiding, c1s03t1a-c at Cedric's camp via a new proximity trigger in CedricCamp.tsx, and the jailed beat (storySlice.ts:144-148) only with lines the manifest's ownership column gives to barks; c5s04t3b/t4b belong to G-14b, and the campaign runner suppresses a line already barked. (3) Court randomSound/collisionSound fields beside greetSound (types.ts:105; court.ts:28/78/137/227/305) using snd007-017, snd031-043 and snd050; collide.ts has no actor collision, so the collision bark uses a new player-to-NPC proximity check in the player frame, with cooldown. (4) Per-kind raider voices snd070-072 and defender snd073-074 (DEATH_BARK enemies.ts:240-242). Out of scope: the campaign script (G-12a).

**Builds on.** src/lib/audio.ts:87; src/lib/audioCatalog.ts; src/game/data/cast/types.ts:105, :113; src/game/data/cast/court.ts:28, :78, :137, :227, :305; src/game/directors/raidDirector.ts:94, :128-138; src/components/world/CedricCamp.tsx; src/game/store/slices/storySlice.ts:144-148; src/game/data/enemies.ts:240-242; G-01 manifest

**Depends on.** G-01 (wave 66), F-12 (wave 64.4)

**Risk.** Repetition fatigue: per-speaker and per-line cooldowns, never twice per raid, a mute option.

**Verification.** vitest: each event resolves to a line; each line matches its transcript; cooldowns hold; nothing fires twice in one raid; ownership respected; court sound ids resolve. Live on production builds of main and the change (muted): start a Cedric-led raid via hooks and assert the play log and subtitle; walk into Richard and log the collision line; raiders use snd070-072.

**Sources.** idea: Cedric's voice in the world (taunts and lore barks), idea: Full voice sets for court, soldiers and raiders

#### G-10 — Weapon-true fighting animation

*Wave 75.1 · M · feature*

**What it gives.** Crossbow bandits raise and shoot, defender archers draw, halberdiers sweep, spear-wielding players thrust, and shield-bearers walk with shields up, using the original clips. Today every armed figure, the player's avatar included, plays one sword swish.

**Scope.** A clip table keyed by equipKind/loadout (sword_shield, halberd, bow defenders; villagers.ts:149-153) picks attack and locomotion clips (crossbowshot, longbowshot, halberdswipe, spearstrike, *withshield, walk/run with shield or bow), used at four sites: step.ts:292-295, Defenders.tsx:337/:384/:467, Companion and PlayerAvatar.tsx:82-97. Enemy and defender ranged attacks are hitscan (engage.ts:33-37; Defenders.tsx:355-392), so for them the clip's release time becomes a damage-timing delay; only the player's bolt and arrow and the caster's spell (projectiles.ts:27) align a projectile spawn to the release frame. A per-clip release/impact time table and timeScale clamp 50-160-frame clips to 1.1-1.8 s cooldowns. The rig animates 7 joints (joints.ts:5), so hand and foot tracks drop; screenshots judge whether poses read. spearthrow stays unused (no throw mechanic). Out of scope: hit reactions (G-11), Tam's bow (deferred).

**Builds on.** src/game/enemyAi/step.ts:292-295; src/game/enemyAi/engage.ts:33-37; src/components/world/Defenders.tsx:337, :355-392, :384, :467; src/components/fps/PlayerAvatar.tsx:82-97; src/components/world/Companion.tsx; src/game/combat/projectiles.ts:27; src/lib/rig/joints.ts:5; public/assets/rigs/capabilities.json

**Depends on.** G-01 (wave 66)

**Risk.** Long clips against short cadences look wrong; clamp and verify on screenshots.

**Verification.** vitest: every loadout and kind maps to an imported clip; the timing helper delays hitscan damage to the release time and aligns player projectiles. Live on production builds of main and the change: GPU screenshots mid-attack and clip-name sampling for a ranged bandit, a halberd defender and the player with a spear.

**Sources.** idea: Weapon-true combat animation

#### G-11 — Knockdowns: finishers, blasts and ram strikes knock enemies flat

*Wave 75.2 · M · feature*

**What it gives.** Combo finishers and explosions knock enemies flat or send them flying, and a raider caught by a ram's swing goes down; they scramble back up, and while down they cannot strike.

**Scope.** Rescoped to real hit sources. A 'knocked' enemy sub-state (1-2 s) in step.ts beside m.state, blocking attacks while damage still lands, entered on a finisher (melee.ts:139-149 today only sets knockback and FINISHER_STAGGER_S) and an explosion (siege.ts explodeBall :112-124, detonate :158-163). The ram never touches figures today (ramCheck ~:187 hits sockets and buildings), so add a small ram-head-vs-enemy contact test in ramCheck. The clip follows hit direction (fallforward, fallbackward, flyingbackward, then standfromfall*), with a short post-stand immunity. isKnocked() is exported for G-18a. Raid resolution and the arena tally do not count knocked enemies as defeated. take_cover gains its missing not_downed gate (takeCover.ts:460-470, OPEN-019). Villager, defender and Tam downed stays the existing invisible state (actorDowned.ts:28-35). Out of scope: burns (dragon breath never hits figures; deferred), ragdolls, the player's knockdown.

**Builds on.** src/game/combat/melee.ts:114-150; src/game/siege.ts:112-124, :158-163, ~:187; src/game/enemyAi/step.ts; src/game/store/slices/storySlice.ts:114 (fallbackward precedent); src/ai/actions/takeCover.ts:460-470; src/game/actorDowned.ts:28-35

**Depends on.** G-10 (wave 75.1)

**Risk.** Stun-locks, handled by immunity; every reader of m.state must treat knocked as alive.

**Verification.** vitest: finisher, explosion and ram contact each enter knocked; recovery timing; immunity; raid resolution and arena ignore knocked enemies; takeCover scores 0 when downed. Live on production builds of main and the change: a debug finisher and a blast on bandits, sampling clip names and strike timers over 3 s.

**Sources.** idea: Weapon-true combat animation, OPEN-019

#### G-12a — Richard's Challenge I: the voiced campaign begins, and the minigames become Trials

*Wave 76.1 · M · content*

**What it gives.** The first challenge ground tells the original story in the original voices: Richard presents the player to Leo, the Queen and John while Cedric heckles. The existing minigames stay replayable from a 'Trials' entry at every ground. Part a of the L item G-12.

**Scope.** A data-driven script runner on ChallengeRunner: steps {line id, speaker, subtitle, objective, trigger}, using G-09's voice player and subtitles and DialoguePanel; campaign progress is a new saved field (types/save.ts plus PERSISTED_FIELDS). Challenge I's 'talk to each court member' uses a presence override in data/cast/presence.ts that moves Leo, the Queen and John to the ground while the challenge runs, so each stays one instance and id-keyed dialogue state stays valid. A `requires` field on WorldDestination makes later grounds need earlier ones, with a grandfather rule: any recorded visit or progress at a ground keeps access. The existing minigames (challengeModes.ts:1-14) move to a 'Trials' entry without breaking ChallengeRunner's per-destination dispatch. Lines that teach the 2000 interface are cut. OD-17 ride-along: delete scheduledCourtNpcs/CourtNpc.schedule (presence.ts:8-45). Out of scope: challenges II-VI.

**Builds on.** src/game/challengeModes.ts:1-14; src/components/combat/ChallengeRunner.tsx; src/game/data/worlds.ts:440-478; src/components/hud/TravelPanel.tsx:164; src/game/data/cast/presence.ts:8-45; src/game/data/cast/court.ts; src/components/hud/DialoguePanel.tsx; sibling challenge1 texts and sounds (42 files)

**Depends on.** G-01 (wave 66), G-09 (wave 74)

**Risk.** Cutting interface lines must not break the story; the presence override must restore the court afterwards and on load.

**Verification.** vitest: the runner advances on objective events and persists progress; `requires` with the grandfather rule on a pre-G-12 save; the presence override sets and clears; every step's line id exists in the manifest. Live on production builds of main and the change: play Challenge I via hooks logging line events in order; open Trials and start a minigame.

**Owner decision.** OD-03 (A): the campaign is the grounds' main mode; the minigames stay replayable from 'Trials'. OD-17 (R): scheduledCourtNpcs/CourtNpc.schedule deleted here.

**Sources.** idea: Richard's Six Challenges: the original voiced campaign, OPEN-041, OPEN-046

#### G-12b — Richard's Challenges II-III: raise the wall; haul the cannon onto the platform

*Wave 76.2 · M · content*

**What it gives.** Raise the Challenge 2 wall while Cedric jeers, then push the cannon cart up onto the raised platform, in the original actors' voices. Part b of G-12.

**Scope.** Challenge II: a buildable catalog entry for c2_wall.glb (unreferenced; no collision.json entry, so box fallback) at a marked site, credited as the structure objective through constructBuilding (buildChallenge.ts:10, :62). Challenge III: c3_cannon has only a capability override (labCapabilities.ts:212-220, isStationary); give it a catalog entry and make it pushable by generalising findTarget.ts:646's hard-coded warcart/oc6096-1 push check into a capability flag; a new platform placement objective (carts.ts has none) checks the pushed cart's settled position. Voiced lines from challenges 2-3 with interface lines cut. Out of scope: Challenge IV.

**Builds on.** public/assets/props/lab/c2_wall.glb, c3_cannon.glb; src/game/buildChallenge.ts:10, :31-39, :62; src/game/data/labCapabilities.ts:212-220; src/game/interaction/findTarget.ts:646; src/game/carts.ts:15-34; G-12a runner

**Depends on.** G-12a (wave 76.1)

**Risk.** Generalising the push check must not make other stationary engines pushable.

**Verification.** vitest: c2_wall's entry validates and credits the objective; the push capability applies only to flagged items; the placement objective completes inside the marked area. Live on production builds of main and the change: build the wall and push the cannon onto the platform via hooks; screenshots.

**Owner decision.** OD-03 (A): campaign first.

**Sources.** idea: Richard's Six Challenges: the original voiced campaign, OPEN-041

#### G-13 — Richard's Challenge IV: man the engines and bring down Cedric's tower

*Wave 76.3 · M · content*

**What it gives.** Man the cannon and a catapult to bring down Cedric's rolling attack tower while a column of soldiers marches, as in the original fourth challenge. It teaches the siege engines the war arc relies on.

**Scope.** oc6096b3 (catalog.ts:539) as a new moving-target entity with HP on a short straight path inside the scoped destination's origin offset (worlds.ts ~:496-505), with its own cannonball hit test (explodeBall damages only enemies and st.buildings today). Crewed cannon and catapult at a destination via crew.ts:44-54 (it copies b.x/b.z, so verify it inside DestinationScope), with snd060 (G-01) and byPlayer credit (F-11). Defenders are home-only (Defenders.tsx:116, :173), so the marching column is a set of scripted, non-AI soldier figures walking a path in withshield clips (G-10). snd067 ticking fuse on the tower's bomb. Voiced challenge 4 lines. Out of scope: the tower's animated rig.

**Builds on.** src/game/data/buildables/catalog.ts:539; src/game/crew.ts:44-54; src/game/siege.ts:112-124; src/game/data/worlds.ts ~:496-505; src/components/world/Defenders.tsx:116, :173; G-10 clip table

**Depends on.** G-12b (wave 76.2), F-11 (wave 64.3), G-10 (wave 75.1)

**Risk.** Engines outside home are new; the tower's path must stay on walkable ground.

**Verification.** vitest: tower HP, path stepping, hit test, and objective completion on destruction. Live on production builds of main and the change: run Challenge IV with debug-aimed crewed shots; the tower is destroyed, the step advances and voice ids play in order; GPU screenshot of the column.

**Owner decision.** OD-03 (A): campaign first. OD-04 (A): crewed shots earn full credit.

**Sources.** idea: Richard's Six Challenges: the original voiced campaign, idea: Garrison drill and victory parade

#### G-14a — Richard's Challenge V: build the King's Jail, the workshop's first set

*Wave 76.4 · M · content*

**What it gives.** Assemble Richard's jail in the Assembly Workshop from the original Challenge 5 bricks. The plan becomes the player's first workshop set, which teaches them the workshop exists, and the placed jail is one more place prisoners can go. Part a of the L item G-14.

**Scope.** setBuild needs OBJ/MTL in public/assets/props/objrig (loadModuleParts setBuild.ts:53-127), so the c5 OBJs come in through G-01's manifest from sibling extracted/models. Each c5 piece is one brick (c5_2x4, c5_window, c5_roof one mesh; c5_door two), so a real jail repeats modules: loadModuleParts' cache (:53-56, :115-122) must return clones. A tenth plan 'Richard's Jail' is defined in code beside setPlans.generated.json (SET_PLANS :39), and OWNER (:156-162) maps the c5 assets to it. Challenge V grants and completes it as the starter set. A placed jail registers as a jail for G-18a beside Jail Cell oc6094-2 and Jail Tower. Out of scope: Challenge VI.

**Builds on.** src/lib/setBuild.ts:39, :53-127, :156-162; setPlans.generated.json (9 sets); sibling extracted/models c5_*; src/game/data/buildables/catalog.ts:434, :437; G-01 manifest

**Depends on.** G-13 (wave 76.3), G-01 (wave 66)

**Risk.** Cloned parts must not break setOwning or existing plans' caching.

**Verification.** vitest: the plan validates; repeated modules return distinct clones; existing 9 plans unchanged; the plan unlocks on Challenge V. Live on production builds of main and the change: assemble the jail via hooks and screenshot it (GPU).

**Owner decision.** OD-10 (R): the campaign's jail is the workshop's starter set. OD-03 (A).

**Sources.** idea: Richard's Six Challenges: the original voiced campaign, OPEN-047

#### G-14b — Richard's Challenge VI and Knighthood

*Wave 76.5 · M · content*

**What it gives.** Paint and place the jail, hear 'Cedric safely behind bars', and kneel for a Knighthood ceremony with Leo's sword gesture. Part b of G-14.

**Scope.** Challenge VI: paint (dyes.ts), place (wave 76.4's `c5_jail`, a fixture until then: data/jailSet.ts, JailModel.tsx), and a Cedric figure behind its bars using CedricCamp.tsx:65-97's rendering. (Changed by wave 76.4: c5s04t3b/t4b, once this item's closing lines, are said in Challenge V, where the original says them. What Cedric says behind bars is this item's to pick from lines the game has — G-09's Cedric barks, say — with no words made up.) A 'Knight of Leo's Court' deed and a non-rank variant of beginCeremony (progressionSlice.ts:66-84 is rank-keyed) that plays gesturepullsword; rank formulas unchanged. Out of scope: c6_cedric/c6_storm (the plan's reason, "PNG only", is wrong: both have an OBJ, an MTL and a GLB in the original's models, seen 2026-12-11, so this item may take them up). (Changed by wave 76.5: they are the original's scene 4, which we read as Storm marching Cedric into the jail, so the item plays it, with the game's own two figures, not those models. He does not kneel: there is no such clip, and the figures' legs have no knees; he waves. The jail placed is a new piece, `c6_jail`; `c5_jail` stays Ground V's fixture. The ceremony's two ways in are `beginCeremony(rank)` and `bestowTitle(title)`.)

**Builds on.** src/game/store/slices/keepSlice.ts:201; src/game/data/dyes.ts; src/components/world/CedricCamp.tsx:65-97; src/game/store/slices/progressionSlice.ts:66-84; src/game/data/achievements.ts

**Depends on.** G-14a (wave 76.4)

**Risk.** The non-rank ceremony must not trigger rank-up side effects.

**Verification.** vitest: the deed is granted once; the ceremony variant runs without a rank change. Live on production builds of main and the change: complete Challenge VI via hooks; ceremony clip, voice ids and the deed appear.

**Owner decision.** OD-10 (R): a Knighthood deed and a non-rank ceremony; rank formulas unchanged.

**Sources.** idea: Richard's Six Challenges: the original voiced campaign, OPEN-041

### Arc: Bandit Country

#### G-15a — Outlaw hideouts grow and drive raid pressure

*Wave 77.1 · M · feature*

**What it gives.** Outlaw bands keep hideouts at away destinations that grow day by day. Their strength sets how often and how hard home and settlement raids hit and how risky the caravan roads are. Once scouted they appear on the travel map. Part a of the L item G-15.

**Scope.** A saved hideouts record (destination, strength 0-5, scouted, burntUntil, lastGrowthDay) via types/save.ts plus PERSISTED_FIELDS (persistence.ts:91). Growth on G-04's onDayRollover (no rollover event existed). Two sites on templateWalkableFootprint ground, never CEDRIC_WORLD. Per OD-20 the bands are outlaws hostile to every allegiance, so pressure feeds G-04's raid probability and size, adds an outlaw raid source to settlementRaid even at neutral standing (a deliberate change to settlementRaid.ts:69-75; cooldown :62, kinds :76, max live :88), and raises effectiveCaravanRisk (caravan.ts:54). Strength 4+ guarantees the ram and, where walkway sockets exist, a ladder on the next home raid (raidDirector.ts ~:162, ~:181). Scouting (a visit, falcon.ts, G-19 informants) adds a POI: widen Poi beyond the NPC shape (presence.ts:89-93; TravelPanel.tsx:124) and merge the static camp, dungeon, arena and challenge POIs (OPEN-087). Out of scope: in-world camps (G-15b).

**Builds on.** src/game/settlementRaid.ts:62, :69-76, :88; src/game/data/caravan.ts:54; src/game/directors/raidDirector.ts ~:162, ~:181; src/game/data/cast/presence.ts:89-93; src/components/hud/TravelPanel.tsx:124; src/game/store/persistence.ts:91; src/game/falcon.ts; templateWalkableFootprint.ts; G-04

**Depends on.** G-04 (wave 70.2)

**Risk.** Pressure that grows without input needs a visible cause; neutral players will now see settlement raids.

**Verification.** vitest: growth per day; pressure into raid chance, settlement cooldown and kinds (including neutral standing) and caravan risk; save round trip; POI merge. Live on production builds of main and the change: advance days via hook and read the director's raid chance; open the travel map to see a scouted POI.

**Owner decision.** OD-06 (R): hideout pressure scales the any-hour curve. OD-20 (R): hideouts are outlaws hostile to every allegiance.

**Sources.** idea: Bandit Country: raids come from somewhere, OPEN-087, OPEN-018

#### G-15b — Camps and castle-set strongholds stand in the world

*Wave 77.2 · M · feature*

**What it gives.** A young hideout is a guarded camp of tents and sentries. Left alone past strength 3, it fortifies into a stronghold built from real castle-set pieces, with solid walls and crossbowmen on the wall-walk: the first target worth besieging. Part b of G-15.

**Scope.** Generalise campGuards (hard-coded to CEDRIC_WORLD/CEDRIC_CAMP and quest gates) to any hideout. Strength 0-2: a camp of existing props with sentries. Strength 3+: a G-36 socket site with a 'stronghold' layout of catalog castle-set wall, tower and gate pieces, rendered by SiteAssembly inside DestinationScope's origin offset. Its finished sections join F-02's solids under the destination's world key, read by collide.ts's destination branch (today it only clamps to walkable rects) and by the movement path destination enemies use (measure first). Ranged bandits (hitscan, engage.ts:33-37) stand on fixed wall-walk posts. Layout placed on templateWalkableFootprint cells, measured live. Out of scope: assaulting (G-16a/b).

**Builds on.** src/game/directors/campGuards.ts; src/components/world/DestinationScope.tsx; src/game/playerPhysics/collide.ts (destination branch); src/game/fixedSolids.ts (F-02); src/game/enemyAi/engage.ts:33-37; src/game/data/buildables/catalog.ts (castle-set pieces); templateWalkableFootprint.ts; G-36

**Depends on.** G-15a (wave 77.1), G-36 (wave 67), F-02 (wave 62.2)

**Risk.** Overlaid pieces on a bake can look pasted on; GPU screenshots judge it. Destination enemy movement may not read a grid, so solids there need their own check.

**Verification.** vitest: layout validates on walkable cells; finished sections are in the destination's solids, ruined ones are not; collide() pushes out at a destination. Live on production builds of main and the change: set a hideout to strength 1 and 4 via hook, travel there, GPU screenshots of camp and stronghold, walk into a wall, read a wall-post bandit's shots.

**Owner decision.** Siege target (A): strongholds from castle-set pieces, fully breakable and solid. OD-01 (A): sections are solid.

**Sources.** idea: Bandit Country: raids come from somewhere, owner: siege target (strongholds, then the castle)

#### G-16a — Storm a camp and burn it out

*Wave 78.1 · M · feature*

**What it gives.** Ride out and assault a hideout: clear its sentries, hold through its band's counter-attacks, then put the stockade to the torch. A burned camp gives days of peace, a bounty and a share of the plunder its men carried off from you.

**Scope.** A new attacker-side runner (src/game/assault.ts): camp-anchored spawn origin, phases (sentries, waves, stockade), win (stockade burned) and loss (player knocked out or leaving the radius); only waveDefense's spawn timer is reused (waveDefense.ts:77 is hold-the-plot). Registered with G-04's arbiter. The runner is reused by G-24b's retakes and G-33a's courtyard. Burning is new code on the camp's stockade site parts, with dragonfire's flame visuals only (breathe() works on home PlacedBuildings, dragonfire.ts:47-80). Strength 0 and burntUntil (raid weight suppressed N days); bounty plus a share of G-06's plunder ledger. Out of scope: strongholds (G-16b), stealth.

**Builds on.** src/game/waveDefense.ts:77; src/game/dragonfire.ts:47-80; src/game/directors/campGuards.ts; src/components/combat/SettlementRaidRunner.tsx (runner pattern); src/game/combat/kill.ts; src/game/combat/loot.ts; G-04 arbiter; G-06 ledger; G-15b

**Depends on.** G-15b (wave 77.2), G-04 (wave 70.2), G-06 (wave 71)

**Risk.** A new encounter at a baked destination; spawns must stay on walkable cells.

**Verification.** vitest: wave composition by strength; win and loss rules; burning resets strength and suppresses raid weight; ledger share paid once. Live on production builds of main and the change: travel to a seeded camp, kill waves via hooks, burn the stockade; assert reset, bounty and lower raid chance.

**Sources.** idea: Bandit Country: raids come from somewhere

#### G-16b — Besiege a stronghold: siege train, mercenary crews, breach

*Wave 78.2 · M · feature*

**What it gives.** For the first time the siege engines attack. Raise a siege camp outside a stronghold, deploy the catapults and cannon you built at home, hire mercenary crews to keep them firing while you fight, and batter its gate and walls. A breached gate opens the storm.

**Scope.** A siege-train abstraction: each engine built at home grants one deployable copy at the target destination (no entity survives travelTo). A siege camp plot outside the stronghold; deployed engines are site-local and crewed via crew.ts inside the origin offset (proven by G-13). Cannonballs and charges damage stronghold sections through damageSitePart (explodeBall currently reads home only), leaving ruins (G-05); a ruined gate section is the breach event, which hands off to G-16a's runner for the storm. Mercenaries (moved here from regional markets): hire crews for gold at the siege camp; they fire deployed engines automatically, paying the purse at automatic-emplacement XP (OD-04). Registered with G-04's arbiter. Out of scope: the Rival Castle (G-32a).

**Builds on.** src/game/crew.ts:44-54; src/game/siege.ts:22-31, :87, :112-124; src/components/world/Emplacements.tsx (automatic fire); G-36 damageSitePart; G-15b stronghold; G-16a runner; G-13 destination crew

**Depends on.** G-16a (wave 78.1), G-13 (wave 76.3), F-11 (wave 64.3), G-05 (wave 68)

**Risk.** Engine code assumes home in places; the breach must be detectable from section state alone.

**Verification.** vitest: siege-train deploy count; section HP and ruin; breach detection; mercenary fire credit. Live on production builds of main and the change: build a catapult at home, travel to a strength-4 stronghold, deploy, hire a crew, fire via hooks until the breach event; d3d11 screenshots.

**Owner decision.** Siege target (A): strongholds are the first siege target and the mercenaries move here. OD-04 (A): mercenary-crewed engines count as automatic.

**Sources.** idea: Take the Rival Castle: offensive siege warfare, idea: Regional markets and gold sinks (mercenaries), owner: siege target (strongholds, then the castle)

#### G-17a — Nemesis captains

*Wave 79.1 · M · feature*

**What it gives.** Raid leaders become named, persistent captains. One who knocks the player out, wins a raid or escapes is promoted, taunts them by name and leads the next raid stronger, carrying the threat past the old tier-5 ceiling. Part a of the L item G-17.

**Scope.** A saved captains list (name from a pool, colour-variant donor, rank, hideout). Per-instance identity on EnemyData and in spawn (enemyStore.ts:160-185 has only a scaled maxHp): name, figure override/tint for the renderer (KIND_FIGURE enemies.ts:158 is per kind), per-instance HP and damage. raidDirector picks a living captain from the raid's source hideout as leader in place of the fixed choice (:118-147). Promotion on escape or on G-07's lost/pressed outcome, with taunts in notify text and G-09's soldier voice set. Death removes him, with -1 hideout strength. Out of scope: traits and trophies (G-17b), capture (G-18b).

**Builds on.** src/game/enemyStore.ts:160-185; src/game/data/enemies.ts:26, :59, :158; src/game/directors/raidDirector.ts:118-147; src/game/difficulty.ts:101-108, :220; G-07 outcome; G-09 voices; G-15a hideouts

**Depends on.** G-15a (wave 77.1), G-07 (wave 73), G-09 (wave 74)

**Risk.** Captains must not outscale G-08's pinned table; check it.

**Verification.** vitest: captain selection; promotion on escape and on G-07 outcomes; per-instance HP/damage; removal on death with the strength change. Live on production builds of main and the change: seeded captain raid, force an escape, raid again and read the higher rank, name and taunt.

**Owner decision.** OD-02 (A): promotion reads G-07's harsh outcomes.

**Sources.** idea: Nemesis lieutenants, idea: Renown and the endgame threat ladder

#### G-17b — Captain traits and trophies

*Wave 79.2 · M · feature*

**What it gives.** Each captain fights differently: a shield-bearer blocks, a firebrand looses fire bolts, a coward runs early. Beating one earns his trophy on the Skeleton Display and a page in a new Captains section of the bestiary. Part b of G-17.

**Scope.** Traits apply per-instance stat overrides and a behaviour flag: shield-bearer (frontal damage reduction), firebrand (reuses the caster's fireSpellBolt, the only enemy projectile), coward (early breaksAndRuns, movement.ts:145). On death: a trophy that becomes an interactable Skeleton Display variant (catalog.ts:467; findTarget.ts:533 examine_skeleton) and a captains section beside the kind-keyed bestiary array (questSlice.ts:134-143). Out of scope: looks beyond palette variants.

**Builds on.** src/game/enemyAi/movement.ts:145; caster fireSpellBolt; src/game/data/buildables/catalog.ts:467; src/game/interaction/findTarget.ts:533; src/game/store/slices/questSlice.ts:134-143; G-17a identity

**Depends on.** G-17a (wave 79.1)

**Risk.** Few donor figures; palette tints carry the variety.

**Verification.** vitest: each trait's effect; trophy and bestiary entry once per captain. Live on production builds of main and the change: kill a seeded firebrand via hooks, see fire bolts first, then the trophy on the display and the bestiary page.

**Sources.** idea: Nemesis lieutenants

#### G-18a — Take prisoners: bind the knocked-down and march them to a jail

*Wave 80.1 · M · feature*

**What it gives.** Instead of finishing a beaten raider or captain, the player can bind him and lead him through the gate to a Jail Cell, the Jail Tower or Richard's jail. Cedric's custody loop now applies to every raid. Part a of the L item G-18.

**Scope.** A 'Bind' hold-interact on a knocked (G-11) enemy below 25% HP; one escort at a time. followLeader is a src/ai companion action and enemies run src/game/enemyAi, so add a bound-follow movement mode in enemyAi that paths after the player through gates inside the now-solid walls. Delivery within range of any registered jail: Jail Cell oc6094-2 (catalog.ts:434), Jail Tower oc6094b5 (:437), or G-14a's jail if built. A saved prisoners list (kind, captain id, day taken). A new kill.ts 'captured' cause: XP and bestiary credit, no purse. Out of scope: presentation and captain trophies (G-18b), fates (G-19).

**Builds on.** src/game/enemyAi/movement.ts; src/game/data/buildables/catalog.ts:434, :437; src/game/combat/kill.ts; G-11 isKnocked; G-02 gates

**Depends on.** G-11 (wave 75.2), G-02 (wave 69)

**Risk.** Escort pathing through gates; the capture cost must stop players trivialising raids.

**Verification.** vitest: bind eligibility; bound-follow keeps range and paths through an open gate; delivery to any registered jail; save round trip; the captured row. Live on production builds of main and the change: knock a bandit down, bind, walk to a Jail Cell via hooks; the prisoner is recorded.

**Sources.** idea: Prisoners, jails and ransom, idea: Prisoners and the King's Jail

#### G-18b — Jails that hold: a clanging door, prisoners in the cells, captured captains

*Wave 80.2 · M · feature*

**What it gives.** The cell door clangs shut with the original prison-door sound, prisoners stand behind the bars when you look inside, and a captured captain earns his trophy and dents his hideout. Part b of G-18.

**Scope.** The cells are single meshes (oc6094-2.glb and oc6094b5.glb are one node each), so the door is a separate overlaid bars piece in the CedricCamp portcullis precedent (06_l318500.glb, CedricCamp.tsx:92-99), swapped open and shut with snd063 (imported via G-01). Prisoners render in the JailCellDressing interior (BuildingInteriorRoom.tsx:207, :316) as new work. Captain capture (moved from G-17): trophy, captains bestiary entry, -1 hideout strength. Out of scope: animated hinges (OPEN-059, deferred).

**Builds on.** src/components/world/CedricCamp.tsx:92-99; src/components/world/BuildingInteriorRoom.tsx:207, :316; src/game/data/interiors.ts:76; G-01 snd063; G-17b trophies

**Depends on.** G-18a (wave 80.1), G-01 (wave 66), G-17b (wave 79.2)

**Risk.** The overlay must line up on both cell models.

**Verification.** vitest: captured captain grants trophy and strength change once. Live on production builds of main and the change: deliver a prisoner, assert the door sound in the play log, enter the cell and screenshot the prisoner (GPU).

**Sources.** idea: Prisoners, jails and ransom, OPEN-059

#### G-19 — Prisoner fates: ransom, informants, reform, hand-over and jailbreaks

*Wave 80.3 · M · feature*

**What it gives.** Every prisoner is a choice: ransom him for gold, turn him informant to reveal a hideout and the next raid's approach side, reform him into a villager, or hand him to the crown or the Bull. Hold too many and one night there is a jailbreak.

**Scope.** A jail panel with four actions. Ransom pays from its own capped table by kind and captain rank. Informant scouts a G-15a hideout and pre-reveals the next raid's approach side through G-03's seed. Reform needs a generalised recruit (any id, name and figure, no fixed cost) because recruitVillageFolk (villagerSlice.ts:199-226) is hard-wired to Alric and Beda; it respects F-18's home cap. Hand-over calls shiftAllegiance (storySlice.ts:80). A jailbreak night when prisoners exceed jail capacity is new logic (only cedricJailbreakAllowed's cooldown idea carries over, cedricSiege.ts:45-47), spawning the freed as home raiders through G-04's arbiter. Out of scope: interrogation.

**Builds on.** src/game/store/slices/villagerSlice.ts:199-226; src/game/data/villagers.ts:204; src/game/store/slices/storySlice.ts:80; src/game/cedricSiege.ts:45-47; G-15a; G-03 seed; G-04 arbiter

**Depends on.** G-18b (wave 80.2), G-15a (wave 77.1), G-03 (wave 70.1), F-18 (wave 65.3)

**Risk.** Ransom as a gold faucet, bounded by its table; the 6-villager home cap.

**Verification.** vitest: each fate's effect (gold within the table, scouted flag and next-raid side, villager added under the cap, allegiance delta); jailbreak at capacity. Live on production builds of main and the change: hold 3 prisoners via hooks and exercise each action; force an over-capacity night.

**Sources.** idea: Prisoners, jails and ransom, idea: Prisoners and the King's Jail

### Arc: A Living Realm

#### G-20 — Villagers eat from your stores

*Wave 81.1 · M · feature*

**What it gives.** Farming, fishing and cooking now feed the village. Villagers fetch meals at midday and dusk; fed villagers work faster, a hungry village slows down, and nobody starves.

**Scope.** Hunger is declared and decays (needs.json:24; Agent.ts:282-290) but nothing reads it. An 'eat' Action reserves a store anchor slot, walks there, decrements the global inventory (stores hold nothing per building, storage.ts:96-131) and idles with drinkgoblet (G-01). The reasoner owns consumption at every tier (tier D already thinks at 0.5 Hz, lod.json:67), so there is no second slice-level eater. The pace effect goes through bb.tripSpeedMult (Agent.ts:245; read by gather.ts:87, farm.ts:84, Locomotion), not only tickVillagers' trip timer, which AI-driven workers skip (villagerSlice.ts:670-677). bb.needs reset on load and respawn, so hunger is persisted per villager in the store. No villagerCombat courage term (villagerStrike is deliberately flat, villagerCombat.ts:62-81); hunger feeds G-21's morale instead. A starting pantry grant; the panel shows food-days and consumption. Out of scope: spoilage.

**Builds on.** src/ai/config/needs.json:24; src/ai/core/Agent.ts:245, :282-290; src/ai/actions/gather.ts:87, farm.ts:84; src/game/store/slices/villagerSlice.ts:569-700, :670-677; src/game/storage.ts:49, :96-131; src/ai/config/lod.json:67

**Depends on.** F-14 (wave 65.1), G-01 (wave 66)

**Risk.** A starvation spiral, floored and buffered; the food sink drains the player's stock, so the rate is shown.

**Verification.** vitest: eat scores when hungry and food exists; one consumer per villager; tripSpeedMult by hunger; hunger survives a save round trip. Live on production builds of main and the change: empty food, advance time and measure deliveries per in-game hour; restock and watch villagers path to the store.

**Owner decision.** OD-08 (A): hunger does not freeze in build mode.

**Sources.** idea: Village Needs and Morale: an economy that consumes, OPEN-054

#### G-21 — Warmth and morale

*Wave 81.2 · M · feature*

**What it gives.** On cold nights villagers gather at your campfires. Lost raids, wounds and hunger lower morale; fires, feasts and victories raise it. Morale decides how hard they work and how bravely the garrison fights.

**Scope.** warm_at_campfire Action (reserve an anchor slot via the unused campfire rule, anchors.json:41; face the fire; idle), gated on night and cold, where cold is seasonOf(dayCount) === winter (env.ts:37-40) or the Frozen Pass; slot spacing retuned in the same probe (OPEN-029). Event deltas use the existing morale need (agent.addNeed('morale', d)), and a saved store-side morale aggregate holds what survives reload and respawn (bb.needs do not), read by G-23. Effects: bb.tripSpeedMult and G-08's courage multiplier in defenderStrike only; G-21 re-pins G-08's table and re-runs G-07's resolver tables. Out of scope: socialize pairing (deferred).

**Builds on.** src/ai/config/anchors.json:41; src/ai/core/TargetRegistry.ts:74; src/ai/config/needs.json (morale, social, comfort); src/game/env.ts:37-40; src/ai/core/Agent.ts:245; src/game/defenders.ts:73-79; G-08 table

**Depends on.** G-20 (wave 81.1), G-08 (wave 72), G-07 (wave 73)

**Risk.** Evening gatherings could stall work; gate by schedule hours.

**Verification.** vitest: warm scoring by time and season; morale deltas on events; aggregate saved; courage multiplier; re-pinned table. Live on production builds of main and the change at a winter night with a campfire: count villagers within 3 m of the fire; GPU screenshot.

**Sources.** OPEN-028, OPEN-029, idea: Village Needs and Morale: an economy that consumes

#### G-22 — Civic buildings: the tavern and the infirmary

*Wave 82 · M · feature*

**What it gives.** The tavern restores morale, draws travelling recruits and sells rumours pointing at hideouts. The infirmary sends downed villagers and defenders back to work in half the time.

**Scope.** Asset check first: nothing in the catalogue is named or shaped as an inn or infirmary, so pick existing models (likely re-labelled storehouse, stable or market stall); if none reads, the item ships the infirmary alone and logs the tavern. Interiors are player-only pocket rooms (interiors.ts:26-98, pocketFor :112), so villager effects live at an exterior anchor; each gets an INTERIORS entry and a resident. Tavern: a morale anchor with drinkgoblet and snd009 (G-01), a rumour purchase that scouts a G-15a hideout, an arrival bonus read by G-23. Infirmary: halves DOWNED_RECOVER_MS (45000, defenders.ts:32) at the single site in blows.ts:75/96/121 within its radius. Out of scope: chapel, tinker idle (deferred).

**Builds on.** src/game/data/interiors.ts:26-98, :112; src/game/data/cast/interiorResidents.ts:54-138; src/game/defenders.ts:32; src/game/enemyAi/blows.ts:75, :96, :121; src/game/data/buildables/catalog.ts; G-01 imports

**Depends on.** G-21 (wave 81.2), G-15a (wave 77.1), G-01 (wave 66)

**Risk.** The asset choice may sink the tavern; decided by the check, not after.

**Verification.** vitest: morale restore, rumour scouting, downed timer halved in radius only. Live on production builds of main and the change: build each via hooks, time a downed villager's recovery, buy a rumour; interior screenshots.

**Sources.** idea: Civic buildings: tavern, chapel, well, granary, infirmary, idea: Feast hall: eat, drink and celebrate, OPEN-040

#### G-23 — Populations grow, at home and in settlements

*Wave 83 · M · feature*

**What it gives.** Newcomers arrive because a place is worth living in: free beds, a food surplus, good morale and a tavern set the rate. They come with generated names and coherent looks, settlements grow past their three founders, and caravan capacity rises with the people who live there.

**Scope.** One arrival rule per world on G-04's onDayRollover (worldTick.ts:67's 0.5 s sweep is not a rollover): beds and buildings with world === destId, food-days (G-20) and the saved morale aggregate (G-21) at home, the tavern bonus (G-22). Per-world caps on F-18's per-world counting. Names from first-name plus byname pools, stable by id hash; same-donor looks from villagerLooks. The population cap is uniform (OD-21); the graphics tier caps only simulated agents: rosterSync.ts:133 stops spawning agents for villagers outside the visited region (today every villager has a live tier-D agent). The settlement yield already reads residentCount (empireSlice.ts:141-145); CARAVAN_MAX_CARTS (caravan.ts:40) now does too. VillagerPortrait's per-row WebGL canvases (VillagerPortrait.tsx:9) become static snapshots past the old cap. Home milestones at 10/15/20. Out of scope: children (OPEN-102).

**Builds on.** src/game/store/slices/villagerSlice.ts:250-273; src/game/data/villagers.ts:13-15, :198-204; src/game/data/villagerLooks.ts; src/game/store/slices/empireSlice.ts:116-120, :141-145; src/game/data/caravan.ts:40; src/ai/sync/rosterSync.ts:133, :158-160; src/components/hud/VillagerPortrait.tsx:9; G-04 rollover

**Depends on.** G-20 (wave 81.1), G-21 (wave 81.2), G-22 (wave 82), F-18 (wave 65.3), G-04 (wave 70.2)

**Risk.** Agent and portrait cost at the cap (measure frame time); garrisons abroad (G-24a) must work without agents.

**Verification.** vitest: arrival rate across bed, food and morale cases per world; uniform cap; name stability; caravan cap by residents; no agents for unvisited worlds. Live on production builds of main and the change: seed beds and food and advance days to count home arrivals; meet a newcomer at Frozen Pass; frame time at the cap.

**Owner decision.** OD-09 (R): settlements stay free-build. OD-21 (R): the population cap is uniform; graphics tier caps only simulated agents.

**Sources.** OPEN-036, OPEN-037, idea: Households and population growth

#### G-25 — Ravens and the realm overview; Stats joins the menu

*Wave 84 · M · feature*

**What it gives.** Raven dispatches collect in an inbox: raids held or lost, caravans arrived, hideouts growing, jailbreaks. A Realm tab shows every settlement, caravan, hideout, prisoner and garrison at a glance with a ride-out button, and Stats moves into the menu so checking it never unmounts the world.

**Scope.** A new saved dispatch log (capped at 30; notifications today keep only the last 5 transiently, uiSlice.ts:152) written by caravans (empireSlice.ts:158-255), G-15a growth thresholds, G-19 jailbreaks and G-07 raid reports, and from the next wave by G-24a. A 'realm' MenuTabs tab with collapsible settlement cards, caravans, hideouts, prisoners and a travel shortcut. StatsStack is a full kk-screen layout (:85-105), so its content is re-hosted in a PanelFrame panel and 'stats' and 'realm' join PanelId (uiSlice.ts:13), removing the scene unmount (GameScreen.tsx:36 push('stats'), App.tsx:55-64) and taking Stats' Escape from F-10b. The VillagersPanel XP text fix (OPEN-088) rides along. Out of scope: an advisor.

**Builds on.** src/components/hud/MenuTabs.tsx:10-17; src/components/stacks/StatsStack.tsx:85-105; src/components/stacks/GameScreen.tsx:36; src/components/App.tsx:55-64; src/game/store/slices/uiSlice.ts:13, :152; src/game/store/slices/empireSlice.ts:158-255

**Depends on.** G-15a (wave 77.1), G-19 (wave 80.3), G-07 (wave 73)

**Risk.** Panel sprawl, kept to one screen with collapsible cards.

**Verification.** vitest: dispatch writer and cap; save round trip; Stats panel renders inside PanelFrame. Live on production builds of main and the change: produce one dispatch of each type via hooks and screenshot the Realm tab; open Stats mid-raid and confirm the scene stays mounted (raid continues).

**Sources.** idea: The Realm Ledger: settlements live while you're away, idea: Realm overview and the Steward advisor, OPEN-061, OPEN-088

#### G-24a — Garrisons hold settlements while you are away; off-screen sieges

*Wave 85.1 · M · feature*

**What it gives.** Post defenders to a settlement, and raids there resolve whether or not the player is present. A garrisoned Frozen Pass holds; a weak one is besieged: yield stops, the garrison is wounded, and a raven warns you. Riding out to relieve it turns the odds. Part a of the L item G-24.

**Scope.** A new 'post to garrison' villager action (only foundSettlement sets world today, empireSlice.ts:116) and world filtering wherever defenders are assumed at home: Defenders.tsx:173 and :479, OrderRadial.tsx:19, OrderStatus.tsx:21, giveDefenderOrder's count (defenderOrders.ts:36). On G-04's day rollover each settlement rolls an off-screen raid from G-15a pressure and allegiance (settlementRaid.ts:62, :76; today raids happen only when present, :44-90); a strength model is defined from scratch (raider count x KIND_HP/ATTACK_DMG by kind, scaled by pressure) and fed to G-07's resolver against the garrison's G-08 strength. Held: a dispatch. Besieged: yield paused (lastCollectedAt frozen; there are no per-settlement stores, so the loss is banked and paused yield), garrison wounded (a saved woundedUntilDay, since downed is runtime only), a raven dispatch (G-25). Relief: travelling there forces the live settlement raid; winning lifts the siege with bonus outcomes. Out of scope: losing the settlement (G-24b).

**Builds on.** src/game/settlementRaid.ts:8-19, :44-90; src/game/store/slices/empireSlice.ts:116, :131-156, :257-281; src/components/world/Defenders.tsx:173, :479; src/components/hud/OrderRadial.tsx:19; src/components/hud/OrderStatus.tsx:21; src/game/data/defenderOrders.ts:36; G-07 resolver; G-08 table; G-25 dispatches

**Depends on.** G-07 (wave 73), G-08 (wave 72), G-15a (wave 77.1), G-23 (wave 83), G-25 (wave 84), G-04 (wave 70.2)

**Risk.** Defenders.tsx assumes every defender is home; missed filters would render a garrison at home.

**Verification.** vitest: resolver outcomes by garrison size and pressure, deterministic per seed; besieged yields 0; relief clears it; filtered defender counts. Live on production builds of main and the change: post 2 defenders to Old Ruins (they leave home), force an off-screen raid via hook, read the dispatch and yield.

**Owner decision.** OD-05 (A): besieged first (yield paused, garrison wounded, raven warning).

**Sources.** OPEN-021, idea: The Realm Ledger: settlements live while you're away

#### G-24b — Settlements lost and retaken

*Wave 85.2 · M · feature*

**What it gives.** A besieged settlement left unrelieved for about two in-game days falls: it changes hands, its yield, caravans and desk stop, and it must be stormed back. Part b of G-24.

**Scope.** A siegeStartedDay on each settlement; on rollover, besieged for 2+ days becomes lost: an owner field flips to the raiding side (outlaw band or rival house), residents stay as the occupier's, caravan routes and the DialoguePanel deed/desk (DialoguePanel.tsx:284, :380) close, the garrison returns home wounded. A lost settlement shows on the travel map and in the Realm tab. Retake reuses G-16a's attacker runner at that destination against an occupier garrison scaled by the raid; victory restores ownership with a dispatch. Out of scope: AI rams at settlements.

**Builds on.** src/game/store/slices/empireSlice.ts:94-156; src/components/hud/DialoguePanel.tsx:284, :380; src/game/data/caravan.ts:72-80; G-16a runner; G-24a besieged state

**Depends on.** G-24a (wave 85.1), G-16a (wave 78.1)

**Risk.** A lost settlement must not break quests that assume it is owned (the founding chains and side quests).

**Verification.** vitest: besieged 2 days becomes lost; lost closes yield, caravans and desk; retake restores. Live on production builds of main and the change: besiege a settlement via hook, advance 2 days, travel there and win the retake via hooks.

**Owner decision.** OD-05 (A): if not relieved within about 2 in-game days the settlement changes hands and the retake reuses the hideout-storm encounter.

**Sources.** OPEN-021

#### G-26 — Settlement town plans

*Wave 86 · M · feature*

**What it gives.** Each settlement gets a town plan with plots for a granary, palisade and watchtower plus one site plot (an ore lift at Frozen Pass, a salvage yard at Old Ruins, a timber yard at Siege Camp). Each changes the site: goods instead of flat gold, a stronger garrison, earlier warnings, more housing.

**Scope.** Each settlement is a G-36 socket site with a 4-socket layout, rendered and solid at its destination as G-15b does. Asset check first: palisade and tower exist in the catalogue, but nothing reads as a granary, ore lift, salvage yard or timber yard; if site-plot models do not exist, the wave ships the three common plots and logs site plots as a follow-up. Yield routed by goods into the global inventory, storage-capped (empireSlice.ts:145-147 is gold-only; storage.ts:98-109). Palisade adds a garrison term in G-24a's resolver; watchtower lengthens warningLeadTime (G-04) and the siege dispatch lead; granary adds housing for G-23. Freeform building stays (OD-09). Plot positions checked against templateWalkableFootprint. Out of scope: per-world stores.

**Builds on.** G-36 sites; src/game/store/slices/empireSlice.ts:145-147; src/game/data/settlements.ts:97-119; src/game/storage.ts:98-109; src/game/data/caravan.ts:40; templateWalkableFootprint.ts; G-04 warningLeadTime

**Depends on.** G-36 (wave 67), G-15b (wave 77.2), G-24a (wave 85.1), G-23 (wave 83), G-25 (wave 84), G-04 (wave 70.2)

**Risk.** Plots must fit each claim's walkable cells and existing free builds.

**Verification.** vitest: layout validation per settlement; yield routing; garrison, lead-time and housing terms; save round trip. Live on production builds of main and the change: fill and build a plot at Frozen Pass via hooks, collect the yield (ore appears); screenshot the plot.

**Owner decision.** OD-09 (R): settlements stay free-build; town plans are additive.

**Sources.** idea: Settlement Town Plans: development and specialisation, OPEN-042

### Arc: The War of Two Houses

#### G-28a — New errand goal kinds: escort, reach, protect, capture, timed delivery

*Wave 87.1 · M · foundation*

**What it gives.** Errands stop being only fetch-and-kill: escort a traveller, reach a place, keep a villager alive through the next raid, bring back a prisoner, deliver before nightfall. Part a of the L item G-28.

**Scope.** Extend SideQuestGoal (cast/types.ts:76-82) with escort, reach, protect, capture (G-18a) and timed delivery, with counters in shared.ts bumpSideQuest. 'defend' already exists (types.ts:81, bumped by settlementRaid; settlements.ts:163, :245) and is not re-added. The dungeon captive (dungeonDirector.ts:22-49, CaptiveFigure in DungeonScene) is dungeon-only, so escort needs a new generic friendly follower component at destinations. One authored errand per new kind. Out of scope: the generator (G-28b).

**Builds on.** src/game/data/cast/types.ts:76-82; src/game/store/slices/shared.ts bumpSideQuest; src/game/directors/dungeonDirector.ts:22-49; src/game/data/quests/resolve.ts:12; G-18a capture

**Depends on.** G-18a (wave 80.1)

**Risk.** Escort nav at destinations.

**Verification.** vitest: each kind's progress events. Live on production builds of main and the change: accept and complete an escort errand via hooks.

**Sources.** idea: Procedural Errand Engine with new goal kinds, OPEN-044

#### G-28b — Errands from the state of the realm; calling hooks

*Wave 87.2 · M · feature*

**What it gives.** A generator reads the realm ('Old Ruins' granary is empty', 'a stronghold rises near the Pass', 'Frozen Pass is besieged') so every giver always has work that matters, and some errands appear only for the player's calling. Part b of G-28.

**Scope.** A seeded generator with save-stable ids (giver, template, day), since completedSideQuests is id-based, reading settlement plots (G-26), hideout strength (G-15a) and besieged or lost settlements (G-24a/b), merged in sideQuestsOf (resolve.ts:12, :36, :75). An optional `calling` field filtered in sideQuestsOf and a `calling` term on perk rows read where CALLING_FX applies (effects.ts:65; OPEN-045). One calling errand for each of 4 givers. Out of scope: stealth goals.

**Builds on.** src/game/data/quests/resolve.ts:12, :36-84; src/game/data/effects.ts:65-76; src/game/data/perks.ts; G-15a; G-24a/b; G-26

**Depends on.** G-28a (wave 87.1), G-15a (wave 77.1), G-24b (wave 85.2), G-26 (wave 86)

**Risk.** Id stability across loads and days.

**Verification.** vitest: generator determinism and id stability; calling filter; perk term in effects.test.ts. Live on production builds of main and the change: besiege a settlement via hook and see a generated relief errand at its giver.

**Sources.** idea: Procedural Errand Engine with new goal kinds, OPEN-045

#### G-29 — Chronicle Act II: the Bull's war

*Wave 88 · M · content*

**What it gives.** The chronicle no longer stops at 'Build the Grand Keep'. Act II ties the dragon omen, Cedric's capture and escape and the black dragon's siege to the new war: hold the keep against a raid on all fronts, breach a stronghold, relieve or retake a settlement, capture a nemesis captain. It branches by allegiance.

**Scope.** About 8 chronicle quests after paladins_keep (quests.ts:146-153; ranks.ts:63 gates Paladin on it). The set pieces are recurring random events (DragonOmen.tsx:208-219 rolls 40% nightly at tier 1+; dragonSieges count up, save.ts:133; Cedric's jailbreak rolls nightly), so Act II schedules scripted occurrences beside them through G-04's arbiter instead of suppressing or double-firing the loops; a save past paladins_keep enters Act II cleanly. Objectives use G-28a/b kinds and the G-16b, G-17a, G-24b milestones; allegiance picks the crown or Bull variant of two quests. Voice-bank lines where they fit, text otherwise. ChroniclePanel gains act headers. Out of scope: endings (G-34b).

**Builds on.** src/game/data/quests.ts:146-153; src/game/data/ranks.ts:63; src/components/world/DragonOmen.tsx:208-219; src/game/types/save.ts:133; src/game/cedricSiege.ts; src/components/world/BlackDragonSiege.tsx; src/components/hud/ChroniclePanel.tsx; G-04 arbiter

**Depends on.** G-28b (wave 87.2), G-17a (wave 79.1), G-16b (wave 78.2), G-24b (wave 85.2)

**Risk.** Scripted set pieces must not stack with a random roll the same night.

**Verification.** vitest: chain resolution for a fresh save and a past-paladins_keep save; branch selection; a scripted omen never coincides with a random one. Live on production builds of main and the change: load a finished-Act-I save and step the chain via hooks; screenshot the chronicle.

**Sources.** idea: The Chronicle, Acts II and III

#### G-30 — The War of Two Houses: a realm control map

*Wave 89 · M · feature*

**What it gives.** Each destination carries a Leo-versus-Cedric control value that drifts daily and moves with the player's deeds: errands, beaten raids, burned camps, breached strongholds, prisoners handed over, settlements held or lost. The travel map shades the front in house colours, and every shift says why.

**Scope.** A saved control table per destination (-100 to 100), mirrored in a 1 Hz snapshot like difficulty.ts. Daily drift from allegiance pressure (allegiance.ts:54-95), biased by the betrayal flags (storySlice.ts:59-68). Event deltas from G-07, G-16a/b, G-19 hand-overs, G-24a/b, caravans and errands, each with a reason written to G-25's dispatches. TravelPanel shades regions with HOUSE_COLORS (allegiance.ts:45-48). settlementRaiderKinds (settlementRaid.ts:76-85) and effectiveCaravanRisk (caravan.ts:54) read local control, falling back to the global scalar so existing saves and tests behave the same. Out of scope: prices (G-31), the battle (G-34a).

**Builds on.** src/game/data/allegiance.ts:45-48, :54-95; src/game/settlementRaid.ts:76-85; src/game/data/caravan.ts:54; src/game/store/slices/storySlice.ts:59-68, :80; src/components/hud/TravelPanel.tsx; src/components/hud/FactionTheme.tsx; src/game/difficulty.ts

**Depends on.** G-16b (wave 78.2), G-19 (wave 80.3), G-24b (wave 85.2), G-25 (wave 84)

**Risk.** Coexisting with the pledge and betrayal flags; drift must stay legible.

**Verification.** vitest: drift and deltas deterministic; scalar fallback unchanged; effect mapping; save round trip. Live on production builds of main and the change: burn a camp via hooks, advance a day, see the shade, the reason dispatch and a changed raider kind.

**Sources.** idea: The War of the Two Houses: a realm control map

#### G-31 — Regional markets and the settlement charter

*Wave 90 · M · feature*

**What it gives.** Each settlement gets a market with its own demand (ore cheap at Frozen Pass, war goods dear near a contested front, prices bent by who holds the region), so caravans become real trade. A settlement charter gives gold a late-game use.

**Scope.** A regional multiplier (base demand table x local control) composed with the existing marketPriceMultiplier (trade.ts:189) in pricing.ts. One resident per settlement runs a market through ShopPanel; guild vendor gates (guilds.ts:100-233) read control. Gold sink: a charter that unlocks an extra G-26 plot (mercenaries moved to G-16b). F-16's same-market floor property test is extended to every regional market; cross-market profit stays. Out of scope: per-item stock simulation.

**Builds on.** src/game/data/pricing.ts:21-49; src/game/data/trade.ts:~111, :189; src/game/store/slices/inventorySlice.ts:110-125; src/components/hud/ShopPanel.tsx:6, :76, :94; src/game/data/guilds.ts:100-233; G-26 plans; F-16 test

**Depends on.** G-30 (wave 89), G-26 (wave 86), F-16 (wave 64.5)

**Risk.** Inflation, bounded by the floor test and the charter's cost.

**Verification.** vitest: regional quotes by control; the floor holds in every market; the charter unlocks a plot. Live on production builds of main and the change: compare a quote at two settlements, flip control via hook, see the price move; buy a charter and see the plot.

**Owner decision.** OD-07 (R): the same-market floor from F-16 holds in every regional market; cross-market profit is intentional.

**Sources.** idea: Regional markets and gold sinks, idea: The War of the Two Houses: a realm control map

#### G-32a — The Rival Castle: a geometry probe, a breakable gate, and the siege

*Wave 91.1 · M · feature*

**What it gives.** The castle that is 'not one to besiege lightly. Yet.' can finally be besieged. Raise a siege camp, deploy your siege train and mercenary crews, and batter the overlaid gate and wall sections until they fall. A breach is a victory in its own right. Part a of the L/XL item G-32.

**Scope.** First a geometry probe of template-05 (a raycast grid over the one-mesh bake plus the walkable footprint) committed as data/rivalCastle.ts: whether the gate passage is open geometry, the wall runs, wall-walk heights, and the siege camp plot clear of Cedric's camp (world.ts:175 CEDRIC_WORLD). Breakable gate and wall sections are a G-36 site ('rivalCastle') of catalog gate/wall models placed only where the probe says the bake allows; while a section stands its footprint is removed from the walkable area, and a breach restores it. The probe also lists the bake objects (one per material) the gate and the wall runs are drawn in: a gate drawn in a material nothing else uses can itself be hidden at the breach, an honest opening. If the bake's gate is closed geometry, the gate section stands as an outer barbican and G-32b's ladders are the way in; the plan says this honestly rather than faking an opening. Siege train, crews and cannonball damage reuse G-16b at template-05. Registered with G-04's arbiter; victory on a breach with rewards and a G-30 control swing; the side follows OD-15. Out of scope: ladders and wall posts (G-32b), the storm (G-33a).

**Builds on.** src/game/data/worlds.ts:235-236; src/game/data/world.ts:175; src/game/templateGround.ts:99 raycastGroundY; templateWalkableFootprint.ts; G-36 sites; G-16b siege train; G-15b destination solids

**Depends on.** G-16b (wave 78.2), G-30 (wave 89), G-36 (wave 67), G-15b (wave 77.2)

**Risk.** Sections can look pasted on over the bake; GPU screenshots judge every placement. The probe may allow fewer sections than hoped.

**Verification.** vitest: probe data validates (sections on walkable cells, clear of Cedric's camp); section HP, ruin and walkable restore on breach. Live on production builds of main and the change: travel to template-05, raise the camp, deploy, fire via hooks until the breach; d3d11 screenshots of every section before and after.

**Owner decision.** Siege target (A): the Rival Castle is the war's climax with overlaid breakable sections where the bake allows, after a geometry probe. OD-15 (R): any allegiance may besiege. OD-01 (A), OD-04 (A).

**Sources.** idea: Take the Rival Castle: offensive siege warfare, owner: siege target (strongholds, then the castle)

#### G-32b — Ladders over the baked walls; crossbows on the wall-walk

*Wave 91.2 · M · feature*

**What it gives.** Where the bake's stone cannot break, you go over it: raise siege ladders against the baked walls and climb to the wall-walk, while the castle's crossbowmen shoot from their posts. Part b of G-32.

**Scope.** Player-side siege ladders placed against wall runs from the probe data: a ladder climb for the player (the existing climb is raider-only and home-only, climb.ts:62 'enemyAtHome') onto a wall-walk floor defined from the probe heights so the player stands on the baked walls. Ranged bandits (hitscan, engage.ts:33-37) on fixed wall posts, as in G-15b. Taking a section of wall-walk opens the courtyard approach for G-33a. Out of scope: enemy wall-walk AI beyond fixed posts.

**Builds on.** src/game/enemyAi/climb.ts:45-47, :62; src/game/playerPhysics/floor.ts; data/rivalCastle.ts (G-32a); src/game/enemyAi/engage.ts:33-37

**Depends on.** G-32a (wave 91.1)

**Risk.** Standing on a baked wall-walk needs a floor source that matches the mesh; the player must not float or fall through.

**Verification.** vitest: ladder placement only on probed wall runs; wall-walk floor heights. Live on production builds of main and the change: raise a ladder and climb via hooks, sample eye height on the wall-walk against the bake; screenshot.

**Owner decision.** Siege target (A): ladders over the baked walls.

**Sources.** idea: Take the Rival Castle: offensive siege warfare, owner: ladders over the baked walls

#### G-33a — Storm the courtyard and defeat the castellan

*Wave 92.1 · M · feature*

**What it gives.** After the breach or the climb, storm the courtyard against sallies that go for your engines, then face the castellan in his own fight. Part a of the L item G-33.

**Scope.** The courtyard phase runs on G-16a's attacker runner; sallies get new targeting that seeks deployed engines (waveDefense hostiles only chip plot HP). The castellan is a bespoke encounter component in the style of CedricSiege.tsx and BlackDragonSiege (bossEncounter.ts:18-31 only scales HP by tier), with phases and a reinforce point from a new bossEncounter row. Out of scope: holding the castle (G-33b).

**Builds on.** src/game/bossEncounter.ts:18-31; src/components/world/CedricSiege.tsx; G-16a runner; G-16b engines

**Depends on.** G-32b (wave 91.2)

**Risk.** Coexists with Cedric's camp and the jailed-Cedric figure at template-05.

**Verification.** vitest: sally target selection; castellan phase transitions. Live on production builds of main and the change: from a breached state, run the courtyard and castellan via hooks to victory.

**Owner decision.** OD-15 (R): crown-sworn take it for Leo, others for their own house.

**Sources.** idea: Take the Rival Castle: offensive siege warfare

#### G-33b — The Rival Castle as a prize settlement

*Wave 92.2 · M · feature*

**What it gives.** Victory makes the Rival Castle a holding: a fortress town that swings the control map and its region's raids. It can be garrisoned, planned, besieged and lost like any settlement. Part b of G-33.

**Scope.** foundSettlement (empireSlice.ts:94-120) requires a founding quest and a cost, so add a deed-sourced founding path. A holding entry for template-05 that can be garrisoned (G-24a), lost and retaken (G-24b), with a G-26 town plan including a garrison plot, and a large control swing. Cedric's camp becomes the outskirts, coexisting with the jailed-Cedric figure (CedricCamp.tsx:65-97). A defeat leaves the sections repairing over days. Out of scope: the castle changing hands outside OD-05's rules.

**Builds on.** src/game/store/slices/empireSlice.ts:94-120; src/game/data/settlements.ts:119, :370-371; src/components/world/CedricCamp.tsx:65-97; G-24a/b; G-26

**Depends on.** G-33a (wave 92.1), G-26 (wave 86), G-24b (wave 85.2)

**Risk.** A holding defined differently from quest-founded settlements must pass validate.ts.

**Verification.** vitest: capture adds the holding and swings control; validate.ts passes; defeat schedules repair. Live on production builds of main and the change: complete the castellan via hooks; the holding appears in the Realm tab with residents next visit.

**Owner decision.** OD-15 (R). OD-05 (A): the castle can be besieged and lost like any settlement.

**Sources.** idea: Take the Rival Castle: offensive siege warfare, idea: Five more settlements, each with a trade

#### G-34a — Chronicle Act III: the decisive battle

*Wave 93.1 · M · feature*

**What it gives.** When one house holds enough of the realm, the war comes to a decisive field battle: your garrisons and mercenaries against the enemy host and its champion. Part a of the XL item G-34.

**Scope.** Act III quests triggered by G-30 control thresholds plus Act II completion. A new field-battle core (waveDefense is plot-centric, waveDefense.ts:77) at King's Approach or the Tourney Grounds: allied fighters drawn from garrison rosters using G-24a's world-capable defenders, enemy waves streamed under a new enemy-count cap (raiders are enemy-store mobs, not lod.json agents), and a bespoke champion encounter (Leo's champion or Cedric's last stand) in G-33a's style. Registered with G-04's arbiter. Ends in a victory/defeat flag. Works for players who skipped the castle siege. Out of scope: endings (G-34b).

**Builds on.** src/game/data/allegiance.ts:54-95; src/game/waveDefense.ts:77; src/components/world/Defenders.tsx:116, :173; G-24a; G-33a encounter pattern; G-30

**Depends on.** G-29 (wave 88), G-30 (wave 89), G-24a (wave 85.1), G-33a (wave 92.1)

**Risk.** Battle scale against frame time; measure at the cap.

**Verification.** vitest: trigger thresholds; wave streaming under the cap; outcome flag. Live on production builds of main and the change: force the trigger and drive the battle via hooks; record frame time.

**Sources.** idea: The Chronicle, Acts II and III, idea: The War of the Two Houses: a realm control map

#### G-34b — Three endings, an epilogue, and NG+

*Wave 93.2 · M · content*

**What it gives.** The chronicle ends with the crown triumphant, the rebellion victorious, or the player's own house rising between them. An epilogue sums up the realm they built, and play continues in the changed realm with New Game+ offered. Part b of G-34.

**Scope.** Branch on allegiance band and control totals. Three ending flags change court presence (presence.ts), raider kinds and taxes without breaking existing court quests. Ending ceremonies use G-14b's non-rank ceremony variant with existing gesture clips and voice lines. An epilogue screen from stats (settlements, population, captains beaten, strongholds burned), a deed per ending, and the NG+ offer (ngPlus.ts:16-19). Out of scope: new voice, cinematics.

**Builds on.** src/game/data/cast/presence.ts; src/game/ngPlus.ts:16-19; src/game/store/slices/storySlice.ts:289-385; G-14b ceremony; src/components/hud/ChroniclePanel.tsx

**Depends on.** G-34a (wave 93.1), G-14b (wave 76.5)

**Risk.** Three branches triple the writing; flags must not break court quests.

**Verification.** vitest: branch selection; ending flag effects; epilogue stats; one deed per ending. Live on production builds of main and the change: force each branch via hooks and screenshot each epilogue; confirm free play resumes.

**Owner decision.** OD-16 (R): an ending plays a ceremony and epilogue that change the realm, then free play continues with NG+ offered.

**Sources.** idea: The Chronicle, Acts II and III

## Deferred, and why

Everything the survey found that this plan does not build. The next plan starts here.

- **G-35 + idea: Real horses: walk, trot, gallop, graze, and a true joust (OPEN-024)** — Visual depth with a procedural fallback, not a heavy hitter; horse clips are untested on the prop pivot code (OBJ via propRig vs the .glb Wildlife entries). Deferred with Festivals, which needs proven horse pivots anyway; F-03 fixes the visible team bug now and G-01 imports the clips.
- **OPEN-039 + idea: Five more settlements (River Landing, Tourney Grounds, Sister Keep, King's Approach)** — G-33b's Rival Castle holding and G-24b's lost and retaken settlements already exercise every realm system. River Landing needs the Wyeth dialogue clash resolved (DialoguePanel.tsx:284, :380 gate on npc.world) and three caravan routes; first settlement in the next plan.
- **OPEN-031 + idea: The War Band: a roster of companions** — COMPANION_ID is a hard-coded singleton across 7+ consumers and needs a save migration (XL). First arc of the next plan, built on G-10's bow and crossbow clips.
- **OPEN-038 + idea: The Deep Crypt: multi-level delving** — Needs a golden master of the crypt generator first; G-07's knock-out rules settle its penalty. Next plan.
- **idea: Field Command (squads and formations) + OPEN-014** — G-08 ships the rally order and tiered gear; squads sit on the Defenders.tsx FSM and need the reasoner-migration decision first, which has little visible gain alone.
- **OPEN-077 + idea: Ride the Road: real journeys and escorted caravans** — Needs a new scene quadrant and terrain strip; G-28a's escort and G-30's caravan risk are steps toward it.
- **OPEN-059 (drawbridge/jail/springboard rigs)** — G-18b uses an overlaid bars piece; animated hinges need GLB node inspection or rig-lab work.
- **OPEN-090 + idea: Save slots and scenario starts** — Follows F-08a/b; a route and schema change with migration into slot 1, less valuable than the gameplay loops.
- **OPEN-103 (licensed or commissioned music)** — No music exists in the extraction and nothing new can be made; OD-13 ratifies ambience-only and F-10b renames the slider.
- **GAP-asset-payload, OPEN-086, OPEN-010** — Load-time platform work; G-01 keeps voice on demand. Cache headers, meshopt and a service worker deserve their own measured plan; KTX2 stays blocked.
- **idea: Lord's Court: petitions and judgments in the great hall** — Value 4 and content-heavy (14+ authored petitions); stronger once G-19, G-24a/b and G-30 give judgments levers. First in line for the next plan.
- **idea: Living Voices + OPEN-032/OPEN-033** — Phase 2 needs an LLM product decision; phase 1 template barks are stronger once G-07 and G-21 produce memorable events.
- **idea: Realm Events Director (event content)** — G-04 builds the arbiter it needs; event content comes after raids, storms and sieges exist.
- **idea: Seasons and weather that bite + weather panel** — Longer seasons shift difficulty gates; better after G-20/G-21 give winter stakes.
- **idea: Festivals and the Royal Calendar** — Needs mounted knights and the 281-frame joust clip; pairs with the deferred horse gaits.
- **idea: Darkness matters: light, stealth and night operations** — Perception gating changes every fight; too risky beside the raid rework.
- **idea: Expeditions: send your people out** — G-24a garrisons and G-25 dispatches already put the roster to work off-screen; expeditions reuse both next plan.
- **idea: Renown and the endgame threat ladder** — Partly delivered by G-17a captains and G-15 strongholds; a formal tier-6+ ladder is tuned after Act III.
- **idea: Rival Lords: asynchronous homestead sieges** — XL; needs the offensive siege kit proven (G-16b, G-32a), an opt-in consent design and a sturdier store than the JSON-file DB.
- **idea: Arena and grounds records, with server leaderboards** — The one feature using the 'async features that read stored saves' allowance; an M item that competes with the owner's chosen arcs for slots. First async item in the next plan.
- **idea: Siege Engineering: ammunition, upgrades and engine crews** — Builds on G-16b's siege train and mercenary crews and G-32a's castle siege; tuned once sieges exist. F-11 leaves ammunition out.
- **idea: The dragon flies for real, and Cedric rides it** — Dragon clips untested on the rig; the rider seat waits on OPEN-002 (blocked).
- **G-11 burns (dragon breath on figures, anim_g_burnt)** — Dragon breath never touches a figure today (dragonfire.ts:68-92 only damages buildings); a breath-vs-figure hit test is a separate change.
- **G-21 socialize pairing** — Mutual reservation and facing between independently reasoning agents is the hard part with little gameplay; warmth and morale ship without it.
- **G-22 chapel and tinker idle; idea: Civic buildings (well, granary as a building)** — G-22 ships the tavern and infirmary; the chapel's dawn buff and the tinker idle are lower value, and a well or granary needs a consumer such as spoilage.
- **G-01 remaining mechanism sounds (cart and team wheel loops snd058/061/083, shutters snd024/025, drawbridge snd062, gusts snd085/088)** — Cheap but polish; G-01 ships snd060 and snd084 and G-18b the jail door. A small follow-up whenever a wave touches those files.
- **OPEN-023 (player-rotated keep)** — G-36's helper takes a rotation from the start, so the rotate-while-moving interaction is now unblocked and small; not a heavy hitter.
- **idea: Households and population growth (pairing and children)** — G-23 ships arrivals; children need a youth look the assets lack, and mixed-donor heads float (OPEN-102).
- **idea: The Guarded Treasury and castle traps; idea: Chrome Relics of the Kingdom** — Axe and tipping parts have no rig roles; chrome needs an environment map and a gem item, best with the Deep Crypt.
- **GAP-a11y** — A full accessibility pass is its own audit; F-10a fixes the hint and input-mode truth it would start from.
- **Value-2 survey items: GAP-session-secret, OPEN-027, OPEN-034, OPEN-043, OPEN-049, OPEN-052, OPEN-058, OPEN-062, OPEN-081, OPEN-082** — Low value or no consumer in this plan; OPEN-076 rides in G-02, OPEN-088 in G-25, OPEN-079 in F-06.
- **Value-3 ideas: Rank privileges, Personal arcs, Guild Masterworks, Horse breeding, Alchemy, Decor prosperity, Heralds, Mounted court and raiders, Pilot mode, Richard's voiced tips, Bat swarms** — Each is a self-contained add-on competing for slots the owner gave to the five arcs; horse and mounted ideas wait for horse gaits, voiced tips for help-system voice.
- **BUG-8779, OPEN-065, OPEN-066, OPEN-067, OPEN-068** — The latent terrain cluster stays parked; nothing stands on raised home ground and OPEN-065 was declined.
- **OPEN-001, OPEN-002, OPEN-003, OPEN-005 to OPEN-009, OPEN-011, OPEN-012** — BLOCKED_EXTERNAL: source files, rig roles or tooling absent from the extraction. OPEN-004 is NOT blocked and ships in G-01.

## Facts this plan rests on (verified 2026-10-31)

Checked in the code or on disk while this plan was made; each one changed what the plan could promise.

- **The original game's extraction holds far more than the remake imports.** The sibling repository
  `d:/CODING/THREEJS/knightskingdom/knightskingdom/resources/model_files/extracted` has 92 animation clips (15 imported:
  the "15-clip ceiling" in the docs and in code comments is wrong), 92 sounds (46 imported; snd060 Trebuchet Firing is
  there, so OPEN-004 is not blocked), 196 voiced challenge lines with transcripts (11 used), 150 voiced help lines, and
  `sound_map.csv`, which ties each sample to its object. The copy lists live in the gitignored
  `scripts/prepare-assets.mjs`, so G-01 moves them into a tracked manifest. No music exists anywhere in the extraction,
  and nothing new — models, textures, clips, voice — can be made.
- **A destination is one baked glTF mesh.** Every world file is one node and one mesh, with one primitive per material
  (35 to 82 per template; three.js loads each primitive as its own object, hence names like `mesh_0_47`). A part of a
  bake can be hidden, raycast or replaced on its own only if nothing else shares its material; nothing in a bake can
  break or move. Hence the siege breaches catalog-built strongholds first and overlays breakable sections on the Rival
  Castle (whose geometry is probed before that wave), and the hillside fix judges slopes from floor continuity unless a
  ground-only material can be raycast.
- **The keep is a singleton.** `KEEP_SOCKETS`, `damageKeepNear`, `ramCheck` and `damageKeepPart` all assume one
  `st.keep`, and a keep piece at 0 HP is deleted with a half refund (`store/slices/keepSlice.ts:149-158`). So ruins and
  repair land before any raider batters a wall, and a multi-site socket state is a foundation item of its own.
- **What stops a walker is decided in four places, from four lists** (player collision, the nav grid, line of sight,
  enemy movement). Only the merchant avoids the village huts and the trees, through `nav/wideSolids.ts`.
- **Defenders exist only at home** (`components/world/Defenders.tsx:116`, `:173`); **a downed villager, defender or Tam
  is made invisible** (`game/actorDowned.ts:28-33`); **dragonfire never damages a figure, and the ram never hits one** —
  knockdowns start from the finisher and from explosions.
- **`MAX_VILLAGERS = 6` is one cap across every world** (`data/villagers.ts:204`, checked against the whole roster at
  `store/slices/villagerSlice.ts:202`): founding all three settlements already blocks home arrivals.
- **The raid directors' state lives in React refs** (`components/combat/Enemies.tsx:118-122`), so leaving the game
  screen forgets a raid (BUG-8726).
- **The rig chart is generated and gitignored** (`public/assets/rigs/part_roles.json`): role fixes go in code
  (`src/lib/rigParts.ts`), never in the JSON.
- **A save sent as the tab closes is capped at 64 KiB** by whichever API sends it (`sendBeacon` and `fetch` keepalive
  share the quota), so a large signed-in save needs a local shadow copy reconciled at the next load.
- **Every world bake, prop and sound is local-only** (`public/assets/` is gitignored and regenerated by
  `npm run prepare-assets`), so CI never sees assets: a wave that needs a new asset ships its manifest change and code
  together, and its evidence pass runs on this machine.


## Appendix: what verification changed

The editor's log of every material change between the judged draft and this plan (verifier verdicts, the completeness critic, the owner's answers).

- **F-01, F-17** — Added F-17 (a knock-out mid-raid is paid as a win) and shipped it in F-01's PR 62.1, using a raidLost cell in F-01's director state. *(The G-07 verifier found that on main a knock-out clears the raid and the next tick pays the win (raidDirector.ts:65-82), which is a live exploit. Both bugs are in the same director bookkeeping, so they qualify as closely related bugs sharing one PR.)*
- **F-02, F-13** — F-13 (cart glue, OPEN-025) moved into F-02's PR 62.2. Removed F-13's false claim that walkers meet the live cart through nav. Swapped nearestOpenCell for nearestWalkable (grid.ts:613) and gave the solids list a per-world key. *(These are two closely related logged bugs in the same collide.ts loop, which frees a PR. Verifiers found the nav claim false and nearestOpenCell nonexistent. The world key is needed later for strongholds and the Rival Castle.)*
- **F-06, F-08b** — F-06 keeps the boundaries, error log, crash hooks, probe listener and the #177 hunt. Its recovery slot and the 'Restore' menu flow moved to F-08b, which shares one localStorage slot mechanism with the tab-close shadow copy. F-06 also deletes the dead 'commands' PanelId (OPEN-079). *(The critic called F-06 borderline L. The recovery snapshot belongs with save robustness. OD-17 and the critic both put OPEN-079 into housekeeping, and F-06 touches the panel dispatcher.)*
- **F-07** — The test step goes inside the existing required 'verify' job ('Typecheck & build', ci.yml:62). Removed the 'owner marks the check required' step and most of the quarantine risk. *(The verifier showed ruleset 19820810 already requires that check, and that no test reads assets or depends on Windows. OD-11 (R) settles the placement.)*
- **F-08a, F-08b** — F-08 split into F-08a (result type, Save & Quit dialog, retry chip with single-timer backoff) and F-08b (pagehide flush, a localStorage shadow copy reconciled at fetchSave, a beacon POST for saves under about 60 KiB, the recovery slot, and the OD-12 clock change). The keepalive fallback was dropped. *(The verifier showed fetch keepalive shares the same ~64 KiB cap as sendBeacon. The critic flagged the item as borderline L. The OD-12 change is only safe once a tab-close flush exists, so it moved to the second part.)*
- **F-09** — carriedKeepExtra now reaches buildSave through SaveLeaves (buildUndo is module state). Added a fix for the wrong persistence.ts:35 comment. The source was re-attributed to the brief's literal-version defect, since GAP-save-versioning is closed. The dead stabled/mounts store copies are deleted here per OD-17. *(Verifier corrections, the critic's coverage note, and OD-17 (R) (F-09 touches persistence.ts).)*
- **F-10a, F-10b** — F-10 split into F-10a (KeyG collision with a narrow migration, a conflict warning, hints that follow bindings and device via a new interactLabel signature, the touch toggle honouring inputMode) and F-10b (Escape on Options, Credits and Help only, plus the 'Ambience' relabel). Fixed the hook path to src/components/build/useBuildHotkeys.ts and added HelpStack.tsx:25's wrong 'hold E'. *(The critic said the item bundled about five defects; this keeps bug groups related. Verifier corrections. Stats Escape is left to G-25, which removes the Stats stack, to avoid throwaway work. OD-13 (R).)*
- **F-11** — Credit now comes from an explicit byPlayer argument: true from locomotion.ts:99 and performAction.ts:198, false from Emplacements.tsx:90, with villager-manned posts counting as automatic. Every charge pays full. *(The verifier showed aimYaw does not mean crewed: the automated turret passes it, and the player's interact does not. The owner's OD-04 (A) says player-placed charges pay full, which overrides the verifier's split-by-trigger suggestion for charges.)*
- **F-12** — The transcript check now normalises 0x92 quotes and whitespace, has one stutter exception (c1s04t2a), and uses a committed table as the source of truth. The audio id stays misnamed. *(The verifier showed an exact-match test would fail on day one, and that CI cannot read the sibling repo.)*
- **F-16** — New Ground Truth item: a same-market haggle floor with a property test over uncapped haggle, at wave 64.5. *(OD-07 (R) moves the floor into Ground Truth. The critic flagged a roughly 40-PR exploit window. The G-31 verifier showed there is no 'maximum haggle', so the floor is relative to the same market and the current haggle.)*
- **F-14** — The ticks stay in PlayerController while it is mounted and unfrozen. WorldTicker runs them only when the controller is frozen or unmounted, behind a one-owner-per-frame gate. px/pz come from the playerState leaf in build mode. *(The verifier cited worldTick.ts:6-13's before/after-targeting ordering constraint and the controller unmounting in build mode.)*
- **F-15** — Rescoped from a terrain-height classifier to floor continuity (dy against horizontal distance over recent frames). *(The verdict was wrong_premise: destination bakes are one merged mesh, so no terrain-only height exists to compare against.)*
- **F-18** — New Ground Truth item: count home villagers only against MAX_VILLAGERS and villagerRequirement. *(The G-23 verifier found that founding three settlements (9 residents) already blocks every home arrival and recruit, a live bug that G-19 and G-23 stand on.)*
- **G-01** — Kept as one PR, limited to the manifest, the imports, a new on-demand voice/SFX loader outside the eager preload, an audio play log, and the snd060/snd084 wiring. The extra-tracks work became a test only. Payload figures corrected (about 7.5 MB clips, about 1 MB SFX, about 50 MB voice loaded on demand). OPEN-054 stays open. The other mechanism sounds are deferred, and the jail door moved to G-18b. *(Verifier corrections: audio.ts preloads every SOUNDS entry, loadClip already ignores extra tracks, and there is no play log yet. The critic said G-01 read as L, and the PR budget needed trimming.)*
- **G-36** — New foundation item at wave 67: a SocketSite state with layouts, siteSocketWorld with rotation (absorbing fort.ts:133-142), the keep as site 'keep' with its save shape unchanged, an optional `sites` save field, generic damage and fill paths, and SiteAssembly. *(The owner's siege restructure (OD-18) asks for one multi-site socket model shared by strongholds, town plans and the Rival Castle. It also resolves the critic's keep-rotation hidden dependency (OPEN-023) and gives G-05 the keep-ruin save field.)*
- **G-05, G-02** — G-05 moved before G-02 (68 then 69). Its causes were corrected to ramCheck siege.ts:221, fireEngine blows.ts:206, the CedricSiege engines, and raider blows on keep parts. It adds a keep-part ruined state (on G-36), a baseType for repair, and the OD-01 breach semantics in owner_decision. *(The owner requires ruins and repair before any raider batters a wall. The critic confirmed the regression window (damageKeepPart deletes at a half refund) and the missing keep ruin field. The verifier found the listed causes wrong and that b.type gets overwritten.)*
- **G-02** — Reuses G-36's helper. Adds a new keep gatehouse open/shut state with a toggle, and ramCheck bursts it. Skips the hall socket. Owns the single raider fallback (gatehouse preferred, capped retargets). Folds in OPEN-076. Cited lines corrected. *(The verifier found no gatehouse state, the existing fort.ts footprints, and duplicated KEEP_INTERIOR collision. The critic flagged the duplicate fallback between G-02 and G-03, and OPEN-076 had no home.)*
- **G-03** — Now states that foot raiders already come by road. The ram gets a real path, and a raider-to-damageBuilding blow path covers player-built walls. Uses nearestWalkable, and the fallback is an extension of G-02's single function. *(Verifier corrections and the critic's duplicate issue.)*
- **G-04** — Away raids are notify-only, since raids already resolve while away. The arbiter generalises CedricSiege.tsx:204-211 and dragonAir.busy. Added one warningLeadTime(site) function and a new onDayRollover hook from DayNight.tsx:72 and sleep. *(Verifier corrections. The critic's duplicate warning mechanics are resolved by one function. G-15a, G-23 and G-24a needed the missing day-rollover hook.)*
- **G-06** — Theft is now uncapped and time-based. A new pathed escape to roadEntry despawns only at the map edge, a carry prop sits on the raider's rig, and a saved plunder ledger feeds G-16a. Added the G-04 dependency. *(OD-02 (A) HARSH supersedes the capped design. The verifier showed flee() is player-relative and despawns 44 m from the player. The critic listed the missing G-04 dependency.)*
- **G-08, G-07** — G-08 now ships before G-07 (72 then 73). It adds loadoutTier with tier stock, an exported MELEE_TIERS helper, a difficultyState snapshot, the rally point at the player's look point via a pure helper, and a neutral 1.0 courage multiplier that only G-21 drives. *(G-07's resolver reads G-08's pinned table, so G-08 must come first. Verifier corrections. The critic's three-courage-terms issue is resolved by a single multiplier.)*
- **G-07** — The resolver returns held, pressed or lost. A lost raid razes buildings with no refund, scaled by raid strength (never the foundation). Away raids are measured and then settled by the same resolver. The chronicle entry was replaced by a report panel that G-25 archives. It replaces F-17's interim fix. *(OD-02 (A) HARSH. The verifier found the win-payout bug and that no event chronicle exists.)*
- **G-09** — Kept as one PR. Adds a new subtitle overlay and a new player-to-NPC proximity check for collision barks, plus a new CedricCamp proximity trigger. Line ownership comes from the manifest, so c5s04 lines belong to G-14b. OPEN-101 dropped from sources. *(The verifier found collide.ts has no actor collision, that no subtitle system exists, and that OPEN-101 is unrelated. The critic flagged the G-09/G-14 duplicate line use.)*
- **G-10** — Hitscan release becomes a damage-timing delay for enemies and defenders, with projectile alignment for the player and caster only. spearthrow stays unused, the 7-joint limit is noted, loadouts are matched to sword_shield/halberd/bow, and OPEN-050 was dropped from sources. Kept as one PR. *(Verifier corrections. Size is ok per the verifier, and the PR budget needed it.)*
- **G-11** — Rescoped to finisher and explosion triggers, plus a new small ram-head contact test. The knocked state applies to enemies only, and villager/defender downed stays invisible. Burns deferred. *(Verdict needs_rescope: dragonfire never hits figures, the ram never hits figures, and downed actors are invisible by design.)*
- **G-12a, G-12b, G-13** — G-12 split into G-12a (runner, Challenge I via a presence override, saved progress, `requires` with a grandfather rule, Trials, deleting scheduledCourtNpcs per OD-17) and G-12b (Challenges II-III, with c2_wall and c3_cannon catalog entries and a generalised push check). G-13 is now Challenge IV only: a moving tower entity with its own hit test, crew at a scoped destination, and a scripted non-AI column. *(The critic said G-12 read as L and needed a grandfather rule. The verifiers found the court NPC single-instance issue, that c3_cannon is not buildable or pushable, that defenders are home-only, and that the tower needs its own hit test. Merging Challenge III into G-12b saved one PR.)*
- **G-14a, G-14b** — G-14 split. G-14a imports the c5 OBJs via the manifest, makes setBuild's cache return clones, and defines the plan in code with OWNER mapping. G-14b covers Challenge VI and a non-rank ceremony. The jail is one registered jail among Jail Cell and Jail Tower. *(Verdict needs_rescope: setBuild needs OBJ, the pieces are single bricks, the cache returns the same instances, and the ceremony is rank-keyed. OD-10 (R).)*
- **G-15a, G-15b** — G-15 split into G-15a (record, lazy growth on the day hook, pressure, POIs with a widened Poi type) and G-15b (camps, and strongholds built from castle-set pieces as G-36 sites, solid at destinations, with wall-post crossbowmen). Hideouts are outlaws hostile to every allegiance (new OD-20). *(The verifier rated G-15 undersized (no rollover hook, Cedric-only campGuards, NPC-shaped Poi, allegiance conflict). The owner's siege choice (OD-18) makes strongholds the first siege target.)*
- **G-16a, G-16b** — G-16 split into G-16a (a new attacker-side runner reused for retakes and the castle courtyard, new burn code, a plunder-ledger share) and G-16b (siege train, engines at the destination, sections breached through damageSitePart, mercenary crews moved here from G-31). *(Verdict needs_rescope: waveDefense is hold-the-plot, dragonfire works only on home buildings, and no plunder ledger existed. OD-18 places mercenaries and the first siege here. Mercenaries as engine crews give the gold sink an immediate use without allied melee AI.)*
- **G-17a, G-17b** — G-17 split. G-17a adds captains, per-instance identity (name, figure override, HP and damage), leader selection, and promotion on escape or G-07 outcomes. G-17b adds traits (firebrand via fireSpellBolt), trophies and a captains bestiary section. Capture moved to G-18b. *(The verifier rated it undersized (per-kind data, kind-keyed bestiary, no enemy archers). The critic noted capture does not exist until G-18.)*
- **G-18a, G-18b** — G-18 split. G-18a adds a new enemyAi bound-follow mode and delivery to any registered jail. G-18b adds an overlaid bars piece with snd063, prisoners in the cell interior, and captain capture. The hard G-14 dependency was dropped. *(Verdict needs_rescope: single-mesh cells, snd063 not imported, followLeader is not enemy AI, and Cedric's rendering is not reusable. The critic said G-18 should not hang on the optional campaign.)*
- **G-19** — Reform now uses a generalised recruit under F-18's home cap. The jailbreak is new logic. Ransom has its own capped table, and the OD-07 link was dropped. Added the G-03 and F-18 dependencies. *(Verifier corrections and the critic's note that the price floor is the wrong control for ransom.)*
- **G-20** — The pace effect goes through bb.tripSpeedMult. The courage term is dropped in favour of feeding morale. Hunger is persisted per villager, and the reasoner is the only consumer. *(The verifier showed the trip timer is skipped by AI workers, villagerStrike is flat by documented design, needs reset on load, and tier D already thinks.)*
- **G-21** — Uses the existing morale need plus a saved store aggregate. Cold means winter or the Frozen Pass. Courage applies only through G-08's multiplier, with a re-pin. Socialize pairing deferred to keep it one PR. *(Verifier corrections and the critic's courage and size issues.)*
- **G-22** — Trimmed to the tavern and infirmary, behind an asset check first. Villager effects sit at exterior anchors, and the infirmary halves DOWNED_RECOVER_MS at blows.ts. Chapel and tinker deferred. Added the G-01 dependency. *(The verifier rated it undersized with a weak asset premise and player-only pocket interiors. The critic listed the missing G-01 dependency.)*
- **G-23** — Builds on F-18's per-world fix and G-04's day hook. Yield already reads residents, so only the caravan cap is new. rosterSync stops spawning agents for unvisited worlds, portraits become snapshots, and the cap is uniform (new OD-21). Added the G-22 dependency. *(The verifier rated it undersized (global cap bug, no rollover hook, every villager has an agent). The critic flagged the graphics-tier gameplay coupling and the missing G-22 dependency.)*
- **G-25** — Moved before G-24 (wave 84). Stats is re-hosted in a PanelFrame with new PanelIds, and the dispatch log is new saved state. Takes Stats' Escape. OPEN-088 folded in. *(The verifier noted StatsStack is a full-screen layout and no event log exists. The ordering lets G-24's ravens write dispatches directly. The critic found OPEN-088 unassigned.)*
- **G-24a, G-24b** — G-24 split into G-24a (a post-to-garrison action, world filtering in Defenders/OrderRadial/OrderStatus/giveDefenderOrder, an off-screen strength model, a besieged state with saved wounds, relief) and G-24b (loss after about 2 in-game days, changing hands, retake via G-16a's runner). *(OD-05 (A) 'besieged, then lost' supersedes 'ownership never changes'. The verifier rated it undersized: no per-settlement stores, no strength number, home-only defenders, runtime-only downed state.)*
- **G-26** — Rebuilt on G-36 sites and G-15b's destination rendering, behind an asset check first (site plots may slip to a follow-up). Reads G-04's warningLeadTime. Added the G-25 and G-04 dependencies. *(The verifier rated it undersized for generalising the singleton keep, which G-36 now does. The critic flagged the duplicate warning mechanics and the missing dependency.)*
- **G-28a, G-28b** — G-28 split into goal kinds (no second 'defend', a new destination follower) and the realm-reading generator plus calling hooks. G-28b depends on G-26 and G-24b. *(The verifier found 'defend' already exists and the captive follower is dungeon-only. The critic said G-28 read as L and was missing the G-26 dependency.)*
- **G-29** — Act II schedules scripted set-piece occurrences through the arbiter beside the recurring random rolls instead of 'never firing twice'. The River Landing milestone was replaced by stronghold-breach and relief/retake milestones. *(The verifier showed the set pieces are recurring random events. G-27 is deferred.)*
- **G-30** — Kept as one PR, with a scalar fallback for settlementRaiderKinds and effectiveCaravanRisk. *(The verdict was holds (size ok); the fallback answers the verifier's hardest-part note on existing saves and tests.)*
- **G-31** — Rescoped to a regional multiplier composed with marketPriceMultiplier, settlement markets, and the charter sink. The haggle floor moved to F-16 and is extended per market. Mercenaries moved to G-16b. *(Verdict needs_rescope: no maximum haggle exists and a cross-market floor contradicts regional trade. OD-07 (R). The critic noted mercenaries had no consumer at wave 85.)*
- **G-32a, G-32b** — G-32 is now a geometry probe of template-05 followed by overlaid breakable sections only where the bake allows (honest barbican fallback), with the siege reusing G-16b (G-32a). G-32b adds player ladders over the baked walls with a probed wall-walk floor, plus wall posts. *(OD-18 (A) siege structure. Verdict needs_rescope: singleton keep model, immutable bake, hitscan rangers, home-only solids and climb.)*
- **G-33a, G-33b** — G-33 split into a bespoke castellan encounter with engine-targeting sallies on G-16a's runner, and a deed-sourced founding path for the prize settlement, which can be besieged and lost per OD-05. *(Verdict needs_rescope: bossEncounter is only a scaling table, waveDefense targets plots, and foundSettlement requires a quest and a cost.)*
- **G-34a, G-34b** — G-34 split into a new field-battle core with an enemy-count cap (not lod.json) and garrison allies via G-24a, then endings, epilogue, deeds and NG+. owner_decision fixed to 'OD-16 (R)'. *(The critic rated it XL and found the owner_decision text garbled. The verifier found waveDefense plot-centric, defenders home-only, and the wrong budget named.)*
- **G-35** — Deferred, paired with Festivals. *(The critic said it is polish with a fallback, and the honest splits needed the PR budget. The owner's brief asks for heavy hitters.)*
- **G-27** — Deferred (River Landing). *(It made room for the honest splits within about 60 PRs. G-33b and G-24b already exercise the realm systems, and the Wyeth dialogue clash (DialoguePanel.tsx:284, :380) and three caravan routes the verifier found make it bigger than planned.)*
- **OD-01, OD-02, OD-03, OD-04, OD-05, OD-06, OD-07, OD-08, OD-09, OD-10, OD-11, OD-12, OD-13, OD-14, OD-15, OD-16, OD-17, OD-18, OD-19, OD-20, OD-21** — Every decision is now listed with (A) or (R) and its answer as the recommendation. Added OD-18 (siege target), OD-19 (run mode), OD-20 (outlaw hideouts, R) and OD-21 (uniform population cap, R). OD-17 now also covers OPEN-079, and each item's owner_decision names the resolved answer. *(The task requires owner decisions to be stated as answered. Two new design calls surfaced by the verifier (G-15 allegiance conflict) and the critic (G-23 graphics-tier cap) are settled by recommendation so the owner can override them.)*
- **G-06, G-23, G-26, G-28b, G-22, G-19** — Filled the missing depends_on entries: G-04 to G-06, G-22 to G-23, G-25 and G-04 to G-26, G-26 to G-28b, G-01 to G-22, G-03 and F-18 to G-19. *(Critic issue on hidden dependencies, plus verifier notes.)*
- **deferred** — Added deferred rows for G-35, G-27, G-11 burns, G-21 socialize, G-22 chapel and tinker, G-01's remaining mechanism sounds, OPEN-023 player rotation, GAP-a11y, arena and grounds leaderboards, Siege Engineering, and grouped rows for the value-2 items and value-3 ideas. Removed rows now covered by items. *(Critic coverage issues: every unplanned survey item or idea now has a reason.)*
