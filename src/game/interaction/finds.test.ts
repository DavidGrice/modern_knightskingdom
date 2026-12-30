// The two errands that send somebody out to find something: Cedric's banner on his new walls, and the rose in the Crypt.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { roseIn } from '../brickwork/floors';
import { BANNER_AT, BANNER_WATCH, FINDS, type FindId } from '../data/finds';
import { giverOfHall } from '../data/quests/hall';
import { sideQuestOffers, sideQuestsOf } from '../data/quests/resolve';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { bannerWatchDirector } from '../directors/campGuards';
import { DUNGEON_UNLOCK_QUEST, dungeonState, generateDungeonLayout } from '../dungeon';
import { mountGround, unmountGround } from '../ground';
import { standingOf } from '../mosaic/makings';
import { levelsOf } from '../mosaic/mosaic';
import { stonesLeft } from '../mosaic/stones';
import { sceneryIn } from '../scenery';
import { useGameStore } from '../store/gameStore';
import { findTarget } from './findTarget';
import { performAction, type ActionCtx } from './performAction';
import type { Target } from './types';

let told: string[] = [];
/** what is offered to somebody at a spot, who looks at another */
function offered(at: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): Target | null {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(at.x, at.y + 1.6, at.z);
  camera.lookAt(to.x, to.y, to.z);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
}
const act = (t: Target) => {
  const talkCooldown = { current: 0 };
  performAction({ pos: { current: new THREE.Vector3() }, talkCooldown } as unknown as ActionCtx, t, game());
  expect(talkCooldown.current).toBeGreaterThan(0); // (the key is still down)
};
const planOf = (thing: 'bull' | 'rose') => standingOf(game().mosaic, levelsOf(game().xp), game().inventory, game().completedSideQuests, thing).is;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [] });
  useGameStore.setState({ notify: (text) => { told.push(text); }, completedQuests: [DUNGEON_UNLOCK_QUEST], completedSideQuests: ['k_iron_levy', 'q_flowers'], allegiance: 20 });
  told = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  unmountGround();
  dungeonState.layout = null;
});

it('each is asked for by the errand that is named with it', () => {
  for (const [id, { errand }] of Object.entries(FINDS)) {
    expect(sideQuestsOf(giverOfHall(errand)).find((quest) => quest.id === errand)).toMatchObject({ kind: 'find', target: id as FindId, need: 1 });
  }
});

describe("Cedric's banner", () => {
  const GROUND = 7.358, at = (ahead: number) => ({ x: BANNER_AT.x, y: GROUND, z: BANNER_AT.z - ahead }), chest = { ...at(0), y: GROUND + 1.3 };
  const flies = () => sceneryIn(BANNER_AT.world).some(({ x, z }) => x === BANNER_AT.x && z === BANNER_AT.z);
  beforeEach(() => {
    const { origin } = WORLD_DESTINATION_BY_ID[BANNER_AT.world];
    mountGround(BANNER_AT.world, plate(origin.x, GROUND, origin.z, 330, 0));
    useGameStore.setState({ destination: BANNER_AT.world });
  });

  it('flies for all to see, and is taken down only by one whom the King has sent', () => {
    expect([flies(), offered(at(2.4), chest)?.kind]).toEqual([true, 'travel_return']);
    game().acceptSideQuest('king', 'k_banner');
    expect(offered(at(2.4), chest)).toMatchObject({ kind: 'find', id: 'cedricsBanner', label: 'Take down the red banner', actionable: true });
    expect([offered(at(6), chest)?.kind, offered(at(2.4), { ...at(9), y: GROUND + 1.3 })?.kind]).toEqual(['travel_return', 'travel_return']);
    act(offered(at(2.4), chest)!);
    expect([flies(), told.at(-1), offered(at(2.4), chest)?.kind]).toEqual([false, 'Errand done! Tell King Leo.', 'travel_return']);

    const before = stonesLeft(game().mosaic, levelsOf(game().xp), 'smithing');
    expect(planOf('bull')).toBe('later');
    game().turnInSideQuest();
    expect(told).toContain("You have the plan of the picture of Cedric's Bull, 40 loose stones for combat and 40 loose stones for smithing now ({skills}).");
    expect([planOf('bull'), stonesLeft(game().mosaic, levelsOf(game().xp), 'smithing') - before, flies()]).toEqual(['short', 40, false]);
  });

  it('flies again if the errand is given up', () => {
    game().acceptSideQuest('king', 'k_banner');
    act(offered(at(2.4), chest)!);
    game().abandonSideQuest();
    expect(flies()).toBe(true);
    game().acceptSideQuest('king', 'k_banner');
    expect(offered(at(2.4), chest)?.kind).toBe('find');
  });

  it('is asked for of nobody who leans to Cedric', () => {
    const asked = (allegiance: number) => sideQuestOffers('king', ['k_iron_levy'], [DUNGEON_UNLOCK_QUEST], allegiance).some(({ id }) => id === 'k_banner');
    expect([asked(-20), asked(0), asked(20)]).toEqual([false, false, true]);
  });

  it('has two of his men by it while somebody is out for it, and others a minute later', () => {
    const list: { mob: { state: string; homeX: number; homeZ: number } }[] = [], timer = { current: 0 };
    const tick = (many = 1) => { for (let i = 0; i < many; i++) bannerWatchDirector(game(), list as never, (_, homeX, homeZ) => { list.push({ mob: { state: 'idle', homeX, homeZ } }); return undefined as never; }, timer); };
    tick(90);
    expect(list).toEqual([]);
    game().acceptSideQuest('king', 'k_banner');
    tick();
    expect(list.map(({ mob }) => [mob.homeX, mob.homeZ])).toEqual(BANNER_WATCH.map(({ x, z }) => [x, z]));
    tick(90);
    list.pop();
    tick(90);
    expect(list).toHaveLength(1); // (one of them is still there)
    list.length = 0;
    tick();
    expect(list).toHaveLength(2);
    list.length = 0;
    tick(59);
    expect(list).toEqual([]);
    tick();
    expect(list).toHaveLength(2);
    list.length = 0;
    for (const over of [{ defeatedCedric: true }, { defeatedCedric: false, alliance: 'cedric' as const }, { alliance: null, sideQuest: { ...game().sideQuest!, have: 1 } }]) {
      useGameStore.setState(over);
      tick(90);
      expect(list).toEqual([]);
    }
  });
});

describe('The sunken rose', () => {
  it('is drawn by one who stands on it once its guardian is beaten, and brings the plan of the Floor of the Rose', () => {
    const layout = generateDungeonLayout(), room = layout.rooms.find(({ isBoss }) => isBoss)!, far = roseIn(room);
    dungeonState.layout = layout;
    useGameStore.setState({ destination: 'dungeon' });
    const on = (x: number) => { const t = offered({ x: room.cx + x, y: 0, z: room.cz }, { x: room.cx + 30, y: 1, z: room.cz }); return t?.kind === 'find' ? [t.label, t.actionable] : null; };
    room.cleared = true;
    expect(on(0)).toBeNull();
    game().acceptSideQuest('queen', 'q_rose');
    expect([on(0), on(far - 0.1), on(far + 0.1)]).toEqual([['Draw the rose', true], ['Draw the rose', true], null]);
    room.cleared = false;
    expect(on(0)).toEqual(['Defeat the guardian first', false]);
    room.cleared = true;
    act(offered({ x: room.cx, y: 0, z: room.cz }, { x: room.cx, y: 0, z: room.cz + 1 })!);
    expect([told.at(-1), on(0), planOf('rose')]).toEqual(['Errand done! Tell Queen Leonora.', null, 'later']);
    game().turnInSideQuest();
    expect([planOf('rose'), game().inventory]).toEqual(['short', { stone: 14 }]);
  });
});
