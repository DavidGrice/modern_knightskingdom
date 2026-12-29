# The outlaws' captains

A captain leads every raid that an outlaw band sends at the homestead, under a name of their own. Raids of no band stay Gilbert's, Cedric's or the crown's.

**Who they are.** `src/game/data/captains.ts`: twenty for each band, each with a name, a face, a dress, a weapon and a way to fight, put together from the original's figures. A save knows a captain only by their place in that list, so **nobody in it ever changes places**; a new one goes last. After twenty the names come round again ("the Second"): that number, `ROUND`, is written down and not counted off the list.

**How they rise and fall.** `src/game/captains.ts` holds the rules, as functions that take the bands' saved rows and give new ones back; `src/game/captainWords.ts` holds all that is said of them and by them.
- Who beats the player, or gets away with goods, rises a rank. That goes for a captain in their own camp too, if the player is struck down while they are in the fight. Who only gets away rises too, but not within five days (`RISES_AGAIN`) of the last time.
- Each of the five ranks brings a title, a fifth more health and a harder blow. The third and the fifth also bring one more man.
- Who has only come to defend their camp does not rise, but the player has met them (`deed: 'defended'`), and they say so on their next raid.
- Who strikes the player down or wins a raid has his shield from then on (`tookShield` in the band's row) and rides to every raid, until they fall. The two horses are the saddled ones that are no house's.
- One who falls, whoever strikes them down, or is taken prisoner ([prisoners.md](prisoners.md)), costs the band a strength, and the next in the list takes over at the first rank. A weapon of the sort they had goes to the Armory, the finer the higher they had risen (`weaponLeft`).

**What the player is told of them** follows from the band's row, and nothing more is saved for it: the line on the travel map, the pages in the Collection Book, and `captainsKnownIn` for a map (the name, where the camp is, and whether the player has met them or only heard of them). Nobody is named before the player has met them or found their camp. Only a robber on the open road may drop a name earlier.

**One rule tells what became of a captain.** When a raid is over (`src/game/directors/raidDirector.ts`), the captain who came with it (`raidPlan.captain`) either still leads the band and has got away, or does not and has fallen. So every way a raid can end is covered, and a new one needs nothing. A raid that is settled out of the player's sight (`raidSettle.ts`) never kills a captain, and is not lost while all who are left of it are on the run.

**How they fight** is asked of the one who fights and not of their kind: `wayOf` (`src/game/combat/ways.ts`) answers for a shieldbearer, a caster and a captain alike. Behind a shield, a blow from the front hardly gets through; with spells, from afar; a coward runs at half of their health, and faster. The rest just strike. Do not ask for a kind where a way is meant.

**In their own camp** the captain is the last man of the last wave (`src/game/hideoutAssault.ts`), one of as many as ever, on foot, and does not run. A captain who falls there costs the band no strength: at none, the camp would be gone in the middle of the storm. For the rest of that day nobody takes their place there (`captainAtCamp`). Otherwise a player who came and went could cut down one after the other, and carry a weapon home from each.

**In the fight** a captain is a foe of the kind `captain`, made somebody by `asCaptain` (`src/game/combat/captain.ts`): what they are called, look like and carry is in the foe's `who`, whose captain they are in `leads`. At a quarter of their health they run for the road. They are gone only at the end of it, or after a minute and a half, and not 44 m from the player as others are. A rider and a coward run faster than the player walks, and slower than he runs (`fleesAt`): whoever goes after them can catch up.

**Balance.** Four hundred days are counted in `src/game/captains.test.ts`: a player who catches one captain in five meets the two highest ranks in fewer than half of the raids. What a garrison can do against ranks one, three and five is in `src/game/garrisonBalance.test.ts`. Change a number, and run both.
