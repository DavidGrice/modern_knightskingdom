'use client';
// The two tools with which one draws a patch over the ground: one takes down whatever stands in it, the other digs it out for water, or
// fills it in where there is water already. Drawing it does nothing yet. What it would do is told here, and done by a button.
import { Button, Part } from '@/components/ui/kit';
import { useGameStore } from '@/game/store/gameStore';
import { goodsWords } from '@/game/data/items';
import { counted } from '@/lib/words';

export function TakeDown() {
  // (the patch stays while one goes on: what is taken down by hand meanwhile, or battered, is no longer counted in it)
  const patch = useGameStore((s) => s.demolishRect);
  useGameStore((s) => s.buildings);
  useGameStore((s) => s.buildingHp);
  const { demolishPreview, demolishArea, setDemolishRect } = useGameStore.getState();
  if (!patch) return <p>Nothing is marked yet. Draw a patch over all that is to go, and here you see what you get back for it.</p>;
  const { ids, refund } = demolishPreview(), back = goodsWords(refund);
  return (
    <Part title={ids.length ? counted(ids.length, 'piece') : 'Nothing stands there'}>
      <p role="status">{ids.length ? (back ? `You get back ${back}.` : 'They give nothing back.') : 'Draw the patch over something you have built.'}</p>
      <div className="build-does">
        <Button kind="danger" mark="axe" disabled={!ids.length} onClick={demolishArea}>Take it all down</Button>
        <Button onClick={() => setDemolishRect(null)}>Leave it</Button>
      </div>
    </Part>
  );
}

export function Water() {
  const patch = useGameStore((s) => s.digRect);
  useGameStore((s) => s.buildings);
  useGameStore((s) => s.inventory);
  useGameStore((s) => s.landTier);
  const { digPreview, digArea, setDigRect } = useGameStore.getState();
  if (!patch) return <p>Nothing is marked yet. Draw a patch over the ground, and here you see what your diggers want for it.</p>;
  const { mode, cost, refund, fills, problem } = digPreview(), fill = mode === 'fill', across = `${Math.round(patch.maxX - patch.minX)} by ${Math.round(patch.maxZ - patch.minZ)} meters`;
  return (
    <Part title={fill ? `Fill in ${counted(fills.length, 'waterway')}` : `Dig ${across}`}>
      <p role="status">{problem ?? (fill ? `You get ${refund} gold back.` : `It costs you ${cost} gold.`)}</p>
      <div className="build-does">
        <Button kind="main" mark={fill ? 'stone' : 'pick'} disabled={!!problem} onClick={digArea}>{fill ? 'Fill it in' : 'Dig it out'}</Button>
        <Button onClick={() => setDigRect(null)}>Leave it</Button>
      </div>
    </Part>
  );
}
