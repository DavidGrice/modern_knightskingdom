// The player binds whoever lies beaten before him (combat/beaten.ts). From that moment they are no foe any more: they leave the
// foes' list, or a raid would go on for as long as one of its men sat in jail, and are a prisoner whom he leads (led.ts).
import { audio } from '@/lib/audio';
import { captainNo, leaderOf } from '../captains';
import { foesIn, resolveEnemyKill } from '../combat';
import { isBeaten } from '../combat/knockdown';
import { raidPlan } from '../directors/state';
import { hideoutOf } from '../hideouts';
import { useGameStore } from '../store/gameStore';
import { leadFrom } from './led';
import { ledOne } from './rules';

export function bind(): void {
  const st = useGameStore.getState(), e = foesIn(st.destination).find(isBeaten);
  if (!e || ledOne(st.prisoners)) return;
  // (all this is gone in a moment: a raid with its last man, and the band has another captain as soon as this one is bound)
  const band = e.leads ?? (e.raid ? raidPlan.source?.band : null) ?? null, row = band ? hideoutOf(st.hideouts, band) : undefined;
  const captain = e.leads && row ? leaderOf(row) : undefined;
  const { x, z, yaw } = e.mob, { how } = e.mob.knock!;
  resolveEnemyKill(e, { by: 'captured' });
  st.takePrisoner({ ...(e.escaped ?? { kind: e.kind, band }), ...(captain && { captain, name: captainNo(band!, captain)?.called }) });
  leadFrom({ x, z, yaw }, how);
  audio.play('brick_link', 0.8);
}
