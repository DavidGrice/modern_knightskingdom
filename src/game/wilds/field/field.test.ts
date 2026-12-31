// The Builders' Field as one walks in it: up the steps to the high table, and what each table offers.
import { beforeEach, describe, expect, it } from 'vitest';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { LOTS } from '../../realm/plan';
import { bricksSolidIn } from '../../ownPlaces';
import { deedsHere, doDeed } from '../deeds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { atTable } from './now';
import { HIGH_TABLE, TABLES } from './plan';

const PLACE = 'builders-field', LOT = LOTS[PLACE];
beforeEach(() => { begin({ destination: PLACE }); });

describe("the Builders' Field", () => {
  it('has steps by which one gets from the court up to the table on the great brick', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z }));
    const up = walkFrom(solids, { x: -90, z: -70, w: 150, d: 130 }, { x: -10, z: 0 }, (x, z) => wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD));
    const { x, z } = TABLES.crown;
    expect(up(x + 9, z)).toBeCloseTo(HIGH_TABLE.up * PLATE, 2);
    for (const id of ['gate', 'tower'] as const) expect(up(TABLES[id].x - 9, TABLES[id].z) ?? (id === 'gate' ? up(5, 22) : undefined)).toBeDefined();
  });

  it('offers a riddle at each of its three tables, until that is solved', () => {
    expect(deedsHere(game()).map(({ t }) => t.label)).toEqual(['Look at the riddle of the Gate', 'Look at the riddle of the Tower', 'Look at the riddle of the Crown']);
    doDeed('tower', game());
    expect([atTable.id, game().panel]).toEqual(['tower', 'riddle']);
    begin({ destination: PLACE, places: { ...game().places, riddles: ['tower'] } });
    expect(deedsHere(game()).map(({ t }) => t.id)).toEqual(['gate', 'crown']);
    doDeed('tower', game());
    expect(game().panel).toBe('none');
    begin();
    expect(deedsHere(game())).toEqual([]);
  });
});
