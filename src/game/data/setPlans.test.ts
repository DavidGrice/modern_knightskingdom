// The workshop's plans: the parts of each module of its nine sets, in the order they are set, each with how high it lies
// and about how large it is. The original's sets come in modules and those in parts, but in no order. So one is made of
// what is true of anything that is built: nothing rests on nothing.
//
// Only the models know, and those are not in the repository (public/assets). So a machine that has them measures them, by
// the workshop's own loader, into setPlans.measured.json: `npx vitest run src/game/data/setPlans.test.ts -u`. Everywhere
// else the tests go by what is written there.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { meshesOf } from '@/lib/meshesOf';
import { loadObjOptionalMtl } from '@/lib/obj/load';
import { MODULE_HEIGHT, OBJ_BASE, loadModuleParts, type ModulePlan, type SetPlan } from '@/lib/setBuild';
import file from './setPlans.measured.json';

type Step = ModulePlan['steps'][number];
const plans: Record<string, SetPlan> = file;
const modules = Object.values(plans).flatMap((set) => set.modules);

/** a course of a build: what lies less than this apart is in one */
const COURSE = 0.05;
const course = ({ baseY }: Step): number => Math.round(baseY / COURSE);

describe('the plan of a module', () => {
  it.each(modules)('$asset goes up from the ground, course by course, to its full height', ({ steps }) => {
    const courses = steps.map(course);
    expect(courses[0]).toBe(0);
    expect(courses).toEqual([...courses].sort((a, b) => a - b));
    expect(Math.max(...steps.map((s) => s.topY))).toBeCloseTo(MODULE_HEIGHT, 2);
    for (const { name, baseY, topY, vol } of steps) expect([name, topY >= baseY, vol > 0]).toEqual([name, true, true]);
    expect(new Set(steps.map((s) => s.name)).size).toBe(steps.length);
  });
});

/** the parts of a module as the workshop draws them, in the order they are set: course by course, and in each from the
 *  middle outwards, so that every part lands beside something that stands */
async function measured(asset: string): Promise<Step[]> {
  const names = meshesOf((await loadObjOptionalMtl(`${OBJ_BASE}/`, asset))!).map(({ name }) => name);
  const parts = (await loadModuleParts(asset, { asset, steps: names.map((name) => ({ name, baseY: 0, topY: 0, vol: 0 })) }))!;
  const to3 = (n: number): number => Math.round(n * 1000) / 1000 + 0;
  return parts.map(({ name, object }) => {
    const box = new THREE.Box3().setFromObject(object), { x, y, z } = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3());
    return { step: { name, baseY: to3(box.min.y), topY: to3(box.max.y), vol: Math.max(0.001, to3(x * y * z)) }, out: Math.hypot(to3(middle.x), to3(middle.z)) };
  }).sort(({ step: a, out: outA }, { step: b, out: outB }) => (
    course(a) - course(b) || (Math.abs(outA - outB) > 0.02 ? outA - outB : a.name.localeCompare(b.name))
  )).map(({ step }) => step);
}

describe('the models themselves', () => {
  it.skipIf(!modules.every(({ asset }) => hasFile(`${OBJ_BASE}/${asset}.obj`)))('are as they were measured', async () => {
    const sets = await Promise.all(Object.entries(plans).map(async ([number, { name, faction, modules: its }]) => {
      const written = await Promise.all(its.map(async ({ asset }) => {
        const steps = (await measured(asset)).map((step) => `   ${JSON.stringify(step)}`);
        return `  {"asset": ${JSON.stringify(asset)}, "steps": [\n${steps.join(',\n')}\n  ]}`;
      }));
      return ` ${JSON.stringify(number)}: {"name": ${JSON.stringify(name)}, "faction": ${JSON.stringify(faction)}, "modules": [\n${written.join(',\n')}\n ]}`;
    }));
    await expect(`{\n${sets.join(',\n')}\n}\n`).toMatchFileSnapshot('./setPlans.measured.json');
  });
});
