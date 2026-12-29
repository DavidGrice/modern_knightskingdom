'use client';
// What otherwise has a key each, for whoever plays with their fingers: the satchel (and by its tabs the other windows), the
// view from above for building, and a rest; and marking the enemies in sight, as long as there are any about. The view from
// above has no other way out for them.
import { Slot } from '@/components/ui/kit';
import { foesIn, useEnemyStore } from '@/game/combat';
import { act, canDo } from '@/game/hotkeys';
import { markable } from '@/game/marking';
import { useGameStore } from '@/game/store/gameStore';

export default function TouchMenu() {
  const building = useGameStore((s) => s.buildMode), mayBuild = useGameStore((s) => canDo('build', s)), rest = useGameStore((s) => s.setPaused);
  const world = useGameStore((s) => s.destination), foes = useEnemyStore(() => foesIn(world).some(markable));
  const mayMark = useGameStore((s) => canDo('mark', s));
  return (
    <div className="hud-doors" role="group" aria-label="Windows">
      {!building && <Slot small mark="sack" name="Satchel" onPress={() => act('inventory')} />}
      {mayBuild && <Slot small mark="hammer" name="Build" on={building} onPress={() => act('build')} />}
      <Slot small mark="cog" name="Rest a while" onPress={() => rest(true)} />
      {foes && mayMark && <Slot small atOnce mark="marked" name="Mark enemies" onPress={() => act('mark')} />}
    </div>
  );
}
