'use client';
// Three things that otherwise have a key each, for whoever plays with their fingers: the satchel (and by its tabs the other
// windows), the view from above for building, and a rest. The view from above has no other way out for them.
import { Slot } from '@/components/ui/kit';
import { act, canDo } from '@/game/hotkeys';
import { useGameStore } from '@/game/store/gameStore';

export default function TouchMenu() {
  const building = useGameStore((s) => s.buildMode), mayBuild = useGameStore((s) => canDo('build', s)), rest = useGameStore((s) => s.setPaused);
  return (
    <div className="hud-doors" role="group" aria-label="Windows">
      {!building && <Slot small mark="sack" name="Satchel" onPress={() => act('inventory')} />}
      {mayBuild && <Slot small mark="hammer" name="Build" on={building} onPress={() => act('build')} />}
      <Slot small mark="cog" name="Rest a while" onPress={() => rest(true)} />
    </div>
  );
}
