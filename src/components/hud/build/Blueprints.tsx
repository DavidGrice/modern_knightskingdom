'use client';
// Whole groups of pieces that are laid at one time: two that are there from the start, and those one has saved.
import { useState } from 'react';
import { ask, Button, Card, Field, Part } from '@/components/ui/kit';
import { blueprintCost, CAPTURE_RADIUS, MAX_BLUEPRINT_PIECES } from '@/game/blueprints';
import { buildCamState } from '@/game/buildCam';
import { STARTER_BLUEPRINTS } from '@/game/data/blueprints';
import { goodsWords } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { Blueprint } from '@/game/types';
import { counted } from '@/lib/words';

export default function Blueprints() {
  const inHand = useGameStore((s) => s.blueprintSelection), own = useGameStore((s) => s.customBlueprints), [name, setName] = useState('');
  const { setBuildSelection, setBlueprintSelection, captureBlueprint, deleteBlueprint } = useGameStore.getState();
  const take = (id: string | null) => { setBuildSelection(null); setBlueprintSelection(id); };
  const save = () => { if (captureBlueprint(name || 'My blueprint', buildCamState.x, buildCamState.z)) setName(''); };
  const throwAway = async ({ id, name: called }: Blueprint) => {
    if (await ask({ title: 'Throw it away?', words: `The blueprint "${called}" is gone then. What you have built from it stays.`, yes: 'Throw it away', no: 'Keep it', danger: true })) deleteBlueprint(id);
  };
  return (
    <>
      <div className="build-stamps">
        {[...STARTER_BLUEPRINTS, ...own].map((it) => (
          <Card key={it.id} title={it.name}>
            <p>{counted(it.pieces.length, 'piece')}: {goodsWords(blueprintCost(it))}.</p>
            <div className="build-does">
              <Button mark={it.id === inHand ? 'check' : 'hand'} aria-pressed={it.id === inHand} aria-label={`${it.name}: take it in hand`} onClick={() => take(it.id === inHand ? null : it.id)}>{it.id === inHand ? 'In hand' : 'Take it in hand'}</Button>
              {!it.starter && <Button kind="danger" mark="close" aria-label={`Throw away ${it.name}`} onClick={() => throwAway(it)}>Throw away</Button>}
            </div>
          </Card>
        ))}
      </div>
      <Part title="Save what stands here">
        <p>All that you have built within {CAPTURE_RADIUS} meters of the middle of the view becomes a blueprint, {MAX_BLUEPRINT_PIECES} pieces at the most. Move the view there first.</p>
        <Field label="What it is to be called" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <div className="build-does"><Button mark="scroll" onClick={save}>Save it</Button></div>
      </Part>
    </>
  );
}
