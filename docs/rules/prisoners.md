# Prisoners

Once a finished jail stands at home, a raider whom the player beats need not die: he can be bound, led to it and locked up. The rules are in `src/game/prisoners/rules.ts`: whom one can bind (`BINDABLE`), which jails there are and how many each holds (`jail` in its row of the catalog), names and looks. What is saved is one row for each, `Prisoner` in `src/game/types/world.ts`, and only `store/slices/prisonerSlice.ts` changes it. The one whose `jail` is null is the one the player leads; there is never more than one.

**Beaten** (`src/game/combat/beaten.ts`). The last blow of the player's own hand, by blade or shot, leaves a raider at home lying on the ground for six seconds. Then he gets up and runs. `resolveEnemyKill` asks `livesOn` before it settles anything, so no other place has to know of it.
- Only one at a time, and nobody while the player leads somebody, or a fight would stop at every man.
- An ordinary raider only while a jail has room. A captain always, for one meets few of them.
- It is no state of its own but a knockdown that lasts (`knock.lies`). Ask `isBeaten`, and `stillStands` for whoever is still somebody to fight. The garrison, the villagers, Tam and the engines leave him alone, and whatever hits him by accident does not end him. The player's next blow does, but a blade goes for whoever still stands within its reach first. A raid whose last men lie beaten is not lost behind the player's back.
- Whoever gets up again runs straight for the road, wherever he was going before.
- A captain on horseback is thrown from the saddle. The horse bolts (`combat/riderless.ts`).

**Bound** (`prisoners/bind.ts`), by a player who stands beside him: not from up on a wall, nor through one. From then on he is no foe but one of the people of the road ([roads.md](roads.md)), with his hands tied. He has to leave the foes' list, for a raid goes on as long as one of its men is in it. To the player he is worth what a fallen one is, but for the purse. A captain is a fallen captain to the band: it loses a strength, and the next takes over.

**Led** (`prisoners/led.ts`, drawn by `components/encounters/Roads.tsx`). Where he is stands in no save: `stepLed` sees to it that he is behind the player wherever that one turns up, after a journey, a load, or a ride too fast for him. He waits outside of a house, or below while the player is up in a castle of another world (`isAbove` in `encounters/folk.ts`), and is not taken along to the Crypt, the arena or a challenge ground. A jail takes him only once he has come up to the player. Whoever has to follow the player for another reason can have the same `{ do: 'follow' }`.

**Free again.** The player can let him go, by looking at him where nothing else is to be done. If the player is struck down, he runs. (That is settled before the raid is, `combat/playerDamage.ts`, or the raid report would still have him as taken.) He is gone from the world only once nobody sees him, as everybody on the road is (`canGo` in `encounters/spots.ts`). A captain who is free leads his band as before (`captainFree` in `captains.ts`), unless the one who took over has fallen since, has already led the band against the player, or stands in the field at that moment.

**The rope** (`components/world/Rope.tsx`) hangs between any two ends that may move, and lies on the ground where it would hang into it.
