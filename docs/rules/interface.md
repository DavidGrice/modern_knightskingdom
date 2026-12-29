# The interface

## Three layers
- The **kit** (`src/components/ui/kit/`) places and sizes things.
- A **style** (`src/skins/<id>/`) paints them. It never moves or sizes anything, except through the kit's own measures (`--pad-page`, `--btn-h` and so on). The few exceptions are the list `LEAVE` in `skins.test.ts`.
- A **screen** is put together from the kit's parts and has no colors of its own.

`skins.test.ts` and `kit.test.ts` hold all three to this. (Of a screen they look only at the `.tsx`, not at its stylesheet.)

Windows that are not made of the kit yet still break the rules below. You can tell them by their code: they stand in a `PanelFrame` or a `PopupFrame`, or take nothing from `ui/kit` (the travel map, the build view's bar, the minimap). Bring such a window into the kit rather than copy from it.

## Screens
- No emoji: the marks are in `src/lib/marks.ts` and drawn by `ui/icons/Icon`. No `title=` tooltips. No `confirm` or `alert`: use `ask({...})`.
- Words the player reads are plain sentences in American English, in sentence case, without long dashes (the credits stay word for word). "Vigour" is the game's own name for the stat and stays. Comments and names in the code may say "colour".
- Every setting needs its option; `options.test.ts` fails when one is left out.
- A window's tabs keep to one row: letters, room, marks and at last the words give way.
- Measure a new screen in all eight styles and on five sizes of window for words that stick out, before you look at pictures of it.

## Parts and styles
- A new part of the kit goes into the gallery too (`Gallery.tsx`). On the development server: `/kit?style=brick`.
- A new style is a row in `skins/rows.ts`, a line in `skins/load.ts`, and a folder with `index.ts`, `cover.ts`, `skin.css` and its ornaments as `.svg`. Its CSS and typefaces load only when it is worn, or shown on the shelf of styles in the options. Any style can be looked at with `?style=<id>`; a player can choose only the rows with `open: true`. As long as there are old windows, an open style must also be in `LANES` (`components/ui/UiTheme.tsx`) and in `styles/kk-lanes.css`.
- What is worn: `skins/worn.ts` (`useWorn`, `wear`). A style is loaded in an effect, never while something renders.

## CSS
- The layers are `reset, old, kit, screen, skin, contrast` (`src/styles/layers.css`, imported first). The older stylesheets sit in `old` until their windows are made of the kit. Do not write `@import ... layer(x)`: Next compiled it wrongly when it was tried.
- Sizes are in rem, so that the player's size of words holds everywhere. New things fold by container queries (`sheet`, `top`, `screen`) or, in the HUD and at the front door, by `hud/folds.ts` and `skins/view.ts`, which measure in rem. Never fold by pixels.
- Stronger contrast is `skins/contrast.css`. A new part of the kit, and every class that a style paints, has to be covered there at 7 to 1; the tests say so.
- The interface needs a browser from 2024 on (nesting, container queries, `round()`).

## Tests
A test on a real page starts with `// @vitest-environment happy-dom` and imports `@/testing/page` first, then `@testing-library/react`. For styles there is `@/testing/css`, for painting `@/testing/pen`.
