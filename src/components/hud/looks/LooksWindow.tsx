'use client';
// What the player looks like, or one of their people: they themselves, to be turned round, and beside them the faces, the crests and the
// colors to pick from, and the dyes that open more of those. Who somebody is, their name and calling, is not to be changed here.
import type { CSSProperties } from 'react';
import Paints from '@/components/character/looks/Paints';
import Prints from '@/components/character/looks/Prints';
import { useColours } from '@/components/character/useColours';
import type { Knight } from '@/components/door/knight';
import { crestsOf, facesOf, genderOf } from '@/components/stacks/create/looks';
import { Button, Part, Setting } from '@/components/ui/kit';
import { loadoutArms } from '@/game/combat/fightClips';
import { inHand, isWeaponPiece, type Piece } from '@/game/crafting/pieces';
import { bestChestplateOwned, chestplateTierOf } from '@/game/data/armor';
import { crestLocked, crestLockHint } from '@/game/data/crestUnlocks';
import { DYE_ROWS, lockedDyeRows, swatchIndices } from '@/game/data/dyes';
import { ITEMS } from '@/game/data/items';
import { bestMeleeTierOwned } from '@/game/data/melee';
import { FACE_OPTIONS, faceThumbFor } from '@/game/data/minifigs';
import { villagerConfig, VILLAGER_LOOKS } from '@/game/data/villagerLooks';
import { useGameStore } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { aName, listed } from '@/lib/words';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import Turnable from '../shared/Turnable';

export function OwnLooks() {
  const look = useGameStore((s) => s.character), stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), dyes = useGameStore((s) => s.dyes);
  const { setCharacter } = useGameStore.getState();
  if (!look) return <PanelGone />;
  const has = (item: 'shield' | 'helmet') => (stock[item] ?? 0) > 0, armed = !!bestMeleeTierOwned('sword', stock), gender = FACE_OPTIONS.some(({ id }) => id === look.headDonor) ? genderOf(look) : 'male';
  const knight: Knight = { look, weapon: armed ? 'sword' : 'fists', design: armed ? inHand(pieces, 'sword') : null, shield: has('shield'), helmet: has('helmet'), plate: bestChestplateOwned(stock)?.id ?? null };
  return (
    <GameWindow title="How you look" className="game-still">
      <div className="game-two">
        <Turnable label="Turn yourself round" knight={knight}><p><b>{look.name}</b></p></Turnable>
        <div className="game-side lk-side">
          <Part title="Face"><Prints on="head" prints={facesOf(gender)} value={look.headDonor} onPick={(headDonor) => setCharacter({ ...look, headDonor })} /></Part>
          <Part title="Crest"><Prints on="body" prints={crestsOf(gender).map((crest) => ({ ...crest, toEarn: crestLocked(crest.id) ? crestLockHint(crest.id) : undefined }))} value={look.bodyDonor} onPick={(bodyDonor) => setCharacter({ ...look, bodyDonor })} /></Part>
          <Part title="Colors"><Paints paints={swatchIndices(dyes)} limbs={look} onPaint={(change) => setCharacter({ ...look, ...change })} /></Part>
          <Dyes />
        </div>
      </div>
    </GameWindow>
  );
}

/** one of the player's people, with what they have on them */
export function knightOfVillager(v: Villager, pieces: readonly Piece[]): Knight {
  const { weapon, shield } = loadoutArms(v.job === 'defender' ? v.loadout : undefined);
  return { look: villagerConfig(v), weapon, shield, design: weapon === 'fists' ? null : pieces.filter(isWeaponPiece).find(({ at }) => at === v.id) ?? null, helmet: !!v.gear?.helmet, plate: chestplateTierOf(v.gear) };
}
/** (their face and their dress go together) */
const PAIRS = VILLAGER_LOOKS.map(({ headDonor, bodyDonor, gender }, n) => ({
  id: `${headDonor} ${bodyDonor}`, headDonor, bodyDonor, thumb: faceThumbFor(headDonor), label: FACE_OPTIONS.find(({ id }) => id === headDonor)?.label ?? (gender === 'female' ? 'Townswoman' : n ? 'Traveler' : 'Townsman'),
}));

export function VillagerLooks() {
  const v = useGameStore((s) => s.villagers.find(({ id }) => id === s.equippingVillagerId)), pieces = useGameStore((s) => s.pieces), dyes = useGameStore((s) => s.dyes);
  const { setVillagerLook, resetVillagerLook } = useGameStore.getState();
  if (!v) return <PanelGone />;
  const look = villagerConfig(v), changed = !!v.look && Object.keys(v.look).length > 0;
  return (
    <GameWindow title={`How ${v.name} looks`} className="game-still">
      <div className="game-two">
        <Turnable label={`Turn ${v.name} round`} knight={knightOfVillager(v, pieces)}><p><b>{v.name}</b></p></Turnable>
        <div className="game-side lk-side">
          <Part title="Face and dress">
            <Prints on="head" prints={PAIRS} value={`${look.headDonor} ${look.bodyDonor}`} onPick={(id) => { const { headDonor, bodyDonor } = PAIRS.find((pair) => pair.id === id)!; setVillagerLook(v.id, { headDonor, bodyDonor }); }} />
          </Part>
          <Part title="Colors"><Paints paints={swatchIndices(dyes)} limbs={{ armColor: look.armColor ?? 0, handColor: look.handColor ?? 0, hipColor: look.hipColor ?? 0, legColor: look.legColor ?? 0 }} onPaint={(change) => setVillagerLook(v.id, change)} /></Part>
          <Button mark="back" disabled={!changed} onClick={() => resetVillagerLook(v.id)}>Back to how they came</Button>
          <Dyes />
        </div>
      </div>
    </GameWindow>
  );
}

/** The dyes that open more colors. They open them in the whole game, so they are the same whoever is dressed. */
function Dyes() {
  const dyes = useGameStore((s) => s.dyes), stock = useGameStore((s) => s.inventory), { unlockDye } = useGameStore.getState(), css = useColours();
  const locked = lockedDyeRows(dyes), open = DYE_ROWS.filter(({ id }) => dyes.includes(id));
  return (
    <Part title="Dyes for more colors">
      <p>{locked.length ? 'Each dye opens a row of colors for good, for you and for everybody at your homestead. You brew them at a campfire.' : 'You have opened every color there is.'}</p>
      {locked.map(({ id, item, label, blurb, swatches }) => (
        <Setting key={id} name={<>{label}<span className="lk-row" aria-hidden="true">{swatches.map((number) => <i key={number} className="ui-swatch" style={{ '--c': css(number) } as CSSProperties} />)}</span></>} hint={stock[item] ? blurb : `${blurb} Brew ${aName(ITEMS[item].name)} first.`}>
          <Button mark={ITEMS[item].mark} aria-label={`Use the ${ITEMS[item].name}`} disabled={!stock[item]} onClick={() => unlockDye(id)}>Use it</Button>
        </Setting>
      ))}
      {!!locked.length && !!open.length && <p>You have opened: {listed(open.map(({ label }) => label))}.</p>}
    </Part>
  );
}
