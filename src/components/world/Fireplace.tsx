'use client';
// A fireplace in a room: laid of bricks (data/hallBuilds.ts), and its flames are the original's.
import { Suspense } from 'react';
import { PLATE_UNITS, STUD_UNITS } from '@/game/data/builds';
import { FIREPLACE } from '@/game/data/hallBuilds';
import { LIGHTS } from '@/game/data/lights';
import { UNIT } from '@/lib/scale';
import Crackle from './Crackle';
import LabFlame from './LabFlame';
import { Laid } from './Piece';

/** where the logs are, from the middle of the ground it takes: three plates up, half a stud to the front (metres) */
const [Y, Z] = [3 * PLATE_UNITS * UNIT, STUD_UNITS * UNIT / 2];

export default function Fireplace() {
  return (
    <>
      <Suspense fallback={null}>
        <Laid build={FIREPLACE} />
        <LabFlame height={0.75} position={[0, Y, Z]} light={LIGHTS.hearth} />
        <LabFlame height={0.5} position={[-0.35, Y, Z + 0.08]} light={false} />
        <LabFlame height={0.45} position={[0.36, Y, Z - 0.06]} light={false} />
      </Suspense>
      <Crackle near={3} />
    </>
  );
}
