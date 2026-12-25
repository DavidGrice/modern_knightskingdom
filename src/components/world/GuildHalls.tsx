'use client';
// Guild halls (Phase 21): each of the five guilds keeps a modest open-air hall in the world it calls home — a stone
// plinth, the guild's twin pennants at its open side, and some of their goods. Drawn only while the player is there.
import { GUILD_GOODS } from '@/game/data/dressing';
import { useGameStore } from '@/game/store/gameStore';
import { GUILD_BY_WORLD } from '@/game/data/guilds';
import Dressing from './Dressing';
import { Grounded, Pennant } from './SceneDressing';

const GUILD_COLORS: Record<string, string> = {
  woodsmen: '#3f8f4a',
  miners: '#8d939c',
  anglers: '#2e8fb0',
  builders: '#c98a2e',
  knights: '#b03a2e',
};

/** how high a hall's floor is (metres) */
const PLINTH = 0.24;

export default function GuildHalls() {
  const destination = useGameStore((s) => s.destination);
  const guild = destination ? GUILD_BY_WORLD[destination] : null;
  if (!guild) return null;
  const { x, z, yaw } = guild.hall, color = GUILD_COLORS[guild.id] ?? '#d8b74a';
  return (
    // its open side is on -z, as whoever looks north has what he looks at (game/facing.ts)
    <Grounded x={x} z={z} yaw={yaw}>
      <mesh position-y={PLINTH / 2} castShadow receiveShadow>
        <boxGeometry args={[5.4, PLINTH, 4.2]} />
        <meshStandardMaterial color="#6b6b72" roughness={1} />
      </mesh>
      <group position={[-2.4, 0, -1.8]}><Pennant color={color} /></group>
      <group position={[2.4, 0, -1.8]}><Pennant color={color} /></group>
      <group position-y={PLINTH}><Dressing of={GUILD_GOODS} /></group>
    </Grounded>
  );
}
