'use client';
// Cannonball flight: simple ballistic arcs that explode on landing — G-13: on the ground under them (a destination's
// bake stands above home's 0) or against Cedric's attack tower (siege.ts's ballBursts).
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSiegeStore, ballBursts, explodeBall, type Cannonball } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import { destinationFloorAt } from '@/game/playerPhysics/floor';

function Ball({ ball }: { ball: Cannonball }) {
  const mesh = useRef<THREE.Mesh>(null);
  const age = useRef(0);

  useFrame((_, rawDt) => {
    const st = useGameStore.getState();
    if (st.paused) return;
    const dt = Math.min(rawDt, 0.05);
    age.current += dt;
    ball.vel.y -= 12 * dt;
    ball.pos.x += ball.vel.x * dt;
    ball.pos.y += ball.vel.y * dt;
    ball.pos.z += ball.vel.z * dt;
    mesh.current?.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
    // the floor of the ball's world, while it is the one mounted (a home engine fires on while the player is away)
    const floor = (ball.world ?? null) === st.destination ? destinationFloorAt(st, ball.pos.x, ball.pos.z) : undefined;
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
