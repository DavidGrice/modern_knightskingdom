import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { materialsOf, meshesOf } from '../meshesOf';
import { loadObjMtl } from '../obj/load';
import { UNIT } from '../scale';
import { assembleRiggedMinifig, lookKey } from './assemble';
import { CLIP_FPS } from './clips';
import { loadDonor } from './donors';
import type { FigureInFile } from './figures';
import table from './figures.generated.json';
import { BONES, HANGS_FROM, type RigBone } from './joints';
import { BURDENS, COUCHED, SEATED } from './stances';

const FIGURES = Object.entries(table) as unknown as [name: string, figure: FigureInFile][];
const LOOK = { armColor: 26, handColor: 18, legColor: 150, hipColor: 26 };
const lookOf = (name: string) => ({ headDonor: name, bodyDonor: name, ...LOOK });

const corners = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const at = mesh.geometry.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i));
};

describe.skipIf(!hasFile('/assets/minifigs/minifigkingleo00.obj') || !hasFile('/assets/anims/anim_r_restpose.json'))('figures of the real files (this machine only)', () => {
  const RIDERS = ['minifigcedricbull02', 'minifigrichardstrong01'];
  /** these stand (and sit) with their arms as no animation has them, the riders' with lance and shield */
  const ARMS_THEIR_OWN = ['minifigskeleton00', ...RIDERS];
  // (the files of the King's men have their shields down at their sides)
  const burdenOf = (name: string, { lefthand }: FigureInFile) => (
    !lefthand!.holds?.length ? null : name === 'minifigjohnmayne01' ? BURDENS.bow : /cedric|gilbert|genericbad/.test(name) ? BURDENS.bull : null
  );

  /** the figure of a file put together, standing as it does there: all of it, with what it has in its hands, and how far off
   *  each corner is from where the file has it, by part */
  async function against(name: string, figure: FigureInFile, asRider = SEATED) {
    const file = new Map(meshesOf(await loadObjMtl('/assets/minifigs/', name)).map((part) => [parseInt(part.name, 10), corners(part)]));
    const { group, joints, grips, animator } = await assembleRiggedMinifig(lookOf(name));
    animator.carry(burdenOf(name, figure));
    if (RIDERS.includes(name)) animator.stand(asRider);
    animator.update(0);
    const { parts } = await loadDonor(name);
    for (const bone of BONES) {
      const on = bone === 'lefthand' ? grips.left : bone === 'righthand' ? grips.right : joints[bone];
      for (const number of figure[bone]?.holds ?? []) on.add(parts.get(number)!.clone());
    }
    group.updateMatrixWorld(true);
    const { hips } = figure, own = Object.values(figure).flatMap((bone) => bone.parts);
    const sole = Math.max(...own.flatMap((number) => file.get(number)!).map((p) => p.y)); // (heights grow downwards)
    const off = new Map<number, number>();
    for (const mesh of meshesOf(group)) {
      const number = parseInt(mesh.name, 10), was = file.get(number)!;
      off.set(number, Math.max(...corners(mesh).map((p, i) => (
        p.applyMatrix4(mesh.matrixWorld).distanceTo(new THREE.Vector3((was[i].x - hips!.at[0]) * UNIT, (sole - was[i].y) * UNIT, (hips!.at[2] - was[i].z) * UNIT))
      ))));
    }
    return off;
  }

  it('stand as the original has them, to the corner, with all they hold in their hands', async () => {
    const held = new Set<string>();
    for (const [name, figure] of FIGURES) {
      const off = await against(name, figure);
      expect(off.size, name).toBe(Object.values(figure).flatMap((bone) => [...bone.parts, ...bone.holds ?? []]).length);
      for (const [number, by] of off) {
        const bone = BONES.find((bone) => [...figure[bone]?.parts ?? [], ...figure[bone]?.holds ?? []].includes(number))!;
        if (ARMS_THEIR_OWN.includes(name) && /arm|hand/.test(bone)) continue;
        expect(by, `${name}, part ${number}, of the ${bone}`).toBeLessThan(0.002);
        if (figure[bone]!.holds?.includes(number)) held.add(name);
      }
    }
    expect(held.size).toBe(16); // (so many have something in their hands)
  });

  it("in a joust have the lance under the arm where the original's two riders have it, and its point only a little way in from there", async () => {
    for (const name of RIDERS) {
      const figure = Object.fromEntries(FIGURES)[name], off = await against(name, figure, COUCHED), by = (parts: readonly number[]) => Math.max(...parts.map((number) => off.get(number)!));
      expect([by(figure.rightarm!.parts) < 0.08, by(figure.righthand!.parts) < 0.14], name).toEqual([true, true]);
      // (the lance is 3 m long: this is some fifteen degrees)
      expect(by(figure.righthand!.holds!), name).toBeLessThan(0.75);
    }
  });

  it("have their own colours where the look has none for them, and what is printed on them stays", async () => {
    const look = { headDonor: 'minifigkingleo00', bodyDonor: 'minifigjohnmayne00' }, john = (await loadDonor(look.bodyDonor)).bones;
    const [own, dyed] = [await assembleRiggedMinifig(look), await assembleRiggedMinifig({ ...look, legColor: 22 })];
    const wears = ({ joints }: typeof own, bone: RigBone) => meshesOf(joints[bone]).filter((mesh) => mesh.parent === joints[bone]).flatMap(materialsOf) as THREE.MeshPhongMaterial[];
    for (const bone of BONES.filter((bone) => bone !== 'head')) expect(wears(own, bone), bone).toEqual(john[bone]!.meshes.flatMap(materialsOf));
    for (const bone of BONES.filter((bone) => !/leg|foot/.test(bone))) expect(wears(dyed, bone), bone).toEqual(wears(own, bone));
    const [was, now] = [wears(own, 'leftleg'), wears(dyed, 'leftleg')];
    expect(new Set(now.filter(({ map }) => !map).map(({ color }) => color.getHexString()))).toEqual(new Set(['b80000']));
    expect(now.map((material, i) => material === was[i])).toEqual(was.map(({ map }) => !!map));
  });

  it('wear plain cloth in the colour of their shirt, where they have one: nothing printed is left but the face', async () => {
    const own = (joints: Record<RigBone, THREE.Group>, bone: RigBone) => meshesOf(joints[bone]).filter((mesh) => mesh.parent === joints[bone]);
    const wears = (joints: Record<RigBone, THREE.Group>, bone: RigBone) => own(joints, bone).flatMap(materialsOf) as THREE.MeshStandardMaterial[];
    const colours = (materials: THREE.MeshStandardMaterial[]) => [...new Set(materials.map(({ color }) => color.getHexString()))];
    const look = { headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigrichardstrong00', armColor: 24, handColor: 18, legColor: 28, hipColor: 32 };
    const [knight, folk] = [(await assembleRiggedMinifig(look)).joints, (await assembleRiggedMinifig({ ...look, shirtColor: 20, headgearColor: 36 })).joints];
    expect((['body', 'hips'] as const).map((bone) => wears(knight, bone).some(({ map }) => map))).toEqual([true, true]); // (Richard's mail and belt)
    for (const bone of BONES.filter((bone) => bone !== 'head')) expect(wears(folk, bone).filter(({ map }) => map), bone).toEqual([]);
    expect([colours(wears(folk, 'body')), colours(wears(folk, 'hips')), colours(wears(folk, 'leftleg'))]).toEqual([['f80000'], ['ffffff'], ['20a015']]);
    // his face and his skin are his own, and all the rest of his head is his hat
    const [was, now] = [wears(knight, 'head'), wears(folk, 'head')];
    expect(now.map((material, i) => material === was[i])).toEqual(was.map(({ map, name }) => !!map || name.startsWith('glit018')));
    expect(colours(now.filter((material, i) => material !== was[i]))).toEqual(['303030']);
    // ...and nobody else who has that body is dressed with him
    expect(wears((await assembleRiggedMinifig(look)).joints, 'body').some(({ map }) => map)).toBe(true);
  });

  it.each([['minifiggenericgood00', 1], ['minifigprincessstorm00', 1], ['minifigkingleo00', 1], ['minifigqueenleonora00', 0]])(
    'go bareheaded without a visor, feathers or a crown, but never without a face: %s takes off %i',
    async (name, off) => {
      const heads = await Promise.all([undefined, true].map(async (bareHead) => (await assembleRiggedMinifig({ headDonor: name, bodyDonor: name, bareHead })).joints.head));
      const [all, bare] = heads.map((head) => head.children.filter((part): part is THREE.Mesh => part instanceof THREE.Mesh));
      expect([all.length - bare.length, bare.length]).toEqual([off, 1]);
      expect(materialsOf(bare[0]).some((material) => (material as THREE.MeshStandardMaterial).map)).toBe(true);
    },
  );

  it('are 1.75 m tall, one like the other, and what they wear on their heads comes on top', async () => {
    const tall = async (name: string) => {
      const { group } = await assembleRiggedMinifig(lookOf(name));
      return new THREE.Box3().setFromObject(group, true).max.y;
    };
    const [richard, cedric] = [await tall('minifigrichardstrong03'), await tall('minifigcedricbull00')];
    expect([richard > 1.75, richard < 1.75 + 0.2]).toEqual([true, true]); // (a hat)
    expect(cedric - richard).toBeGreaterThan(0.3); // horns
  });

  it('have the head of one on the body of another, and share their shapes and materials with all of the same look', async () => {
    const mixed = { ...lookOf('minifigkingleo00'), headDonor: 'minifigweezil00' };
    const [one, two] = [await assembleRiggedMinifig(mixed), await assembleRiggedMinifig(mixed)];
    const numbers = (bone: RigBone) => meshesOf(one.joints[bone]).filter((mesh) => mesh.parent === one.joints[bone]).map((mesh) => parseInt(mesh.name, 10));
    expect(numbers('head')).toEqual(table.minifigweezil00.head.parts);
    expect(numbers('body')).toEqual(table.minifigkingleo00.body.parts);
    const [a, b] = [one, two].map(({ group }) => meshesOf(group));
    expect(a.every((mesh, i) => mesh !== b[i] && mesh.geometry === b[i].geometry)).toBe(true);
    const others = b.flatMap(materialsOf);
    expect(a.flatMap(materialsOf).every((material, i) => material === others[i])).toBe(true);
    // each its own joints: one walks while the other stands
    expect(one.joints.leftleg).not.toBe(two.joints.leftleg);
  });

  it('wear the colours of their look on arms, hands, hips and legs, not on what is printed', async () => {
    const { joints } = await assembleRiggedMinifig(lookOf('minifigrichardstrong03'));
    const colours = (bone: RigBone) => meshesOf(joints[bone]).filter((mesh) => mesh.parent === joints[bone])
      .flatMap((mesh) => [mesh.material].flat() as THREE.MeshPhongMaterial[]).filter((material) => !material.map).map((material) => material.color.getHexString());
    for (const [left, right] of [['leftarm', 'rightarm'], ['lefthand', 'righthand'], ['leftleg', 'rightleg']] as const) {
      expect(new Set([...colours(left), ...colours(right)]).size, left).toBe(1);
    }
    expect(colours('leftarm')[0]).not.toBe(colours('lefthand')[0]);
  });

  it('have every bone hung from the one it hangs from, and in each hand a ring to hold with', async () => {
    const { group, joints, grips } = await assembleRiggedMinifig(lookOf('minifigrichardstrong03'));
    for (const bone of BONES) expect(joints[bone].parent, bone).toBe(HANGS_FROM[bone] ? joints[HANGS_FROM[bone]] : group);
    expect([grips.left.parent, grips.right.parent]).toEqual([joints.lefthand, joints.righthand]);
  });

  it.each(['anim_g_fallbackward', 'anim_g_drinkgoblet', 'anim_r_announce', 'anim_c_surprisestartle', 'anim_c_walk'])(
    '%s moves all of a figure, and leaves its limbs at their joints',
    async (name) => {
      const { joints, animator } = await assembleRiggedMinifig(lookOf('minifigrichardstrong03'));
      const at = Object.fromEntries(BONES.map((bone) => [bone, joints[bone].position.clone()])) as Record<RigBone, THREE.Vector3>;
      await animator.play(name, { loop: false });
      let turned = 0;
      for (let k = 0; k < 200; k++) {
        const was = joints.rightarm.quaternion.clone();
        animator.update(1 / CLIP_FPS);
        turned = Math.max(turned, joints.rightarm.quaternion.angleTo(was));
        for (const bone of BONES) {
          expect(joints[bone].quaternion.length(), bone).toBeCloseTo(1, 4);
          expect(joints[bone].position.distanceTo(at[bone]), bone).toBeLessThan(bone === 'hips' ? 1 : 0.08);
        }
      }
      expect(turned).toBeGreaterThan(0.05);
    },
  );
});

describe('two looks', () => {
  it('are told apart by all that a figure is put together from, and not by a name', () => {
    const look = { name: 'Edda', headDonor: 'a', bodyDonor: 'a', armColor: 1, handColor: 1, legColor: 1, hipColor: 1 };
    const others = [
      { headDonor: 'b' }, { bodyDonor: 'b' }, { armColor: 2 }, { handColor: 2 }, { legColor: 2 }, { hipColor: 2 },
      { shirtColor: 2 }, { headgearColor: 2 }, { bareHead: true },
    ].map((other) => lookKey({ ...look, ...other }));
    expect(new Set([lookKey(look), ...others]).size).toBe(10);
    expect(lookKey({ ...look, name: 'Hilda' } as typeof look)).toBe(lookKey(look));
  });
});
