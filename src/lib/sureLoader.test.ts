import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorLog } from './errorLog';
import { fold } from './fold';
import { meshesOf } from './meshesOf';
import { groupOf, movingPartsOf, namedBy, throwings } from './movingParts';
import { standUpright } from './obj/standUpright';
import { AGAIN_AFTER } from './persist';
import { SureLoader } from './sureLoader';
import { LOTS } from '@/game/realm/plan';
import { visitedBake } from '@/game/templateBake';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';

/** an empty model file (.glb) */
function emptyFile(): ArrayBuffer {
  const json = '{"asset":{"version":"2.0"},"scene":0,"scenes":[{}]}'.padEnd(52), file = Buffer.alloc(20 + json.length);
  file.write('glTF', 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(json.length, 12);
  file.write(`JSON${json}`, 16);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
}
const answers = (status: number) => Object.assign(new Error(`answered ${status}`), { response: new Response(null, { status }) });

describe('a model whose file will not come', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  /** has a model loaded, whose file comes as `each` says: how it fails, or null if it is there */
  async function loaded(url: string, each: (nth: number) => unknown) {
    let asked = 0;
    vi.spyOn(THREE.FileLoader.prototype, 'load').mockImplementation((_, onLoad, __, onError) => {
      const wrong = each(asked++);
      if (wrong) onError?.(wrong); else onLoad?.(emptyFile());
    });
    const coming = new SureLoader().loadAsync(url);
    for (const wait of AGAIN_AFTER) await vi.advanceTimersByTimeAsync(wait);
    return { model: (await coming).scene, asked };
  }

  it('is asked for again when the connection was lost, and then is there', async () => {
    const { model, asked } = await loaded('/assets/props/one.glb', (nth) => (nth < 2 ? new TypeError('Failed to fetch') : null));
    expect([asked, !!model.userData.standIn]).toEqual([3, false]);
  });

  it('is nothing to be seen in the end, and the log says which it was', async () => {
    const { model, asked } = await loaded('/assets/props/two.glb', () => answers(503));
    expect([asked, model.userData.standIn, errorLog.at(-1)!.kind]).toEqual([3, true, 'model /assets/props/two.glb']);
  });

  it('is asked for only once when there is no such file, or none that can be read', async () => {
    expect((await loaded('/assets/props/three.glb', () => answers(404))).asked).toBe(1);
    vi.spyOn(THREE.FileLoader.prototype, 'load').mockImplementation((_, onLoad) => onLoad?.(new ArrayBuffer(40)));
    const coming = new SureLoader().loadAsync('/assets/props/four.glb');
    for (const wait of AGAIN_AFTER) await vi.advanceTimersByTimeAsync(wait);
    expect((await coming).scene.userData.standIn).toBe(true);
  });

  it('can be stood up and folded as any other, and is a point on the ground', async () => {
    const { model } = await loaded('/assets/props/five.glb', () => answers(404));
    const stood = fold(new THREE.Group().add(standUpright('five', model.clone(true)))), box = new THREE.Box3().setFromObject(stood);
    expect([...box.min.toArray(), ...box.max.toArray()].map(Math.abs)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(meshesOf(stood)).toHaveLength(1);
  });

  it('has all that moves on it, for whoever moves it', async () => {
    const name = 'oc6098-2', { model } = await loaded(`/assets/props/buildings/${name}.glb`, () => answers(404));
    const { moves } = movingPartsOf(name)!, stood = fold(new THREE.Group().add(standUpright(name, model.clone(true))));
    for (const part of moves) expect(groupOf(stood, part)).toBeDefined();
    expect(meshesOf(namedBy(`/assets/props/buildings/${name}.glb#gate`, model))).not.toHaveLength(0);
    const engine = 'c3_cannon', { model: cannon } = await loaded(`/assets/props/buildings/${engine}.glb`, () => answers(404));
    for (const { load } of throwings(movingPartsOf(engine)!)) expect(groupOf(cannon, load)).toBeDefined();
    // a part that is cut out of a model though nothing moves there
    const { model: stair } = await loaded('/assets/props/buildings/oc6096-5.glb', () => answers(404));
    expect(namedBy('/assets/props/buildings/oc6096-5.glb#ladder', stair)).toBe(stair);
  });

  it('can be a landscape too: a bare meadow to the edge of its lot', async () => {
    const { model } = await loaded('/assets/worlds/template-01.glb', () => answers(404));
    const { halfX, halfZ } = LOTS['template-01'];
    const { land, rest, trees } = visitedBake(model, WORLD_DESTINATION_BY_ID['template-01']), { min, max } = new THREE.Box3().setFromObject(land);
    expect([min.x, max.x, min.z, max.z].map(Math.round)).toEqual([-halfX, halfX, -halfZ, halfZ]);
    expect([min.y, max.y].map(Math.abs).every((y) => y < 1e-6)).toBe(true);
    expect([rest.children, trees]).toEqual([[], []]);
  });
});
