# The front door, making a knight, pause

General rules: [interface.md](interface.md).

- The front door is `components/door/`. `FrontDoor` keeps the style's cover and the knight; the game's name is `Masthead` in the same file, put up by the screens that want it. `useDoorShape` folds it (wide, tall, low).
- It has three ways to stand (`Stands` in `src/skins/view.ts`): `menu`, `window` (a sheet beside the knight) and `stage` (making a knight: larger, on a turntable). Which screen uses which: `AT_THE_DOOR` in `App.tsx`. Where a window leaves no room beside it, nobody is drawn at all.
- A screen says who stands there with `useKnightAtTheDoor(knight)` (`components/door/knight.ts`).
- Choosing faces, prints and colors: `components/character/looks/`. The names and sets of colors: `src/game/data/colours.ts`.
- The road through the ranks: `nextRank(total, quests, captures)` in `src/game/data/ranks.ts`.
- What is opened out of the game (the options, the deeds, the help) lies over it: `App.tsx` keeps `GameScreen` mounted as long as the game is on the stack, and hands it `covered`. Covered, the game is paused, out of sight and out of reach (`inert`), and hears no key; it goes on as it was left. So whatever a setting changes must take hold while the world stands: nothing is made anew after the options.
- Pause, "not saved" and "the world has faltered" are in `components/stacks/pause/`. A dark veil lies over the world behind them, the same in every style. The app's own error pages: `src/app/error.tsx` and `global-error.tsx`. Next's development overlay covers these, so look at them in a production build.
- A gamepad finds what it can press by the class names `pause-overlay`, `game-window` and `talk` (`components/fps/GamepadMenuController.tsx`). A card or window without one of them cannot be used with a pad.
- At the front door a gamepad goes along every button, switch and slider of the screen that is up (`components/fps/DoorPads.tsx`), and goes back by the way that `useStackEscape` was given: a screen that calls it needs nothing else. It begins at the button of `kind="main"`. Which pad is meant says `padInHand()`; never read `navigator.getGamepads()` yourself.
- Tests of whole screens: `create.test.ts`, `deeds.test.ts`, `pause.test.ts`, `App.test.ts` for the whole app without the game's screen, and `App.game.test.ts` for what lies over the game.
