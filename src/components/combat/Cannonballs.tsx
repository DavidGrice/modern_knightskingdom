'use client';
// Cannonball flight: simple ballistic arcs that explode on landing — G-13: on the ground under them (a destination's
// bake stands above home's 0, and so do home's own hills) or against Cedric's attack tower (siege.ts's ballBursts).
import { useRef } from 'react';
import * as THREE from 'three';
import { useSiegeStore, ballBursts, explodeBall, stepBall, type Cannonball } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import { homeGroundY } from '@/game/ground';
import { destinationFloorAt } from '@/game/playerPhysics/floor';
import { useWorldFrame } from '../world/useWorldFrame';

function Ball({ ball }: { ball: Cannonball }) {
  const mesh = useRef<THREE.Mesh>(null);
  const age = useRef(0);

  useWorldFrame((_, dt) => {
    const st = useGameStore.getState();
    age.current += dt;
    stepBall(ball, dt);
    mesh.current?.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
    // the floor under it: at home at any time, for a home engine fires on while the player is away, and at a destination
    // while he is there
    const { x, z } = ball.pos, world = ball.world ?? null;
    const floor = world === null ? homeGroundY(x, z) : world === st.destination ? destinationFloorAt(st, x, z) : undefined;
    if (ballBursts(ball, floor) || age.current > 6) explodeBall(ball);
  });

  return (
    <mesh ref={mesh} position={[ball.pos.x, ball.pos.y, ball.pos.z]} castShadow>
      <sphereGeometry args={[0.18, 10, 10]} />
      <meshStandardMaterial color="#2c2c32" roughness={0.6} metalness={0.4} />
    </mesh>
  );
}

export default function Cannonballs() {
  const balls = useSiegeStore((s) => s.balls);
  return (
    <>
      {balls.map((b) => <Ball key={b.id} ball={b} />)}
    </>
  );
}
