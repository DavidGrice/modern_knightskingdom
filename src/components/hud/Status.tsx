'use client';
// How a few matters stand, each in a few words: what goes on for a while and is to be seen all that time.
import type { ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { DEFENDER_ORDERS } from '@/game/data/defenderOrders';
import { defenderOrders, orderFor } from '@/game/defenders';
import { dateLabel, nightFactor } from '@/game/env';
import { FORT_DAMAGE_REDUCTION, fortState, refreshFort } from '@/game/fort';
import { fpsMeter } from '@/game/fpsMeter';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { MarkName } from '@/lib/marks';
import { percent } from '@/lib/math';
import { useReading } from './useReading';
import { guardsHome } from '@/game/data/villagers';

function Chip({ mark, role, children }: { mark: MarkName; role?: 'status'; children: ReactNode }) {
  return <p className="ui-chip small" role={role}><Icon name={mark} /><span>{children}</span></p>;
}

/** the day and the hour, where the map that tells them is not to be seen */
function Today() {
  const mark = useGameStore((s) => (nightFactor(s.timeOfDay) > 0.5 ? 'moon' : 'sun')), date = useGameStore((s) => dateLabel(s.dayCount, s.timeOfDay));
  return <Chip mark={mark}>{date}</Chip>;
}

/** Home's walls have closed: whoever stands within takes less harm. It is there from the moment the last gap is filled until one
 *  opens, a gate left up among them, and while one builds more than ever. */
function SoundWalls() {
  // (no work but where something was built or opened since)
  const sound = useReading(() => { refreshFort(); return fortState.enclosed; }, 500);
  return sound ? <Chip mark="keep">Sound walls: {percent(FORT_DAMAGE_REDUCTION)} less harm within</Chip> : null;
}

/** what the defenders at home have been told to do, all together, and how many of them something else */
function Orders() {
  const villagers = useGameStore((s) => s.villagers), defenders = villagers.filter(guardsHome);
  const { all, others } = useReading(() => ({ all: defenderOrders.order, others: defenders.filter((v) => orderFor(v.id) !== defenderOrders.order).length }), 500);
  const told = DEFENDER_ORDERS.find(({ id }) => id === all);
  return told && defenders.length ? <Chip mark={told.mark}>Defenders: {told.label}{others > 0 && `, ${others} on orders of their own`}</Chip> : null;
}

const Fps = () => <Chip mark="cog">{useReading(() => Math.round(fpsMeter.value), 250)} FPS</Chip>;

/** `problem`: why the game is not saved, if it is not. `today`: whether the day and the hour are told here, in the view from above: how the defenders
 *  stand is of no use there, and the list has the room. `short`: how the
 *  walls and the defenders stand is left out. */
export default function Status({ problem, today, short }: { problem: string | null; today: boolean; short: boolean }) {
  const home = useGameStore((s) => !s.destination) && !short, fps = useAppStore((s) => s.settings.showFps);
  return (
    <div className="hud-status">
      {today && <Today />}
      {problem && <Chip mark="warn" role="status">Not saved: {problem}. Trying again</Chip>}
      {home && <SoundWalls />}
      {home && !today && <Orders />}
      {fps && <Fps />}
    </div>
  );
}
