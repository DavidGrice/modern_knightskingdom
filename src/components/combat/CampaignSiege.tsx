'use client';
// G-13 · Richard's Challenge IV on its ground (game/campaignSiege.ts holds the rules): the engines the challenge stands
// there for the player to man, Cedric's attack tower rolling to and fro on its stretch of the road — its bomb ticking
// (snd067) — until a shot brings it down, when it tips over and lies there a while; and, at the catapult's shot,
// Richard's soldiers marching up the road in file, shields up (G-10's clips), and halting there. Mounted in
// ChallengeRunner.tsx; each piece shows only while game/campaign.ts says the challenge has it out.
//
// Everything stands on the bake's ground under it (destinationGroundY, the floor the player walks), in world metres,
// so outside DestinationScope's origin-offset group: like ChallengeRunner's rings, and RaiderRam's ram, the tower is
// driven through refs in the frame rather than React re-renders. Its distance rolled is handed to RiggedProp, but its
// wheels do not turn: RiggedProp's matcher knows wheel_0, wheel_1 … (the raiders' ram), not this model's wheel_FL …
// (ROADMAP.md, "Seen, not fixed").
import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { CAMPAIGN } from '@/game/data/campaign';
import { campaignColumn, campaignEnginesToStand, campaignTower } from '@/game/campaign';
import { clearTower, columnAt, columnState, marchColumn, raiseTower, rollTower, towerState } from '@/game/campaignSiege';
import { settleWreck } from '@/game/raiderProps';
import { getMountedRegion, sampleTemplateGroundY } from '@/game/templateGround';
import { walkClip } from '@/game/combat/fightClips';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { CharacterConfig } from '@/game/types';
import RiggedProp, { setPropTravel } from '../world/RiggedProp';
import PropModel from '../world/PropModel';
import RiggedFigure from '../character/RiggedFigure';
import LoadoutGear from '../character/LoadoutGear';
import { destinationGroundY } from '../world/TemplateWorld';
import { gameClock } from '@/game/clock';
import { useWorldFrame } from '../world/useWorldFrame';

/** id RiggedProp keys the tower's distance rolled on (its wheels', once RiggedProp knows their names) */
const TOWER_ID = 'cedric_tower';
/** the ticking's own length (snd067, 1.6 s): played again as each one ends */
const TICK_SECONDS = 1.6;
/** Richard's soldiers, as the bake's three are (minifigrichardstrong02), in his colours */
const SOLDIER: CharacterConfig = {
  name: 'Soldier', headDonor: 'minifigrichardstrong02', bodyDonor: 'minifigrichardstrong02',
  armColor: 34, handColor: 18, legColor: 38, hipColor: 34,
};
const MARCH = walkClip({ weapon: 'sword', shield: true });

function Soldier({ index }: { index: number }) {
  const group = useRef<THREE.Group>(null);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const [clip, setClip] = useState(MARCH);
  useFrame(() => {
    const g = group.current;
    const st = useGameStore.getState();
    const col = campaignColumn(st.destination, st.campaign);
    if (!g) return;
    g.visible = !!col && columnState.marched >= 0;
    if (!g.visible) return;
    const p = columnAt(st.destination!, col!, columnState.marched)[index];
    g.position.set(p.x, destinationGroundY(p.x, p.z), p.z);
    g.rotation.set(0, p.yaw + Math.PI, 0); // a figure's face is +z; a look yaw of 0 is -z
    const want = p.walking ? MARCH : 'anim_r_restpose';
    if (clip !== want) setClip(want);
  });
  return (
    <group ref={group} visible={false}>
      <RiggedFigure config={SOLDIER} height={1.7} clip={clip} onReady={setRig} />
      <LoadoutGear rig={rig} loadout="sword_shield" />
    </group>
  );
}

export default function CampaignSiege() {
  const tower = useRef<THREE.Group>(null);
  const tip = useRef<THREE.Group>(null);
  const tickAt = useRef(0);

  useWorldFrame((_, dt) => {
    const st = useGameStore.getState();
    const now = gameClock.now();

    // the engines, stood on the bake's ground under each once a ray finds it: not on the floor's fallback (the height
    // it last knew, or 0), which is all there is in the frames after the bake mounts
    const want = campaignEnginesToStand(st.destination, st.campaign, st.buildings);
    if (want.length > 0 && getMountedRegion() === st.destination) {
      const ys = want.map((e) => sampleTemplateGroundY(e.x, e.z, NaN));
      if (ys.every(Number.isFinite)) st.standPieces(st.destination!, want.map((e, i) => ({ ...e, y: ys[i] })));
    }

    // the tower: raised when its challenge has it out, rolled, ticking; a wreck tipping over and lying a while
    const spec = campaignTower(st.destination, st.campaign);
    if (spec && !towerState.wrecked && (!towerState.active || towerState.ground !== st.destination)) raiseTower(st.destination!, spec);
    else if (!spec && towerState.active && !towerState.wrecked) clearTower();
    const g = tower.current;
    if (g) {
      const here = towerState.active && towerState.ground === st.destination;
      let fall = 0;
      if (here && towerState.wrecked) fall = settleWreck(towerState, dt) ?? -1;
      else if (here && spec) {
        rollTower(spec, dt);
        setPropTravel(TOWER_ID, towerState.travel);
        if (now >= tickAt.current) {
          tickAt.current = now + TICK_SECONDS * 1000;
          audio.playAt('ticking_bomb', towerState.x, towerState.z, 0.8);
        }
      }
      g.visible = here && fall >= 0;
      if (g.visible) {
        towerState.y = destinationGroundY(towerState.x, towerState.z);
        g.position.set(towerState.x, towerState.y, towerState.z);
        // the piece rolls along its own width (its battering head at local -x), so turned a quarter off its heading
        g.rotation.set(0, towerState.heading - Math.PI / 2, 0);
        // over onto its side, about its foot's edge
        if (tip.current) tip.current.rotation.x = fall * (Math.PI / 2) * 0.96;
      }
    }

    // the column: set off when it is first out this visit, and on with each unpaused frame
    marchColumn(!!campaignColumn(st.destination, st.campaign), dt);
  });

  const spec = CAMPAIGN['challenge-4'].tower!;
  const across = BUILDABLE_BY_ID[spec.type].size[2] / 2;
  const count = CAMPAIGN['challenge-4'].column!.count;
  return (
    <group>
      <group ref={tower} visible={false}>
        {/* tipped about the edge of its foot it falls toward: a pivot there, the tower set back from it */}
        <group position-z={across}>
          <group ref={tip}>
            <group position-z={-across}>
              <Suspense fallback={null}>
                <RiggedProp assetId={spec.type} height={heightOf(spec.type)} buildingId={TOWER_ID} />
                {/* the bomb aboard, at the foot of its battering head */}
                <PropModel url="/assets/props/lab/l248901.glb" height={0.96} position={[-BUILDABLE_BY_ID[spec.type].size[0] / 2 + 0.6, 0, 0]} />
              </Suspense>
            </group>
          </group>
        </group>
      </group>
      {Array.from({ length: count }).map((_, i) => <Soldier key={i} index={i} />)}
    </group>
  );
}
