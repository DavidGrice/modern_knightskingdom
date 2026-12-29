# The outlaws' captains

A captain leads every raid that an outlaw band sends at the homestead, under a name of their own. Raids of no band stay Gilbert's, Cedric's or the crown's.

**Who they are.** `src/game/data/captains.ts`: twenty for each band, each with a name, a face, a dress and a weapon, put together from the original's figures. A save knows a captain only by their place in that list, so **nobody in it ever changes places**; a new one goes last. After twenty the names come round again ("the Second"): that number, `ROUND`, is written down and not counted off the list.

**How they rise and fall.** `src/game/captains.ts` holds the rules, as functions that take the bands' saved rows and give new ones back; `src/game/captainWords.ts` holds all that is said of them and by them.
- Who beats the player, or gets away with goods, rises a rank. Who only gets away rises too, but not within five days (`RISES_AGAIN`) of the last time.
- Each of the five ranks brings a title, a fifth more health and a harder blow. The third and the fifth also bring one more man.
- One who falls, whoever strikes them down, costs the band a strength, and the next in the list takes over at the first rank.

**One rule tells what became of a captain.** When a raid is over (`src/game/directors/raidDirector.ts`), the captain who came with it (`raidPlan.captain`) either still leads the band and has got away, or does not and has fallen. So every way a raid can end is covered, and a new one needs nothing. A raid that is settled out of the player's sight (`raidSettle.ts`) never kills a captain, and is not lost while all who are left of it are on the run.

**In the fight** a captain is a foe of the kind `captain`, made somebody by `asCaptain` (`src/game/combat/captain.ts`): what they are called, look like and carry is in the foe's `who`, whose captain they are in `leads`. At a quarter of their health they run for the road. They are gone only at the end of it, or after a minute and a half, and not 44 m from the player as others are: whoever goes after them can catch up.

**Balance.** Four hundred days are counted in `src/game/captains.test.ts`: a player who catches one captain in five meets the two highest ranks in fewer than half of the raids. What a garrison can do against ranks one, three and five is in `src/game/garrisonBalance.test.ts`. Change a number, and run both.
