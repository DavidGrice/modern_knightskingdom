'use client';
// 1a–1d · compass strip, top-right. 250×32 with cardinal ticks that scroll
// under a fixed bearing line at 50%, plus coloured pips for real bearings:
// renown for home, taint for the nearest hostile. Per HANDOFF §5.1.
import { useEffect, useState } from 'react';
import { playerState } from '@/game/playerState';
import { useEnemyStore } from '@/game/combat';
import { SPAWN } from '@/game/data/world';
import { useGameStore } from '@/game/store/gameStore';
import { bearingOf, CARDINALS, stripAt } from './compassStrip';

export default function Compass() {
  const [state, setState] = useState({
    yaw: 0,
    threat: null as number | null,
    home: null as number | null,
  });

  useEffect(() => {
    const t = setInterval(() => {
      const { x, z, yaw } = playerState;
      // nearest living hostile, if any is close enough to matter
      let best: { d: number; dx: number; dz: number } | null = null;
      for (const e of useEnemyStore.getState().enemies) {
        if (e.mob.state === 'dying') continue;
        const dx = e.mob.x - x;
        const dz = e.mob.z - z;
        const d = Math.hypot(dx, dz);
        if (d > 60) continue;
        if (!best || d < best.d) best = { d, dx, dz };
      }
      const homeDx = SPAWN[0] - x;
      const homeDz = SPAWN[2] - z;
      const st = useGameStore.getState();
      setState({
        yaw,
        threat: best ? stripAt(yaw, bearingOf(best.dx, best.dz)) : null,
        // not while you stand in it, nor where no walk leads there: another land, a hut's or the keep's inside
        home: !st.destination && !st.interior && Math.hypot(homeDx, homeDz) > 18 ? stripAt(yaw, bearingOf(homeDx, homeDz)) : null,
      });
    }, 120);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="kk-compass kk-glass">
      <div className="kk-compass-ticks">
        {CARDINALS.map(([label, bearing]) => {
          const at = stripAt(state.yaw, bearing);
          return at !== null && (
            <span
              key={label}
              className={label === 'N' ? 'n' : undefined}
              style={{ left: `${at * 100}%` }}
            >
              {label}
            </span>
          );
        })}
      </div>
      {state.home !== null && (
        <span className="kk-compass-pip objective" style={{ left: `${state.home * 100}%` }} title="Your holdfast" />
      )}
      {state.threat !== null && (
        <span className="kk-compass-pip threat" style={{ left: `${state.threat * 100}%` }} title="Hostile" />
      )}
      <div className="kk-compass-bearing" />
    </div>
  );
}
