'use client';
// What there is to hit, or to ride by, in the contest that is on in a place (game/wilds/contest.ts): the one it is about now with a light
// about it, and the one that comes after it.
import { useRef } from 'react';
import * as THREE from 'three';
import { PLASTIC } from '@/lib/plastic';
import type { RealmPlace } from '@/game/realm/plan';
import { contest, MARK_R, stepContest, type Contest } from '@/game/wilds/contest';
import { useWorldFrame } from '../world/useWorldFrame';
import Glows, { type Glow } from './Glows';

const plastic = (color: string) => new THREE.MeshStandardMaterial({ ...PLASTIC, color });
const RED = plastic('#b5342c'), WHITE = plastic('#ece7da'), WOOD = plastic('#6b4a2c'), GOLD = plastic('#d8a93a');
/** the rings of a mark, each a little before the one round it, and it looks to its front (+z) */
const RINGS = ([[1, RED], [0.76, WHITE], [0.5, RED], [0.22, GOLD]] as const).map(([r, of], i) => ({ ring: new THREE.CylinderGeometry(MARK_R * r, MARK_R * r, 0.1, 28).rotateX(Math.PI / 2).translate(0, 0, i * 0.03), of }));
/** a pole with a pennant, from the ground on, as high as whoever rides by */
const POLE = new THREE.CylinderGeometry(0.09, 0.09, 4.2, 10).translate(0, 2.1, 0), PENNANT = new THREE.CylinderGeometry(0.02, 0.62, 1.5, 3, 1).rotateZ(-Math.PI / 2).scale(1, 1, 0.12).translate(0.8, 3.55, 0);
const LIGHT: readonly Glow[] = [{ x: 0, y: 0, z: 0, r: 2.6, colour: '#ffd27a' }];

const Target = () => RINGS.map(({ ring, of }, i) => <mesh key={i} geometry={ring} material={of} castShadow />);
const Pole = ({ of }: { of: THREE.Material }) => <><mesh geometry={POLE} material={WOOD} castShadow /><mesh geometry={PENNANT} material={of} castShadow /></>;

/** `from`: where they are looked at from who take part (metres, from the middle of the place): the marks are turned to it */
export default function ContestMarks({ place, how, from }: { place: RealmPlace; how: Contest['how']; from: { x: number; y: number; z: number } }) {
  const now = useRef<THREE.Group>(null), then = useRef<THREE.Group>(null);
  useWorldFrame(() => {
    if (contest.on?.place === place) stepContest();
    const of = contest.on?.place === place ? contest.on : null;
    [now, then].forEach(({ current: group }, i) => {
      const spot = group && of?.spots[contest.done + i];
      if (!group) return;
      group.visible = !!spot && (i === 0 || how === 'ride');
      if (!spot) return;
      group.position.set(spot.x, spot.y, spot.z);
      if (how === 'shoot') group.lookAt(group.parent!.localToWorld(new THREE.Vector3(from.x, from.y, from.z)));
    });
  });
  return (
    <>
      <group ref={now} name="the mark" visible={false}>{how === 'shoot' ? <Target /> : <Pole of={GOLD} />}</group>
      <group ref={then} name="the next one" visible={false}>{how === 'ride' && <Pole of={WHITE} />}</group>
      <Glows of={LIGHT} now={(_, out, seconds) => {
        const spot = contest.on?.place === place ? contest.on.spots[contest.done] : null;
        if (spot) out.set(spot.x, spot.y + (how === 'ride' ? 3.5 : 0), spot.z, 0.55 + 0.2 * Math.sin(seconds * 6)); else out.w = 0;
      }} />
    </>
  );
}
