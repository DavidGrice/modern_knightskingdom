'use client';
// Looks round for the music: where the player is, whether it is night, whether somebody feasts or fights there. Which piece goes
// with that says game/music/score.ts, and lib/music.ts plays it. Mounted once in the world (GameWorld.tsx).
import { useRef } from 'react';
import { gameClock } from '@/game/clock';
import { foesIn } from '@/game/combat/enemyStore';
import { tourneyOn } from '@/game/data/phases';
import { dragonAir, dragonAirBlack } from '@/game/dragonAir';
import { worldEnv } from '@/game/env';
import { feastCalls, feastNow } from '@/game/feast/now';
import { majorEventOn } from '@/game/majorEvents';
import { isFight, pieceFor } from '@/game/music/score';
import { playerState } from '@/game/playerState';
import { HOME_REACH } from '@/game/realm/plan';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { music } from '@/lib/music';
import { useWorldFrame } from './useWorldFrame';

/** seconds from one look round to the next, and from the last blow of a fight to the end of its music */
const LOOKS = 0.5, OVER = 10;
/** how near to its fire a feast is heard (metres) */
const AT_THE_FEAST = 60;
/** it is night from here on, and day again from there (worldEnv.night): a dusk is one change, not several */
const NIGHT = 0.6, DAY = 0.4;

const outInTheCountry = (): boolean => Math.max(Math.abs(playerState.x), Math.abs(playerState.z)) > HOME_REACH;

function fightHere(st: GameState): boolean {
  const { destination } = st;
  if (!destination && !outInTheCountry() && (dragonAir.hostile || dragonAirBlack.hostile)) return true;
  return isFight(foesIn(destination), playerState, destination === 'arena' || !!majorEventOn());
}

function feastHere({ destination, settlements, dayCount }: GameState): boolean {
  if (destination) return !!settlements[destination] && tourneyOn(destination, settlements[destination], dayCount);
  const fire = feastCalls() && feastNow()!.fire;
  return !!fire && Math.hypot(fire.x - playerState.x, fire.z - playerState.z) < AT_THE_FEAST;
}

export default function Music() {
  const was = useRef({ wait: 0, night: false, foughtAt: -Infinity });
  useWorldFrame((_, dt) => {
    const now = was.current;
    now.wait -= dt;
    if (now.wait > 0) return;
    now.wait = LOOKS;
    const st = useGameStore.getState(), { destination, interior, buildings, settlements } = st;
    now.night = worldEnv.night > (now.night ? DAY : NIGHT);
    if (fightHere(st)) now.foughtAt = gameClock.now();
    music.want(pieceFor({
      destination,
      outInTheCountry: outInTheCountry(),
      room: (interior && buildings.find(({ id }) => id === interior)?.type) || null,
      under: worldEnv.under > 0.5,
      night: now.night,
      feast: feastHere(st),
      fight: gameClock.now() - now.foughtAt < OVER * 1000,
    }, (world) => !!settlements[world]));
  });
  return null;
}
