'use client';
// What can be done with a piece that one has built: move it, take it down, or put a charge on it, if it is a wall.
import { Button, Part, Setting } from '@/components/ui/kit';
import { buildingsIn } from '@/game/byWorld';
import { BUILDABLE_BY_ID, isRichards, labAssetId } from '@/game/data/buildables';
import { labIsExplosive } from '@/game/data/labCapabilities';
import { billText, salvageOf } from '@/game/repair';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, type PlacedBuilding } from '@/game/types';
import { percent } from '@/lib/math';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import PieceCard from './PieceCard';

/** the pieces of the catalog that go off, the least first */
const CHARGES = ['l394101', 'l248901', 'l473801', 'l4105278'].flatMap((id) => BUILDABLE_BY_ID[id] ?? []);

/** whether there is a charge on that wall already */
const isCharged = (wall: PlacedBuilding, all: readonly PlacedBuilding[]) => buildingsIn(all as PlacedBuilding[], wall.world).some(({ type, x, z, y = 0 }) => (
  (CHARGES.some(({ id }) => id === type) || labIsExplosive(labAssetId(type))) && Math.hypot(x - wall.x, z - wall.z) < 0.6 && y > (wall.y ?? 0)
));

export default function BuildingWindow() {
  const id = useGameStore((s) => s.menuBuilding), buildings = useGameStore((s) => s.buildings), hp = useGameStore((s) => s.buildingHp), { setPanel, pickupBuilding, pickupKeep, removeBuilding, mountCharge } = useGameStore.getState();
  const it = buildings.find((one) => one.id === id);
  if (!it) return <PanelGone />;
  const def = BUILDABLE_BY_ID[it.type], isKeep = it.type === 'keep', charged = isCharged(it, buildings);
  const back = billText(salvageOf(it, hp[it.id])), ruin = !!it.ruin && !it.built;
  const then = (act: () => void) => () => { setPanel('none'); act(); };
  return (
    <GameWindow title={isKeep ? 'The Grand Keep' : def?.name ?? it.type}>
      <div className="pc-page">
        {!isBuilt(it) && <p>{ruin ? 'It lies in ruins.' : `It is still being built: ${percent(it.built ?? 0)} of it is done.`}</p>}
        <div>
          {isKeep ? (
            <Setting name="Move the foundation" hint="You pick up all of the castle, with everything that stands on it, and put it down somewhere else."><Button mark="turn" aria-label="Move the foundation" onClick={then(pickupKeep)}>Move it</Button></Setting>
          ) : (
            <>
              {/* (what a challenge or a siege has set there stays where it is) */}
              {!def?.fixture && !it.siegeOf && <Setting name="Move it" hint="You pick it up and put it down somewhere else."><Button mark="turn" aria-label="Move it" onClick={then(() => pickupBuilding(it.id))}>Move it</Button></Setting>}
              {isRichards(it.type) && <p>It is Richard's, and stays where he has set it.</p>}
              {!isRichards(it.type) && <Setting name="Take it down" hint={back ? `You get back ${back}.` : 'It gives nothing back.'}><Button kind="danger" mark="close" aria-label="Take it down" onClick={then(() => removeBuilding(it.id))}>Take it down</Button></Setting>}
            </>
          )}
        </div>
        {def?.category === 'walls' && (
          <Part title="Put a charge on it">
            <p>It lies on top of the wall. {it.world ? 'Light it when raiders are near.' : 'It goes off when a raider comes near, or when you light it.'}</p>
            <div className="pc-all">
              {CHARGES.map((charge) => <PieceCard key={charge.id} piece={charge.id} name={charge.name} words="It takes the wall with it." cost={charge.cost} not={charged ? 'There is a charge on this wall already.' : null} does="Put it there" mark="flame" act={() => mountCharge(it.id, charge.id)} />)}
            </div>
          </Part>
        )}
      </div>
    </GameWindow>
  );
}
