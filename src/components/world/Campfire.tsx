'use client';
// A campfire: at home, in an outlaw band's camp, beside the road. Its stones and its logs are laid of bricks (campBuilds.ts),
// and its flames are the original's.
import { Suspense } from 'react';
import { CAMPFIRE } from '@/game/data/campBuilds';
import { LIGHTS } from '@/game/data/lights';
import Crackle from './Crackle';
import LabFlame from './LabFlame';
import { Laid } from './Piece';

export default function Campfire({ lit = true }: { lit?: boolean }) {
  return (
    <group>
      <Suspense fallback={null}>
        <Laid build={CAMPFIRE} />
        {lit && (
          <>
            <LabFlame height={0.9} position={[0, 0.34, 0]} light={LIGHTS.campfire} />
            <LabFlame height={0.55} position={[0.32, 0.2, 0.2]} light={false} />
            <LabFlame height={0.6} position={[-0.3, 0.2, -0.16]} light={false} />
          </>
        )}
      </Suspense>
      {lit && <Crackle near={3} />}
    </group>
  );
}
