import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { ROUND } from '../captains';
import type { Way } from '../combat/ways';
import { somebody } from '../encounters/people';
import { CAPTAINS, TITLES } from './captains';
import { NPCS } from './npcs';
import { HIDEOUTS } from './hideouts';
import { RANKS } from './ranks';
import { LATER_NAMES, VILLAGER_NAMES } from './villagers';

const everybody = Object.values(CAPTAINS).flat();

describe('the bands\' captains', () => {
  it('are led by, in this order: a save keeps no more of them than their place, so nobody may ever change theirs', () => {
    expect(Object.fromEntries(Object.entries(CAPTAINS).map(([band, all]) => [band, all.map((c) => c.name).join(', ')]))).toMatchInlineSnapshot(`
      {
        "broken_lances": "Hugh Rust, Griselda Flint, Fulk Halfhelm, Drogo Blackmail, Isolde Cinder, Ranulf Crookspear, Baldric Dent, Mabel Hammer, Eustace Lackpenny, Gervase Splinter, Hildegard Stone, Walter Wormwood, Warin Scar, Cecily Quick, Bertram Boarshead, Guy Gallows, Agatha Sparks, Maynard Potlid, Bertha Thunder, Grimbald Backstep",
        "reed_wolves": "Ulf Longtooth, Edith Adder, Barnaby Bog, Wulfric Graymane, Agnes Heron, Perkin Leech, Thurstan Mudboots, Sibyl Fenlight, Reynard Reedcutter, Tib Eelhand, Hawise Nightjar, Godric Graywater, Osbert Croak, Winifred Snare, Leofric Otter, Ivo Mire, Ursula Wolfskin, Humphrey Puddle, Aldred Thornback, Elspeth Rushlight",
      }
    `);
  });

  it('are there for every band, as many as go round before a name comes again', () => {
    expect(Object.keys(CAPTAINS).sort()).toEqual(HIDEOUTS.map((h) => h.id).sort());
    for (const all of Object.values(CAPTAINS)) expect(all.length).toBeGreaterThanOrEqual(ROUND);
    expect(TITLES).toHaveLength(5);
    expect(TITLES.filter((title) => RANKS.some((rank) => rank.name === title))).toEqual([]); // the player's own
  });

  it('are nobody else: no two have a name or a first name in common, nor one with a villager, a traveler or anybody of the court', () => {
    const first = (name: string) => name.split(' ')[0];
    const names = everybody.map((c) => first(c.name));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    const rnd = mulberry32(1), travelers = Array.from({ length: 400 }, () => somebody(rnd).name);
    const known = new Set([...VILLAGER_NAMES, ...LATER_NAMES, ...travelers, ...NPCS.map((n) => first(n.name))]);
    expect(names.filter((n) => known.has(n))).toEqual([]);
  });

  it('look like nobody else: no two of a band are dressed the same, and none has the lion or the bull on them', () => {
    for (const all of Object.values(CAPTAINS)) {
      const looks = all.map(({ look: { name: _, ...look }, arms }) => JSON.stringify([look, arms]));
      expect(new Set(looks).size).toBe(all.length);
    }
    const houses = ['minifigkingleo', 'minifiggenericgood', 'minifiggenericbad', 'minifigcedric', 'minifigweezil'];
    expect(everybody.filter((c) => houses.some((h) => c.look.bodyDonor.startsWith(h))).map((c) => c.name)).toEqual([]);
  });

  it('fight each in their own way: with a shield that is held up, with spells, as cowards, and most of them just so', () => {
    for (const all of Object.values(CAPTAINS)) {
      const many = (way?: Way) => all.filter((c) => c.way === way).length;
      expect([many('shield'), many('spell'), many('coward'), many()].every((n) => n >= 3)).toBe(true);
      for (const { name, way, arms } of all) {
        expect([arms.shield, arms.weapon === 'spell'], name).toEqual([way === 'shield', way === 'spell']);
      }
    }
  });

  it('are men and women, told apart by who they are and how they look alike', () => {
    const women = everybody.filter((c) => c.woman);
    expect(women.length).toBeGreaterThanOrEqual(12);
    expect(women.every((c) => /queenleonora|princessstorm/.test(c.look.headDonor))).toBe(true);
    expect(everybody.filter((c) => !c.woman).some((c) => /queenleonora|princessstorm/.test(c.look.headDonor))).toBe(false);
  });
});
