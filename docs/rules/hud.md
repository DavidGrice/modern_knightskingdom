# What one sees while playing

General rules: [interface.md](interface.md). The map has a page of its own: [map.md](map.md).

- `components/hud/HUD.tsx` says **which** parts are there, `hud.css` **where** each stands (its comments explain the layers and the grid), the style how it looks. How it folds on small windows: `hud/folds.ts`.
- The kit's parts for it are in `ui/kit/readings.tsx`.
- The layers from below: what a finger looks round with 9, the readings 10, the list of the build view 12, what is said in the world 14, a window over the world 15 ([interface.md](interface.md)), the notices 16, the pause 18.
- Read the game with `useReading(read, every)` or `useRafPoll(every, look)`: one shared loop. A picture in the HUD, such as the portrait or the map, is drawn only when it changes.
- The rules behind it are free of React: `src/game/inPlay.ts` (`awake`, `afoot`, `inPlay`), `offers.ts` (claims, trials and a feast at home, held for 0.6 s), `hotkeys.ts` (`act(action)`, `canDo(action)`), `combat/readied.ts`; `hud/eventWords.ts` (what is cried out) and `hud/taskWords.ts` (what there is to do).
- **A prompt** is `{words, key, held, aside}`: the verb first, sentence case, "the" before the thing ("Chop the tree"). Names keep their capitals, and possessive names stand without "the" ("Richard's Cannon"). `aside` means it stands there all the while (dismount, leave) and so goes over the belt.
- What a finger is to press has to lie above `.touch-controls`. `fireEvent.click` does not notice when it doesn't, so `HUD.test.ts` compares the layers.
- **Sizes of phones** as browsers really show them, with their bars: 390x664 and 360x640 upright; 780x310, 750x340 and 667x331 sideways. Tablets: 1024x768 and 768x1024.
- Behind the large map all of it gives way but the news, in every size of window. With fingers it is opened by the round one.
- Nothing may shine through a number on a bar.
- Key X marks enemies on foot and is the wrecking tool in the build view. Free on foot: U, Y and Z (`SPARE` in `data/keybinds.ts`: an action newer than a player's saved keys takes one of them if its own is gone).
- **Playing with one's fingers.** There are three layouts (`src/game/touch/layouts.ts`), chosen in the options:
  - The way of a finger: `TouchControls.tsx` hears it, `game/touch/fingers.ts` gives it its part (stick, button, look, tap), `game/touchInput.ts` holds what it asks for, `fps/input/pads.ts` reads that once a frame, and `fps/fingers/guide.ts` makes of it what the player does. The guide never moves or strikes by itself: it pushes the stick, holds the button and turns the view, so that walls, stamina and blows are the same for everybody.
  - What the large button does is `mainDoes` (`fps/fingers/main.ts`), whom a blow is for `foeMeant` (`foes.ts`), and what a tap has met `tapped` (`tapped.ts`). That one keeps no list of things: it asks `findTarget` what somebody standing there would be offered. So a new thing to be used needs nothing for the fingers, as long as `consider` offers it.
  - What can be done all the while (`aside`) is never on the large button, or a blow into the air would send somebody home: the words themselves are pressed (`Prompt.tsx`).
  - No help turns the view against a finger that is turning it (`touchState.rested`).
  - The words that name a control (`{interact}`, `{attack}`) follow the layout (`touchLabel`), and are the words that stand on the buttons. The help and the list of controls tell each layout by itself.
  - Where no way is known (`goesByStick`: in the saddle, in a room, up on a wall, in the arena, at an engine) Tap to go has the stick and the large button.
- What a finger does in the middle of a fight is a `Slot` with `atOnce`: with the other thumb on the stick a browser makes no click.
- Tests: `@/testing/frames` (frames run when the test says so), `@/testing/session` (`HERO`, `game()`, `begin(changes)`), `@/testing/strings` (`stringsIn(file)`: every text in a source file, without its comments and imports).
