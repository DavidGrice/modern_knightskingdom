'use client';
// Guild halls (Phase 21): each of the five guilds keeps a modest open-air hall in the world it calls home — a stone
// plinth, the guild's twin pennants at its open side, and a table of their trade. Drawn only while the player is there.
import { Suspense } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { GUILD_BY_WORLD } from '@/game/data/guilds';
import { Grounded, Pennant } from './SceneDressing';
import PropModel from './PropModel';

const SCEN = '/assets/props/scenery';

const GUILD_COLORS: Record<string, string> = {
  woodsmen: '#3f8f4a',
  miners: '#8d939c',
  anglers: '#2e8fb0',
  builders: '#c98a2e',
  knights: '#b03a2e',
};

export default function GuildHalls() {
  const destination = useGameStore((s) => s.destination);
  const guild = destination ? GUILD_BY_WORLD[destination] : null;
  if (!guild) return null;
  const { x, z, yaw } = guild.hall, color = GUILD_COLORS[guild.id] ?? '#d8b74a';
  return (
    <Suspense fallback={null}>
      {/* its open side is on -z, as whoever looks north has what he looks at (game/facing.ts) */}
      <Grounded x={x} z={z} yaw={yaw}>
        <mesh position-y={0.12} castShadow receiveShadow>
          <boxGeometry args={[5.4, 0.24, 4.2]} />
          <meshStandardMaterial color="#6b6b72" roughness={1} />
        </mesh>
        <group position={[-2.4, 0, -1.8]}><Pennant color={color} /></group>
        <group position={[2.4, 0, -1.8]}><Pennant color={color} /></group>
        {/* the table of trade: crate and barrel */}
        <PropModel url={`${SCEN}/l301500.glb`} height={0.7} position={[-1, 0.24, 0.7]} yaw={0.5} />
        <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[1.2, 0.24, 0.5]} />
      </Grounded>
    </Suspense>
  );
}
