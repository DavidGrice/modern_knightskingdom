'use client';
import { useGameStore } from '@/game/store/gameStore';
import { ITEMS } from '@/game/data/items';
import { repairCostFor } from '@/game/data/recipes';
import { wornItems } from '@/game/data/wear';
import type { ItemId } from '@/game/types';
import Ico from '../ui/Ico';

/** The workbench's repairs, in its own menu and in the crafting book: what is worn, what mending it takes, and the
 *  button to do it. `here`: whether the player stands at one; `where`: whether to say so. Nothing when nothing is worn. */
export default function RepairSection({ here, where = false }: { here: boolean; where?: boolean }) {
  const inventory = useGameStore((s) => s.inventory);
  const pieces = useGameStore((s) => s.pieces);
  const durability = useGameStore((s) => s.durability);
  const skillTree = useGameStore((s) => s.skillTree);
  const canAfford = useGameStore((s) => s.canAfford);
  const repairTool = useGameStore((s) => s.repairTool);
  const worn = wornItems({ inventory, pieces }, durability);
  if (!worn.length) return null;
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="creator-section" style={{ marginBottom: 8 }}>Repair</div>
      {worn.map(({ key, item, name, condition }) => {
        const cost = repairCostFor(key, skillTree);
        return (
          <div className="recipe-row" key={key}>
            <div className="icon"><Ico e={ITEMS[item].icon} /></div>
            <div className="r-main">
              <div className="r-name">{name} {condition <= 0 ? '(worn out)' : `— ${Math.round(condition)}% condition`}</div>
              <div className="r-cost">{Object.entries(cost).map(([k, n]) => `${n}× ${ITEMS[k as ItemId]?.name ?? k}`).join(' · ')}</div>
              {where && <div className="r-station">{here ? 'Workbench' : 'Workbench — stand near one'}</div>}
            </div>
            <button disabled={!here || !canAfford(cost)} onClick={() => repairTool(key)}>Repair</button>
          </div>
        );
      })}
    </div>
  );
}
