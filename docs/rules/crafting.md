# Weapons of one's own making

The rules of crafting are pure tables and functions in `src/game/crafting/`, without a window and without the store.

## What a weapon is

- A weapon is a `Design` (`designs.ts`): its kind, the drawing it was made by, its metal, its grip and its jewels. The four drawings are the rungs of the ladder that were there before (`MeleeTier`): plain, forged, crested, legendary. `standard(kind, plan)` is what the forge makes by a drawing when nobody asks for anything else.
- The tables: metals and grips in `materials.ts`, jewels and their cuts in `jewels.ts`, drawings in `designs.ts`. A metal leans, it is not better: each has something it is the best for.
- `numbersOf(design, { condition, rune })` (`numbers.ts`) turns all of it into the numbers a fight uses. Iron gives exactly what `data/melee.ts` always gave, rung by rung, because the raids are balanced against that.
- A loose jewel in the satchel is an item: `jewelItem(jewel)` is its id, for each of the four stones in each of the three cuts. The first of them come out of the Jewel Deeps ([own-places.md](own-places.md)).
- After any change to a table run `worth.test.ts`. It makes every weapon there can be, some 70,000, weighs each in seven kinds of fight (`worth.ts`), and holds that none is the best in all of them, that every metal, grip and jewel is the best for something, and that the best is worth about twice the plain one.
- Words come only from `words.ts`: `nameOf`, `describe` (every number in a sentence), `changes` (what another choice would do) and `edgeOf` (how sharp it is). No window writes a number of its own. Tell `describe` and `changes` how worn the weapon is and whether it is enchanted, or they speak of a sharp one without: `sharpAfter(from, to)` (`forge.ts`) is how sharp it will be when it is done.
- How it looks: `mouldOf(design)` gives the shape, and `loadMould({ mould, metal, grip })` (`src/lib/rig/moulds.ts`) makes the original's own part of other stuff, triangle by triangle: blade and guard of the metal, what the hand has hold of of the grip. There is one material of each for everybody (`src/lib/rig/finishes.ts`), never one per weapon. Iron with a plain grip is the original's own thing, untouched. In a hand it is `components/character/gear/Wrought.tsx`.
- `/bench` shows every mix, with its words and its worth (only while developing). `/bench?kind=halberd&plan=crested&metal=star&grip=oak&turn=0.8` opens it on one of them.

## Each thing is one of its own

- Every weapon, shield, helmet and chestplate there is, is a `Piece` (`pieces.ts`): a design with an id, how worn it is and who has it (`at`: the satchel, the Armory, Tam, or a villager's id). They are the store's `pieces`, and are saved. Tools, runes and goods are only counted.
- The counts are still there and are always right: `inventory`, `armory`, and what a villager or Tam is armed with and wears. Code that takes, gives, forges or hands out **by the count changes only the counts**, as ever. The store has one door, and `settled` stands in it: it brings the pieces to the counts in the same step, from a slice or from outside. A thing that leaves one place goes to where one is lacking; a better one forged of a plainer one stays the same piece; the plainest goes first, and of those alike the bluntest; and only then is one made, as the forge always makes it, or gone.
- Code that means **one certain piece** changes `pieces`, and the counts that go with it, in the same `set`. If it forgets the counts, they win.
- `inHand(pieces, kind)` is the one the player uses: the one they chose (`takeInHand(id)`, which marks it as `chosen` until somebody else has it), else the finest, then the one with more of one's own choice in it, then a sharp one before a blunt one, then the oldest. The chosen one is also the last to go of those that are counted as the same item. Whoever speaks of it says `inUse(key, state).name` (`data/wear.ts`), never the name of the item it is counted as. The store's `durability` of a sword, a halberd or a spear is the condition of that one, so `useTool('sword')` and `repairTool('sword')` mean it too.
- `pieces.test.ts` does thousands of things at random and holds after each that counts and pieces agree. `saveSchema.test.ts` brings thousands of old saves to the pieces and holds that nothing is lost.

## At the forge

- `forge.ts` says what is in a weapon (`stuffOf`), what it takes to make one out of another or of nothing and what is left over (`workOn`), and why a smith cannot do it (`whyNot`). `store/slices/forgeSlice.ts` does it: `forge(design, idOfOneToMakeOver)`, `meltDown(id)`, `takeInHand(id)` and `recut(jewel)`.
- Iron and wood for each drawing of a sword and a halberd, up to the crested ones, are what the forge has always asked for, all the rungs up to it together. Another metal costs as many bars of its own. A weapon that is made over takes only what is not in it yet; half of the metal that comes out of it is kept, every jewel is, and nothing of the grip is.
- Whoever has learned smithing knows the first three drawings. A royal one has to be won (`royal_sword` and so on), is not used up, and takes a smith of level 5.
- A new weapon and a finer drawing teach something. Another metal does not, or whoever changed it to and fro would soon be a master. Metal in the fire makes the edge sharp again; bluing, a new grip and a jewel do not.
- The craft attribute, which gives a double batch of other things, leaves a quarter of the new metal over here: with the half that comes back when a weapon is melted down, there is always some lost.
- After a change to any of these numbers `forge.test.ts` and `forgeSlice.test.ts` hold that nobody gets anything out of nothing: not by making weapons over, and not by melting them down again. What a shop asks for a weapon is never less than the merchant pays for the metal in it (`buyQuote`).
- **What a window has to say** of a weapon somebody is deciding on is all in `offerFor(from, to, smith)` (`forge.ts`): the drawings, metals, grips and jewels there are, how much of each they have, what it takes, what is left over, and why it cannot be made. The words about what it does come from `words.ts`.
- **The window** is `components/hud/forge/`: `ForgeWindow` with its three tabs, `useForging` (which weapon they have in mind, and what it is to be made of: `ForgeWindow` keeps it, so that it is still there after a look at another tab), `OnShow` (the weapon to be looked at from all sides) and `forge.css`. It opens where one uses a forge (`openStationMenu('forge')`). Somebody may look at any choice there, whether they have what it takes or not; only the button at the end asks for it.
- The crafting list (`data/recipes.ts`) has only the plain weapons, beside bars, armor and enchantments. Do not add a finer weapon there: whatever a recipe makes cheaper than the forge does could be melted down for a gain. `craft(id, times)` makes a thing several times over, and each time it may turn out a double batch.
- What a recipe makes of things from the shops alone must not sell for more than they cost, not even when every batch is a double one: so steel fetches no more than iron (`inventorySlice.test.ts` buys, makes and sells).

## Where the stuff comes from

- Iron is smelted from ore, and steel out of iron with a log for the fire; blued steel is steel with more logs. Gold is the gold in the purse.
- The merchant has silver and leather, and buys every bar. Outlaws carry leather at times, and the King's own knights, who come after whoever betrayed him, silver. Black iron is what Cedric's men and he himself have, and the black dragon has some of it. Star iron lies at the end of the Sealed Crypt and with the dragons. (`LOOT_TABLES`, `BOSS_VICTORY_REWARD`, `dungeonDirector.ts`, `markCedricDefeated`.)
- The royal drawings are won: one each time Cedric or a dragon is beaten, the first on that one's list (`drawings.ts`) that the player lacks (`winDrawing(boss)`). Whoever has all five gets none.
- Loot is rolled as an enemy comes into being. A new row in a table therefore moves every later roll of the same dice: `hideouts.golden.test.ts` then shows other numbers with the same odds.

## In a fight

- The player fights with the piece in hand. `numbersInHand(slot)` (`game/combat/readied.ts`) is what it does, with its wear and the rune in it, and null for bare fists. The harm, the reach, the stamina, the pace (`cooldownOf`) and how fast it goes blunt (`useTool(kind, times)`) all come from there. No weapon of the player's is read straight from `data/melee.ts` or `data/ranged.ts` any more; only bare fists still take a sword's reach, pace and stamina from there.
- What a blow or a shot does besides its harm is one function for both, `bite` (`game/combat/bite.ts`): more to a skeleton, a share of it through a shield, fire and frost. `refresh` gives health back, once for a swing however many it lands on. A bolt and an arrow carry the numbers of the weapon they were loosed from.
- Fire (`afire`) and frost (`chilled`) are on the foe, and `smart` runs them down at the start of his own frame (`enemyAi/step.ts`). Fire gives its harm out evenly over three seconds; another blow adds to it. Whom it ends counts as felled by whatever lit it. It does not end Cedric before his last fight: it goes out where he breaks off. What it takes is no blow: `burnt` says how much it was, for code that asks whether somebody was struck. Frost makes his whole frame shorter, so his feet, his aim and his next blow are all slower by the same, and his figure moves as slowly (`animator.pace`). Neither touches Storm: her duel is to first blood.
- `components/combat/Smitten.tsx` shows both: the original's flames about his body, ice round his feet.
- `playerHolds()` (`game/inHand.ts`) says which piece the hands show (`design`), and the knight at the front door shows it too. Guards, Tam and foes hold and fight by a kind and a tier, as ever.
