'use client';
// The homestead as a whole: how far its land reaches and what more of it costs, and when the next people come.
import { Button, Line, Part } from '@/components/ui/kit';
import { LAND_TIERS, MAX_LAND_TIER } from '@/game/data/buildables';
import { homeVillagers, MAX_VILLAGERS, villagerRequirement } from '@/game/data/villagers';
import { FIRST_FOLK } from '@/game/newcomers';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, isHomeBuilding } from '@/game/types';
import { counted } from '@/lib/words';

export default function Land() {
  const tier = useGameStore((s) => s.landTier), gold = useGameStore((s) => s.inventory.gold ?? 0), built = useGameStore((s) => s.buildings.filter((b) => isHomeBuilding(b) && isBuilt(b)).length), people = useGameStore((s) => homeVillagers(s.villagers).length), { buyLand } = useGameStore.getState();
  const land = LAND_TIERS[tier], next = tier < MAX_LAND_TIER ? LAND_TIERS[tier + 1] : null, wants = people < MAX_VILLAGERS ? villagerRequirement(people + 1).buildings : null;
  return (
    <>
      <Part title={`Your land: ${land.name}`}>
        <p>A wall along its north side takes {counted(land.walls, 'long piece')} and a corner at each end.</p>
        {next ? (
          <>
            <p>As a {next.name} it has room for {next.walls}. The deed costs {next.cost} gold{gold < next.cost ? `, and you have ${gold}` : ''}.</p>
            <div className="build-does"><Button kind="main" mark="flag" disabled={gold < next.cost} onClick={buyLand}>Buy the deed</Button></div>
          </>
        ) : <p>There is no more to be had. All of the barony is yours.</p>}
      </Part>
      <Part title="Your homestead">
        <ul className="ui-list">
          <Line mark="hammer" name="What you have built" much={built} />
          <Line mark="people" name="Who lives here" words={wants ? `The next one comes once ${counted(wants, 'building')} stand and there is a bed to spare${people >= FIRST_FOLK ? ', if life is good here' : ''}.` : 'There is no room for more.'} much={people} />
        </ul>
      </Part>
    </>
  );
}
