// What Richard's challenges stand on their grounds: that nothing harms it, that the engines go when the road is wanted and once
// the challenge is over, and that none of it is set down in something the player has built.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { shotAt } from '@/testing/siege';
import { campaignEnginesToStand, campaignEnginesToTake, campaignModel } from './campaign';
import { joustChallengeState } from './challengeModes';
import { hasRoomAt } from './challengeGrounds/room';
import { BUILDABLES, footprintsMeet, isRichards, sizeFor } from './data/buildables';
import { CAMPAIGN, CAMPAIGN_BEATS } from './data/campaign';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { burst } from './siege';
import { useGameStore } from './store/gameStore';
import { startTrial } from './trials';
import type { PlacedBuilding } from './types';

const GROUNDS = Object.keys(CAMPAIGN).filter((ground) => CAMPAIGN[ground].engines), IV = 'challenge-4', V = 'challenge-5', VI = 'challenge-6';
const over = (ground: string) => ({ [ground]: CAMPAIGN_BEATS[ground].length });
const spotOf = (ground: string, { x, z }: { x: number; z: number }) => ({ x: WORLD_DESTINATION_BY_ID[ground].origin.x + x, z: WORLD_DESTINATION_BY_ID[ground].origin.z + z });
const mine = (ground: string, at: { x: number; z: number }, type = 'stonewall'): PlacedBuilding => ({ id: `mine ${at.x} ${at.z}`, type, ...spotOf(ground, at), y: 0, rot: 0, built: 1, world: ground });
const types = (all: readonly { type: string }[]) => all.map(({ type }) => type);
/** the things of a ground as its challenge stands them */
const stand = (ground: string) => {
  game().standPieces(ground, campaignEnginesToStand(ground, {}, game().buildings).map((e) => ({ ...e, y: 0 })));
  return game().buildings.filter((b) => b.world === ground && isRichards(b.type));
};

beforeEach(() => { begin({ nodes: [], buildings: [], villagers: [] }); });
afterEach(() => { joustChallengeState.active = false; });

it('they are what the challenges stand there, and nothing else is', () => {
  expect(types(BUILDABLES.filter(({ id }) => isRichards(id)).map(({ id }) => ({ type: id }))).sort())
    .toEqual(types(GROUNDS.flatMap((ground) => CAMPAIGN[ground].engines!)).sort());
});

describe('nothing harms them', () => {
  it.each(GROUNDS)('at %s: no shot, no blow, and nobody takes them down', (ground) => {
    useGameStore.setState({ destination: ground });
    const his = stand(ground), wall = mine(ground, { x: 60, z: -100 });
    useGameStore.setState({ buildings: [...his, wall] });
    for (const { x, z } of his) for (let n = 0; n < 10; n++) burst(shotAt(x, z, { world: ground }));
    for (const { id } of his) {
      game().damageBuilding(id, 1e6, 'was knocked down', true);
      game().removeBuilding(id);
    }
    expect(game().buildings).toEqual([...his, wall]);
    // (the tool that takes down all that is on a patch of ground leaves them, and says no more than it does)
    useGameStore.setState({ demolishRect: { minX: -1e5, maxX: 1e5, minZ: -1e5, maxZ: 1e5 } });
    expect(game().demolishPreview().ids).toEqual([wall.id]);
    game().demolishArea();
    expect(game().buildings).toEqual(his);
  });
});

describe('once the challenge is over', () => {
  it('the cannon and the catapult go as soon as the player is some way off, and do not come back', () => {
    const his = stand(IV), ids = his.map(({ id }) => id), [cannon] = his;
    expect(campaignEnginesToTake(IV, over(IV), his, cannon)).toEqual([]);
    expect(campaignEnginesToTake(IV, over(IV), his, { x: cannon.x + 60, z: cannon.z })).toEqual(ids);
    expect(campaignEnginesToTake(IV, {}, his, { x: cannon.x + 60, z: cannon.z })).toEqual([]);
    expect(campaignEnginesToStand(IV, over(IV), [])).toEqual([]);
  });

  it('the jail and the workbenches stay, and stand again in a game that has lost them', () => {
    for (const ground of [V, VI]) {
      const his = stand(ground);
      expect(campaignEnginesToTake(ground, over(ground), his, { x: 0, z: 0 })).toEqual([]);
      expect(types(campaignEnginesToStand(ground, over(ground), []))).toEqual(types(his));
    }
  });
});

it('the road is clear for the ring riding, and the engines are back after it', () => {
  const his = stand(IV);
  startTrial(IV);
  expect(campaignEnginesToTake(IV, {}, his, his[0])).toEqual(his.map(({ id }) => id));
  expect(campaignEnginesToStand(IV, {}, [])).toEqual([]);
  joustChallengeState.active = false;
  expect(types(campaignEnginesToStand(IV, {}, []))).toEqual(types(his));
});

describe('none is set down in what the player has built', () => {
  const meets = (a: { type: string; rot: number; x: number; z: number }, b: PlacedBuilding) => footprintsMeet(a, sizeFor(a.type, a.rot), b, sizeFor(b.type, b.rot));

  it('but on the nearest free spot beside it, apart from one another and from Richard', () => {
    for (const ground of GROUNDS) {
      const { engines, cast } = CAMPAIGN[ground], built = engines!.map((e) => mine(ground, e)), wanted = campaignEnginesToStand(ground, {}, built, hasRoomAt(ground));
      expect(types(wanted)).toEqual(types(engines!));
      wanted.forEach((e, n) => {
        const own = spotOf(ground, engines![n]), off = Math.hypot(e.x - own.x, e.z - own.z);
        expect(built.some((b) => meets(e, b)), e.type).toBe(false);
        expect(off).toBeGreaterThan(0);
        expect(off).toBeLessThanOrEqual(12);
        for (const other of wanted) if (other !== e) expect(meets(e, { ...other, id: '' } as PlacedBuilding)).toBe(false);
        for (const who of Object.values(cast)) expect(Math.hypot(e.x - spotOf(ground, who).x, e.z - spotOf(ground, who).z)).toBeGreaterThan(1.5);
      });
    }
  });

  it('nor is the jail that is painted at the sixth', () => {
    const model = CAMPAIGN[VI].model!, wall = mine(VI, model), at = campaignModel(VI, {}, [wall])!;
    expect(campaignModel(VI, {}, [])).toMatchObject(spotOf(VI, model));
    expect(meets({ type: 'c6_jail', rot: 2, ...at }, wall)).toBe(false);
  });

  it('and where there is no room near by it is on its own spot after all', () => {
    const [jail] = CAMPAIGN[V].engines!, all = Array.from({ length: 400 }, (_, n) => mine(V, { x: jail.x + (n % 20 - 10) * 2, z: jail.z + (Math.floor(n / 20) - 10) * 2 }));
    expect(campaignEnginesToStand(V, {}, all)[0]).toMatchObject(spotOf(V, jail));
  });
});
