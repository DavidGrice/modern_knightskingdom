'use client';
// What dresses the places the court keeps: a dais with the throne and the crest banners behind the King, the
// quartermaster's stores round John, both at The King's Approach, and a pennant at either end of the tilt at The Tourney
// Grounds (the tilt itself and the stand are the landscape's own). Scenery, never the player's buildings, and drawn only
// while they are there.
import { COURT, JOHNS_STORES } from '@/game/data/dressing';
import { NPC_KING } from '@/game/data/world';
import { NPC_BY_ID } from '@/game/data/npcs';
import { placeAt, type WorldDestination } from '@/game/data/worlds';
import Dressing from './Dressing';
import { Grounded, Pennant } from './SceneDressing';

type Scoped = { originOffset: { x: number; z: number } };

/** a pennant at either end of the tilt: the red one where the riders come from, the blue one on Richard's side */
const TILT_PENNANTS = [
  { ...placeAt('template-02', 'redPennant'), color: '#b03a2e' },
  { ...placeAt('template-02', 'bluePennant'), color: '#2e5fb0' },
];
function TiltPennants({ originOffset }: Scoped) {
  return TILT_PENNANTS.map(({ x, z, color }) => (
    <Grounded key={color} x={x} z={z} originOffset={originOffset}><Pennant color={color} /></Grounded>
  ));
}

/** the dressing of `dest`, if it has any: drawn in DestinationScope.tsx's group, which stands at its origin */
export function DestinationCourtDressing({ dest }: { dest: WorldDestination }) {
  if (dest.id === 'template-01') {
    const { john } = NPC_BY_ID;
    return (
      <>
        <Grounded x={NPC_KING.x} z={NPC_KING.z} originOffset={dest.origin}><Dressing of={COURT} /></Grounded>
        <Grounded x={john.x} z={john.z} originOffset={dest.origin}><Dressing of={JOHNS_STORES} /></Grounded>
      </>
    );
  }
  if (dest.id === 'template-02') return <TiltPennants originOffset={dest.origin} />;
  return null;
}
