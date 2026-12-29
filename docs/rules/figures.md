# Figures and what they hold

- A figure is `useRig(look)` (`components/character/useRig.ts`), a portrait's head `useHead(rig)`. All figures are equally tall, so there is no height to give. Joints, sizes and grips are the original's, measured from its files (`src/lib/rig/figures.ts`, `figures.generated.json`).
- A look is a `FigureLook`. A color left out is the figure's own from the original. The original's people always wear `originalLook(name, figure)` (`src/game/data/minifigs.ts`); the player's `CharacterConfig` names every color. Kinds this game invented (royal guards, casters, shieldbearers, siege crews) keep colors of their own.
- A look can be of plain cloth: `shirtColor` leaves out what is printed on the body, `headgearColor` dyes the hat, the hood or the veil (never the face), and `bareHead` takes off every part of a head that has no face on it. Try a new pair of head and color in a picture first: straw close to a face's yellow is lost, and gray wool looks like iron.
- Villagers wear plain cloth, straw, wool and linen, told by their id and name (`folkLook` in `src/game/data/villagerLooks.ts`). It is not saved. What the player has changed is (`Villager.look`), and `villagerConfig` lays it over. A new name of a woman goes into `NAMES_OF_WOMEN` too: a test looks through the names.
- To keep something by a look, a figure or a picture, use `lookKey(look)` (`src/lib/rig/assemble.ts`). TypeScript asks for every new field of `FigureLook` there.
- What is held: `Armed`, `InRightHand`, `InLeftHand` and `Crest` in `components/character/gear/held.tsx`; helmets and plates in `gear/armor.tsx`. Which part of the original each weapon is: `src/lib/rig/moulds.ts`; of which metal and with what grip it was made: [crafting.md](crafting.md).
- What the player has in hand is `playerHolds()` (`src/game/inHand.ts`), the same in first and in third person.
- First person: `components/fps/Viewmodel.tsx` and `handsInView.ts`. The hands are drawn in a slice of depth of their own, so nothing sinks into a wall.
- Animations are the original's clips at 15 pictures a second. Turns are `[bearing, pitch, roll]`: a bearing above 0 turns the front to the figure's right, a pitch above 0 raises the front, a roll above 0 leans to the figure's right. The animator writes every joint on every frame; `release()` lets go.
- A figure keeps its step when its look changes (`MinifigAnimator.takeOver`). The name is no part of a look.
- A figure's face is on its model's +z side. `figureTurn(yaw)` turns a look into the model's turn.
- Tests stand figures up with `src/testing/figure.ts` (`standFigure`, `standFoe`, `bareRig`).
