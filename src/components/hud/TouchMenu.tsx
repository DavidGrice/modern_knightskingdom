'use client';
// What otherwise has a key each, for whoever plays with their fingers: the satchel (and by its tabs the other windows), the
// view from above for building, and a rest; the orders for one's defenders, if there are any; and
// marking the enemies in sight, as long as there are any about, and writing down one who is new to them. The view from
// above has no other way out for them.
import { Slot } from '@/components/ui/kit';
import { closeWheel, commandWheel } from '@/game/commandWheel';
import { foesIn, useEnemyStore } from '@/game/combat';
import { act, canDo } from '@/game/hotkeys';
import { inPlay } from '@/game/inPlay';
import { markable } from '@/game/marking';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { useReading } from './useReading';
import { guardsHome } from '@/game/data/villagers';

export default function TouchMenu() {
  const building = useGameStore((s) => s.buildMode), mayBuild = useGameStore((s) => canDo('build', s)), rest = useGameStore((s) => s.setPaused);
  const world = useGameStore((s) => s.destination), foes = useEnemyStore(() => foesIn(world).some(markable));
  const mayOrder = useGameStore((s) => inPlay(s) && !s.destination && s.villagers.some(guardsHome));
  // (they look at a foe who is not in their book yet)
  const book = useGameStore((s) => s.bestiary), fresh = useReading(() => aimState.target?.standing === 'hostile' && !book.includes(aimState.target.kind));
  const mayMark = useGameStore((s) => canDo('mark', s));
  return (
    <div className="hud-doors" role="group" aria-label="Windows">
      {!building && <Slot small mark="sack" name="Satchel" onPress={() => act('inventory')} />}
      {mayBuild && <Slot small mark="hammer" name="Build" on={building} onPress={() => act('build')} />}
      <Slot small mark="cog" name="Rest a while" onPress={() => rest(true)} />
      {mayOrder && <Slot small mark="flag" name="Orders" onPress={() => (commandWheel.open ? closeWheel() : act('tactics'))} />}
      {foes && mayMark && <Slot small atOnce mark="marked" name="Mark enemies" onPress={() => act('mark')} />}
      {fresh && !building && <Slot small atOnce mark="book" name="Record this enemy" onPress={() => act('scan')} />}
    </div>
  );
}
