# The interface

## Three layers
- The **kit** (`src/components/ui/kit/`) places and sizes things.
- A **style** (`src/skins/<id>/`) paints them. It never moves or sizes anything, except through the kit's own measures (`--pad-page`, `--btn-h` and so on). The few exceptions are the list `LEAVE` in `skins.test.ts`.
- A **screen** is put together from the kit's parts and has no colors of its own.

`skins.test.ts` and `kit.test.ts` hold all three to this. (Of a screen they look only at the `.tsx`, not at its stylesheet.)

Only the buttons of a touch screen are not made of the kit yet (`TouchControls`, `styles/kk-touch-controls.css`). Bring such a thing into the kit rather than copy from it.

## Windows over the world
- A window that one opens while playing stands in a `GameWindow` (`components/hud/GameWindow.tsx`): a title, its tabs, its page, and at its foot the row of windows that belong together (`WINDOWS`: a new one is a row there). The frame knows nothing of what is in it. Every window uses it but a talk.
- There is no veil: the world goes on behind it. It takes the keyboard's focus as it opens and gives it back as it closes, and it is shut by its button, its own key or Escape. A window that has something to let go of first, such as a plate in the hand, says so with `useLetGo`: then Escape and a gamepad's B do that, and close the window the next time.
- Its place is in `window.css`. On a computer it leaves the notices their column at the right; in a small window (`small`, by `hud/folds.ts`) it covers nearly everything. Measure what is inside it by the containers `sheet` and `screen`, not by the browser's window. Only where something is to stand in quite another place in a small window does its code ask `useSmall()`.
- A window that shows a thing all the while, and beside it what one can choose or read about it, takes the class `game-still` and lays its page out as `game-two` with a `game-side`: the thing stands still and the side scrolls. Where the window is higher than wide, the side is below. If more may be said beneath the thing than there is room for, that scrolls in a box of its own, with `role="group"`, a name and `tabIndex={0}`: so a keyboard and a gamepad stop at it and can read it to its end.
- A talk stands in a `TalkFrame` (`components/hud/talk/TalkFrame.tsx`), on the road, at court and with Cedric: who speaks, their words, and answers that have numbers. It stands low, so that one sees whom one talks to. What there is to talk about with somebody is a row of `courtTopics` (`talk/topics.ts`): a topic does something at once, or leads to a page with its words and what one can say to that. What reaches far, such as an oath, always has such a page.
- The view from above has its list and what is in hand in `components/hud/build/`. Whatever can be done there has a key and a button, and both go by `buildActs` (`src/game/buildActs.ts`). A tool that draws a patch over the ground is a page of the list, and only a button there does what it would do.
- Where the side has many of a kind to choose from (goods, recipes, quests, people), the one that is chosen stands in a `Shown` (`components/hud/shared/Shown.tsx`): its picture, its name, its words, which scroll, and what is to be done with it. A choice there only shows a thing; what uses it up, makes it or cannot be taken back is a button of its own beneath it, or asks first.
- Every good has a mark (`mark` in `src/game/data/items.ts`), and what it is for is said in one place (`src/game/data/goodsUses.ts`).
- A thing of the game that is to be seen in a window (a weapon, a face) stands in a `View` (`components/hud/shared/View.tsx`): a small canvas of its own with the light of the style that is worn, which draws only when what is in it asks for it. Whatever turns by itself in it stands still for whoever wants less motion (`calm()`).
- A window that shows one thing and nothing else, such as the large map, is `filled`: the thing goes right up to the frame, the title is only read out, and the button to close it lies over the thing. How far a style's frame reaches in is its measure `--pad-frame`.
- A gamepad finds its buttons, and each choice of a `Seg`, by the class `game-window`. Do not give a new window the class `game-panel`: the older stylesheets paint that one.

## Screens
- No emoji: the marks are in `src/lib/marks.ts` and drawn by `ui/icons/Icon`. No `title=` tooltips. No `confirm` or `alert`: use `ask({...})`.
- Words the player reads are plain sentences in American English, in sentence case, without long dashes (the credits stay word for word). "Vigour" is the game's own name for the stat and stays. Comments and names in the code may say "colour".
- The same holds for everything said outside of the windows: notices, prompts, errands, descriptions. Say what happened or what to do, in words a child of ten knows, and only what is true in every case in which it is said. The apostrophe is the straight one. `game/plainWords.test.ts` keeps long dashes and curled apostrophes out of `src/game`, `src/ai` and the parts of `src/components` that are no windows; `hud/words.test.ts` does so for what is made of the kit.
- An errand's words begin with the deed that counts ("Mine 20 stone", not "Bring 20 stone": what lies in the stores already does not count), and say how many. The same test holds them to it.
- Names and numbers in a sentence: `src/lib/words.ts` (`aName`, `theName`, `capital`, `counted`, `listed`, `inSentence`), and for goods `amountOf` (`data/items.ts`: "8 Wood Logs", "5 Stone", "60 gold") and `missingText` (`game/repair.ts`).
- A notice stays for as long as it takes to read it (`noticeTime`), up to 9 seconds.
- Every setting needs its option; `options.test.ts` fails when one is left out.
- A window's tabs keep to one row: letters, room, marks and at last the words give way.
- Measure a new screen in all eight styles and on five sizes of window for words that stick out, before you look at pictures of it.

## Parts and styles
- A new part of the kit goes into the gallery too (`Gallery.tsx`). On the development server: `/kit?style=brick`.
- A new style is a row in `skins/rows.ts`, a line in `skins/load.ts`, and a folder with `index.ts`, `cover.ts`, `skin.css` and its ornaments as `.svg`. Its CSS and typefaces load only when it is worn, or shown on the shelf of styles in the options. Any style can be looked at with `?style=<id>`; a player can choose only the rows with `open: true`. As long as there are old windows, an open style must also be in `LANES` (`components/ui/UiTheme.tsx`) and in `styles/kk-lanes.css`.
- A style also paints with a brush, on canvases: `cover` (the front door) and `stones` (the mosaics; `stones.ts` in its folder: seven colors, the bed, a rim, one stone and an empty place). `skins/paint.ts` has the strokes they share. `skins/stones.test.ts` holds that the seven can be told apart and that a stone looks the same every time.
- What is worn: `skins/worn.ts` (`useWorn`, `wear`). A style is loaded in an effect, never while something renders.

## CSS
- The layers are `reset, old, kit, screen, skin, contrast` (`src/styles/layers.css`, imported first). The older stylesheets sit in `old` until their windows are made of the kit. Do not write `@import ... layer(x)`: Next compiled it wrongly when it was tried.
- Sizes are in rem, so that the player's size of words holds everywhere. New things fold by container queries (`sheet`, `top`, `screen`) or, in the HUD and at the front door, by `hud/folds.ts` and `skins/view.ts`, which measure in rem. Never fold by pixels.
- Stronger contrast is `skins/contrast.css`. A new part of the kit, and every class that a style paints, has to be covered there at 7 to 1; the tests say so.
- The interface needs a browser from 2024 on (nesting, container queries, `round()`).

## Tests
A test on a real page starts with `// @vitest-environment happy-dom` and imports `@/testing/page` first, then `@testing-library/react`. For styles there is `@/testing/css`, for painting `@/testing/pen`.
