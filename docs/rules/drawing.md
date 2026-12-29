# How things are drawn

## Models
- Every `.glb` comes through `useModel` (`src/game/models.ts`), never through drei's `useGLTF`. Every OBJ comes through `src/lib/obj/load.ts`.
- Never "fix" a model file. What the converter got wrong is put right as a file loads, in a fixed order: for a `.glb` in `src/lib/modelLoader.ts`, for an OBJ in `finished` in `src/lib/obj/load.ts`. A new repair goes into both. What was wrong: [original-files.md](original-files.md).
- A loaded model is shared by everybody who shows it: clone it before you change it.
- One plastic for all bricks and people (`src/lib/plastic.ts`). Landscapes and trees have no shine (`src/lib/landscape.ts`; the table `ROCKS` there says how much of a hillside one picture of rock or snow covers). Gold and silver are `PolishedMaterial` (`src/lib/polish.ts`).
- Pictures the game knows by sight: `src/lib/modelPictures.ts`. Pictures cut out to a shape: `src/lib/cardCutout.ts`.
- The top of a brick takes the color of its sides (`src/lib/brickTops.ts`). Code that recolors a model's material sets `vertexColors = false` if the studs are to follow.

## Shaders and materials
- A change to three's shaders goes through `mendShader` (`src/lib/mendShader.ts`), which throws when it finds nothing to mend, so an update of three cannot quietly undo it. Older materials with a shader of their own (sky, grass, cloth, landscape, flames, polish) still use a plain `replace`, which says nothing: look at each of them after an update of three.
- A material with its own shader is a subclass with `onBeforeCompile` as a method: `Material.clone()` drops one set on an instance. If that method only calls a helper, give the class its own `customProgramCacheKey()`, or two minified programs can be taken for one.
- three r176: haze is mixed in after tone mapping; `vertexColors` without a `color` attribute draws black; `applyMatrix4` on a geometry does not turn attributes of your own.
- A material of your own on one of the original's props needs `side: DoubleSide`. Their triangles are wound the other way round, which the files' own two-sided materials hide.
- Two surfaces that lie almost in one, a few centimeters apart and seen from far away: give the one behind a `polygonOffset`.

## Fire, flags, shadows
- All flames are one `FlameMaterial` (`src/lib/flames.ts`). Never set `.emissive` on it: that crashes the drawing. A fire that goes from place to place is a carried one (`useFire('carried')`, `components/world/LabFlame.tsx`): the drawings of a standing one begin where its place says, so on somebody who runs they would follow each other too fast, too slowly or backward.
- Flags and banners wave by themselves (`src/lib/cloth.ts`). They are taken out of a model as it loads, once its colors are right, and become `Cloth` meshes with their own material and shadow. No component moves a flag.
- Shadows of a model: `castAndCatchShadows` (`src/lib/shadows.ts`). Flames cast none.

## The light round marked enemies
- `components/world/markOverlay.ts` draws it over the finished picture, after everything `PostProcessing.tsx` makes of that: first the marked figures flat into a mask, then the edge of the mask and a chevron over each head straight to the screen. It is no part of the scene, so walls, haze and night take nothing from it.
- It draws the figures the world shows, and builds none of its own. A foe's component hands its group in with `useFoeFigure`; what is held before the player's eyes, or stands before the camera, with `useCover` (`components/world/silhouettes.ts`), or the light shows through it.
- The colors are `markColours()` in `src/game/markedFoes.ts`, for the color-blind too. Whatever else shows a mark, such as a map, asks there.

## Light, sky, haze, grass
- `components/world/DayNight.tsx` alone lights the game, in every world. The hours of the day are the table `HOURS` in `src/game/env.ts` (`daylight()`); rooms and the Crypt are `ROOFED`. No scene brings a sun or a sky light of its own. Besides fires there are only a soft `glow` in each room (`src/game/data/interiors.ts`) and small lights on a few things, such as the workshop's table. Portraits have a canvas of their own and light themselves.
- A place that has both the open and what lies under it (a mine, a barrow) says how far under the ground the camera is: `worldEnv.under`, 0 to 1. `DayNight.tsx` lets the light and the haze of the day give way to the Crypt's by it. The place sets it in every frame and sets it back to 0 when it unmounts. `components/places/JewelDeeps.tsx` is the first; it also hides what nobody sees from where they are.
- Lamps cost something on every pixel, however far off they are. A place with many (torches, crystals) lets a few go to the nearest spots: `components/places/NearLights.tsx`. What is to look lit from farther off has it in its color.
- To check a color: a brick's lit side by clear day should be the palette's color times 0.85 to 1.
- The sky is `src/game/data/skies.ts`, its light `skyLight()`. How far one sees is `HAZE` and `hazeReach()` in `src/game/env.ts`. The haze belongs to `DayNight.tsx` alone.
- Hills and meadows are painted on the sky's four sides. Where a real plain goes on to the horizon, whatever is painted below that is hidden, and the painted hills come out of the haze the plain is lost in, the higher the higher one stands. Rain and mist hide all of them. (`Sky.tsx`, tested line by line in `Sky.test.ts`)
- The grass at home is one material, `GRASS` in `components/world/grass.ts` (seasons, and holes under dug waterways).

## Looking at it without a graphics card
Drawn in software, the sky breaks up when one looks at exactly 45 or 135 degrees, and circles break up seen from exactly above their middle. These are faults of that renderer, not of the game.
