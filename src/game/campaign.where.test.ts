// Where the step under way of a challenge of Richard's is to be done, for the map (campaign.ts, `campaignWhere`).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildChallengeState } from './buildChallenge';
import { campaignMark, campaignWhere } from './campaign';
import { asideOf, clearMarch, MARCH_SECONDS, marchState, stepMarch } from './campaignMarch';
import { towerState } from './campaignSiege';
import { CAMPAIGN, CAMPAIGN_BEATS, type CampaignTrigger } from './data/campaign';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import type { PlacedBuilding } from './types';

const piece = (type: string, x: number, z: number, world: string) => ({ id: `${type} ${x}`, type, x, z, rot: 0, hp: 1, maxHp: 1, world }) as PlacedBuilding;
const none = { active: false, ground: null, wrecked: false, x: 0, z: 0 };
beforeEach(() => { Object.assign(towerState, none); buildChallengeState.active = false; });
afterEach(() => { Object.assign(towerState, none); buildChallengeState.active = false; });

/** every beat of every challenge that waits for something: its ground, its number, and what for */
const waits = Object.keys(CAMPAIGN).flatMap((ground) => (
  CAMPAIGN_BEATS[ground].flatMap((beat, n) => ('wait' in beat ? [{ ground, n, wait: beat.wait }] : []))
));
const of = (kind: string) => waits.filter(({ wait }) => kind in wait);
const where = ({ ground, n }: { ground: string; n: number }, buildings: PlacedBuilding[] = []) => campaignWhere(ground, { [ground]: n }, buildings);
/** a spot of a ground's script, in the world */
const spot = (ground: string, { x, z }: { x: number; z: number }) => { const { origin } = WORLD_DESTINATION_BY_ID[ground]; return { x: origin.x + x, z: origin.z + z }; };
const asked = (wait: CampaignTrigger, kind: string) => (wait as unknown as Record<string, never>)[kind];

describe('where the step under way is to be done', () => {
  it('is known for each kind of thing that a challenge asks for', () => {
    for (const kind of ['reach', 'talk', 'act', 'build', 'place', 'man', 'fire', 'down', 'set', 'paint', 'jailed']) expect(of(kind).length, kind).toBeGreaterThan(0);
  });

  it('is the place to be reached, whoever is to be spoken to, the gate that is to be worked, the bench', () => {
    for (const { ground, n, wait } of of('reach')) expect(where({ ground, n })).toEqual(spot(ground, asked(wait, 'reach')));
    for (const { ground, n, wait } of of('talk')) expect(where({ ground, n })).toEqual(spot(ground, CAMPAIGN[ground].cast[asked(wait, 'talk') as string]!));
    for (const { ground, n, wait } of of('act')) expect(where({ ground, n })).toEqual(spot(ground, CAMPAIGN[ground].gates![asked(wait, 'act') as 'drawbridge']));
    for (const { ground, n } of [...of('set'), ...of('paint')]) expect(where({ ground, n })).toEqual(spot(ground, CAMPAIGN[ground].bench!));
  });

  it('is the site of a piece, the same that is marked on the ground, or nowhere if it may be built anywhere', () => {
    for (const { ground, n, wait } of [...of('build'), ...of('place')]) {
      const mark = campaignMark(ground, { [ground]: n }), site = (wait as { site?: { x: number; z: number } }).site;
      expect(where({ ground, n })).toEqual(site ? spot(ground, site) : null);
      expect(where({ ground, n })).toEqual(mark && { x: mark.x, z: mark.z });
    }
  });

  it('is the engine that is to be manned or fired, wherever it has been pushed to, and only one of this ground', () => {
    for (const { ground, n, wait } of [...of('man'), ...of('fire')]) {
      const type = ('man' in wait ? wait.man : asked(wait, 'fire')) as string;
      expect(where({ ground, n })).toBeNull();
      expect(where({ ground, n }, [piece(type, 5, 6, 'template-01'), piece('torch', 1, 1, ground)])).toBeNull();
      expect(where({ ground, n }, [piece(type, 5, 6, 'template-01'), piece(type, 70, 80, ground)])).toEqual({ x: 70, z: 80 });
    }
  });

  it('is the tower where it has rolled to by now', () => {
    const [down] = of('down');
    expect(where(down)).toBeNull();
    Object.assign(towerState, { active: true, ground: down.ground, x: 12, z: 34 });
    expect(where(down)).toEqual({ x: 12, z: 34 });
    towerState.ground = 'challenge-2';
    expect(where(down)).toBeNull();
  });

  it('is beside the jail that they have raised, and its site again if it is there no more', () => {
    const [jailed] = of('jailed'), [cell] = waits.filter(({ ground, wait }) => ground === jailed.ground && 'build' in wait && wait.given);
    const type = asked(cell.wait, 'build') as string, site = spot(cell.ground, (cell.wait as { site: { x: number; z: number } }).site);
    const jail = piece(type, site.x + 0.5, site.z, jailed.ground);
    expect(where(jailed, [jail])).toEqual({ x: site.x - 4.5, z: site.z + 5 }); // (its door is on its south side)
    expect(where(jailed)).toEqual(site); // (it is asked for once more)
  });

  it.each([0, 1, 2, 3] as const)('and whoever stands about there, or passes by it, does not hold up those who come to that jail (turned %i times)', (rot) => {
    const jail = { ...piece('c6_jail', 100, 50, 'challenge-6'), rot }, { x, z } = asideOf(jail);
    /** whether the march is over in the time it takes, with the player so far from that place */
    const over = (dx: number, dz: number) => {
      clearMarch();
      for (let t = 0; t < MARCH_SECONDS + 1; t += 0.05) stepMarch('challenge-6', { jail, shut: false }, { x: x + dx, z: z + dz }, false, 0.05, () => {});
      return marchState.shut;
    };
    for (let i = 0; i < 12; i++) expect([i, over(2.5 * Math.cos(i * 0.52), 2.5 * Math.sin(i * 0.52))]).toEqual([i, true]);
    expect(over(0, 0)).toBe(true);
    expect(over(jail.x - x, jail.z - z)).toBe(false); // (in the jail itself they stand in his way)
    clearMarch();
  });

  it('is nowhere while something is said, while a trial holds the challenge, once it is done, and at any other place', () => {
    const [first] = waits, { ground } = first, said = CAMPAIGN_BEATS[ground].findIndex((beat) => !('wait' in beat));
    expect(where(first)).not.toBeNull();
    expect([where({ ground, n: said }), where({ ground, n: CAMPAIGN_BEATS[ground].length }), campaignWhere(null, {}, []), campaignWhere('template-01', {}, [])]).toEqual([null, null, null, null]);
    const [build] = waits.filter((one) => one.ground === 'challenge-1');
    expect(where(build)).not.toBeNull();
    buildChallengeState.active = true;
    expect(where(build)).toBeNull();
  });
});
