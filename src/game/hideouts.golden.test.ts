import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { useEnemyStore } from '@/game/combat';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { raiderLadderState } from '@/game/raiderLadder';
import { raiderRamState } from '@/game/raiderRam';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { raidDirector } from './directors/raidDirector';
import { raidChance, raidDue } from './directors/raidTiming';
import { raidActive, raidCooldown, raidForce, raidLost, raidPlan } from './directors/state';
import { effectiveCaravanRisk } from './data/caravan';
import { poisForDestination } from './data/npcs';
import { QUESTS } from './data/quests';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { settlementRaidCooldownMs, settlementRaidMaxLive, settlementRaidState, settlementRaiderKinds, tickSettlementRaid } from './settlementRaid';
import type { WaveDeps } from './waveDefense';
import { gameClock } from './clock';

// G-15a · goldens, written and run on the unchanged base (wave 76.5's merge) before the outlaws' hideouts: with both
// bands at strength 0 — a fresh game, or a save from before them — every number here stays as it was, to the bit. The
// few changed on purpose say so where they changed.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const HOURS = [...Array(24).keys()];
let notes: string[] = [];
const quiet = () => useGameStore.setState({ notify: (text: string) => { notes.push(text); } } as never);

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(audio, 'playOnDemand').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  quiet();
});
afterEach(() => { vi.restoreAllMocks(); worldEnv.night = 0; });

describe('golden: when a raid sets out', () => {
  it("each hour's chance, and the days and hours of the first sixty days a raid is due", () => {
    expect(HOURS.map((h) => raidChance(h))).toMatchInlineSnapshot(`
      [
        0.04736842105263158,
        0.04736842105263158,
        0.04736842105263158,
        0.04736842105263158,
        0.037894736842105266,
        0.018947368421052633,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.009473684210526316,
        0.028421052631578948,
        0.09473684210526316,
        0.09473684210526316,
        0.09473684210526316,
        0.0663157894736842,
        0.0663157894736842,
        0.056842105263157895,
        0.056842105263157895,
      ]
    `);
    const due = [...Array(60).keys()].flatMap((d) => HOURS.filter((h) => raidDue(d, h)).map((h) => `${d}.${h}`));
    expect(due.join(' ')).toMatchInlineSnapshot(`"1.21 1.23 2.0 3.3 5.3 6.17 6.18 7.20 9.18 10.8 13.2 13.4 13.21 15.18 16.17 17.0 18.3 20.15 21.1 21.18 23.17 25.0 26.0 27.17 27.22 28.16 34.3 36.15 36.17 36.20 36.23 37.19 41.8 41.17 41.18 42.23 43.1 43.3 45.17 47.17 49.16 50.1 50.19 54.1 54.19 55.0 55.4 55.23 57.4 58.17 58.20 59.0"`);
  });
});

/** one home raid, from the horn to its raiders' arrival, the dice rolled from `seed` throughout: who leads, how many,
 *  the thieves among them, the ram and the ladder, the dice used, and what was said */
function raid(seed: number) {
  useEnemyStore.getState().clear();
  raidActive.current = false;
  raidCooldown.current = 0;
  Object.assign(raidPlan, { sides: [], incoming: 0 });
  raiderRamState.active = false;
  raiderLadderState.active = false;
  notes = [];
  raidForce.current = true;
  const rnd = mulberry32(seed);
  vi.spyOn(Math, 'random').mockImplementation(rnd);
  const tick = () => raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
  do tick(); while (raidPlan.incoming > 0);
  const r = useEnemyStore.getState().enemies.filter((e) => e.raid);
  const kinds = r.map((e) => e.kind + (e.thief ? '$' : '')).join('+');
  return { kinds, ram: raiderRamState.active, ladder: raiderLadderState.active, next: rnd(), notes: [...notes] };
}

describe('golden: the raid on the homestead', () => {
  const homestead = (o: object = {}) => {
    const walls: PlacedBuilding[] = [0, 1, 2, 3].map((i) => ({ id: 'w' + i, type: 'wall', x: 30 + i * 4, z: 30, rot: 0, built: 1 }));
    useGameStore.setState({
      buildings: walls, unlocks: [...game().unlocks, 'mining'],
      keep: { x: 0, z: 0, parts: { nw: 'corner_turret', n: 'curtain_wall' }, built: { nw: 1, n: 1 } }, ...o,
    } as never);
  };
  /** three hundred raids: how each kind of party came, and how often with a ram and a ladder; the last one's dice */
  function count() {
    const tally: Record<string, number> = {};
    let last = 0;
    for (let i = 0; i < 300; i++) {
      const r = raid(i);
      for (const k of [r.kinds, ...(r.ram ? ['ram'] : []), ...(r.ladder ? ['ladder'] : [])]) tally[k] = (tally[k] ?? 0) + 1;
      last = r.next;
    }
    return { tally, last };
  }

  it('unsworn, Cedric not yet met: Gilbert and two, one a thief', () => {
    homestead();
    expect(count()).toMatchInlineSnapshot(`
      {
        "last": 0.9291347877588123,
        "tally": {
          "gilbert+bandit$+bandit": 300,
          "ladder": 100,
          "ram": 122,
        },
      }
    `);
    expect(raid(1).notes).toMatchInlineSnapshot(`
      [
        "The horn sounds! Raiders are coming from the south, the west and the southeast. You have 30 seconds to get ready.",
        "Gilbert the Bad leads a raid on your homestead!",
      ]
    `);
  });

  it('with Cedric at large: he leads about one in three, by the same dice', () => {
    homestead({ completedQuests: ['knights_arms'] });
    expect(count()).toMatchInlineSnapshot(`
      {
        "last": 0.9291347877588123,
        "tally": {
          "cedric+bandit$+bandit": 112,
          "gilbert+bandit$+bandit": 188,
          "ladder": 92,
          "ram": 122,
        },
      }
    `);
    expect([...Array(40).keys()].map((i) => raid(i).kinds[0]).join('')).toMatchInlineSnapshot(`"cggggggcccggcggcgggcgggccggggcgggggcgggc"`);
  });

  it("sworn to Cedric: the crown's knights, every time", () => {
    homestead({ alliance: 'cedric', completedQuests: ['knights_arms'] });
    expect(count()).toMatchInlineSnapshot(`
      {
        "last": 0.07437685877084732,
        "tally": {
          "ladder": 87,
          "ram": 126,
          "royal+royal$+royal": 300,
        },
      }
    `);
    expect(raid(1).notes).toMatchInlineSnapshot(`
      [
        "The horn sounds! Raiders are coming from the south, the west and the southeast. You have 30 seconds to get ready.",
        "The crown calls you a traitor. Royal knights raid your homestead!",
      ]
    `);
  });

  it("with the stores full (over 3,000's worth): five behind the leader", () => {
    homestead({ inventory: { stone: 9000, wood: 9000 } });
    expect(raid(1)).toMatchInlineSnapshot(`
      {
        "kinds": "gilbert+bandit$+bandit+bandit$+bandit+bandit$",
        "ladder": true,
        "next": 0.039448006078600883,
        "notes": [
          "The horn sounds! Raiders are coming from the south, the west and the southeast. You have 30 seconds to get ready.",
          "Gilbert the Bad leads a raid on your homestead!",
        ],
        "ram": false,
      }
    `);
  });
});

describe('golden: the raid on a settlement', () => {
  const STANDINGS = [-100, -60, -26, -25, -11, -10, 0, 10, 11, 26, 61, 100];
  it('its cooldown, its riders and how many at once, by standing', () => {
    expect(STANDINGS.map((a) => `${a}: ${settlementRaidCooldownMs(a)} ${settlementRaiderKinds(a)?.join('+') ?? 'none'} ${settlementRaidMaxLive(a)}`)).toMatchInlineSnapshot(`
      [
        "-100: 360000 royal+mountedRaider 5",
        "-60: 600000 royal+mountedRaider 4",
        "-26: 804000 royal+mountedRaider 3",
        "-25: 810000 royal+mountedRaider 3",
        "-11: 894000 royal+mountedRaider 3",
        "-10: 900000 none 3",
        "0: 900000 none 3",
        "10: 900000 none 3",
        "11: 894000 bandit+mountedRaider 3",
        "26: 804000 bandit+mountedRaider 3",
        "61: 594000 bandit+mountedRaider 4",
        "100: 360000 bandit+mountedRaider 5",
      ]
    `);
  });

  it('whether one comes, at neutral, Leo and Cedric standing, long past its cooldown and just short of it', () => {
    const CAMP = 'template-04';
    const deps: WaveDeps = { enemies: () => [], send: () => true, removeByWorld: () => {} };
    const out: string[] = [];
    for (const allegiance of STANDINGS) {
      for (const since of [24 * 3_600_000, settlementRaidCooldownMs(allegiance) - 1000]) {
        Object.assign(settlementRaidState, { active: false, destId: null });
        game().newGame(HERO);
        notes = [];
        quiet();
        worldEnv.night = 0.9;
        const at = Date.now() - since;
        useGameStore.setState({ allegiance, destination: CAMP, settlements: { [CAMP]: { since: at, lastCollectedAt: at } }, claimedWorlds: { [CAMP]: { x: 1905, z: 995, groundY: 0 } } });
        tickSettlementRaid({ spawnTimer: 5, wasActive: false }, game(), 0.1, gameClock.now(), deps);
        out.push(`${allegiance} ${settlementRaidState.active ? notes.join('|') : '-'}`);
      }
    }
    Object.assign(settlementRaidState, { active: false, destId: null });
    expect(out).toMatchInlineSnapshot(`
      [
        "-100 King Leo's riders attack your settlement at the Siege Camp!",
        "-100 -",
        "-60 King Leo's riders attack your settlement at the Siege Camp!",
        "-60 -",
        "-26 King Leo's riders attack your settlement at the Siege Camp!",
        "-26 -",
        "-25 King Leo's riders attack your settlement at the Siege Camp!",
        "-25 -",
        "-11 King Leo's riders attack your settlement at the Siege Camp!",
        "-11 -",
        "-10 -",
        "-10 -",
        "0 -",
        "0 -",
        "10 -",
        "10 -",
        "11 Cedric the Bull's riders attack your settlement at the Siege Camp!",
        "11 -",
        "26 Cedric the Bull's riders attack your settlement at the Siege Camp!",
        "26 -",
        "61 Cedric the Bull's riders attack your settlement at the Siege Camp!",
        "61 -",
        "100 Cedric the Bull's riders attack your settlement at the Siege Camp!",
        "100 -",
      ]
    `);
  });
});

describe("golden: the caravan's risk", () => {
  it('by the road and the standing', () => {
    expect([-100, -55, -11, 0, 10, 11, 55, 100].map((a) => [0.1, 0.5, 0.85].map((b) => effectiveCaravanRisk(b, a)))).toMatchInlineSnapshot(`
      [
        [
          0.25,
          0.65,
          0.9,
        ],
        [
          0.175,
          0.575,
          0.9,
        ],
        [
          0.10166666666666667,
          0.5016666666666667,
          0.8516666666666667,
        ],
        [
          0.1,
          0.5,
          0.85,
        ],
        [
          0.1,
          0.5,
          0.85,
        ],
        [
          0.10166666666666667,
          0.5016666666666667,
          0.8516666666666667,
        ],
        [
          0.175,
          0.575,
          0.9,
        ],
        [
          0.25,
          0.65,
          0.9,
        ],
      ]
    `);
  });
});

describe("golden: the travel map's points of interest", () => {
  const dests = Object.keys(WORLD_DESTINATION_BY_ID);
  const ALL_QUESTS = QUESTS.map((q) => q.id);
  // changed: a resident is one kind of three now (base: the only one, and no `kind`) — the places' are hideouts.test.ts's
  const named = (quests: string[]) => Object.fromEntries(dests.map((d) => [d, poisForDestination(d, quests).filter((p) => p.kind === 'resident').map((p) => p.id).join(' ')]).filter(([, ids]) => ids));

  it('who is pinned where, to a fresh game and once every main quest is done', () => {
    expect(named([])).toMatchInlineSnapshot(`
      {
        "template-03": "wyeth",
        "template-04": "garrick",
        "template-07": "torvald",
        "template-08": "fenwick",
      }
    `);
    expect(named(ALL_QUESTS)).toMatchInlineSnapshot(`
      {
        "template-01": "king queen john",
        "template-02": "richard",
        "template-03": "wyeth",
        "template-04": "garrick",
        "template-06": "storm",
        "template-07": "torvald",
        "template-08": "fenwick",
      }
    `);
    // changed: a pin's yaw is the way he who is there looks (game/facing.ts), north, where it was the traveller's; and
    // Richard stands where his field has room for him (data/places.ts)
    expect(poisForDestination('template-02', ALL_QUESTS)).toMatchInlineSnapshot(`
      [
        {
          "id": "richard",
          "kind": "resident",
          "name": "Richard the Strong",
          "portrait": "/assets/minifigs/minifigrichardstrong00.png",
          "title": "Master-at-Arms",
          "world": "template-02",
          "x": 1634.85,
          "yaw": 0,
          "z": 187.875,
        },
      ]
    `);
  });

  // changed: the eight worlds' arrivals and residents, onto the landscape they belong to (data/places.ts)
  it('where a journey lands, with and without a waypoint, and what it marks as found', () => {
    const land = (id: string, poi?: string) => {
      game().newGame(HERO);
      useGameStore.setState({ completedQuests: ALL_QUESTS });
      notes = [];
      quiet();
      playerState.pendingTeleport = null;
      game().travelTo(id, poi);
      const t = playerState.pendingTeleport as { x: number; z: number; yaw: number } | null;
      return [id, poi ?? '-', game().destination, t && [t.x, t.z, t.yaw].map((v) => +v.toFixed(3)), game().discoveredPois, notes.at(-1)].flat().join(' ');
    };
    expect([
      ...dests.filter((d) => d !== 'dungeon' && d !== 'arena').map((d) => land(d)),
      land('template-02', 'richard'), land('template-03', 'john'), land('template-02', 'nobody'), land('template-01', 'king'),
    ]).toMatchInlineSnapshot(`
      [
        "template-01 - template-01 1079.625 -908.5 3.142 You travel to the King's Approach.",
        "template-02 - template-02 1634.85 156.75 3.142 You travel to the Tourney Grounds.",
        "template-03 - template-03 1240.875 1103.828 1.571 You travel to the River Landing.",
        "template-04 - template-04 -1417 -1169 0 You travel to the Siege Camp.",
        "template-05 - template-05 -888.5 657.5 0 You travel to the Rival Castle.",
        "template-06 - template-06 -72.75 1811.25 2.21 You travel to the Sister Keep.",
        "template-07 - template-07 -170.5 -1514 -1.571 You travel to the Frozen Pass.",
        "template-08 - template-08 -1756 -5 3.142 You travel to the Old Ruins.",
        "template-09 - template-09 3400 824 3.142 You travel to the Far Meadow.",
        "queens-gardens - queens-gardens 48.5 758 0.316 You travel to the Queen's Gardens.",
        "jewel-deeps - jewel-deeps -500.5 -659.5 0.216 You travel to the Jewel Deeps.",
        "builders-field - builders-field -955 -257 1.571 You travel to Builders' Field.",
        "barrow-moor - barrow-moor -1688 812 1.571 You travel to the Barrow Moor.",
        "hollow-wood - hollow-wood 1688 -776 -1.09 You travel to the Hollow Wood.",
        "amber-coast - amber-coast 652 1856 3.142 You travel to the Amber Coast.",
        "lantern-harbor - lantern-harbor 1962 902 -1.571 You travel to the Lantern Harbor.",
        "ember-isle - ember-isle 1602 -1848 0 You travel to the Ember Isle.",
        "challenge-1 - challenge-1 -4200 -4287.5 3.142 You travel to Challenge Ground I.",
        "challenge-2 -   Challenge Ground II is not open to you yet. It opens once you finish Richard's Challenge I at Challenge Ground I.",
        "challenge-3 -   Challenge Ground III is not open to you yet. It opens once you finish Richard's Challenge II at Challenge Ground II.",
        "challenge-4 -   Challenge Ground IV is not open to you yet. It opens once you finish Richard's Challenge III at Challenge Ground III.",
        "challenge-5 -   Challenge Ground V is not open to you yet. It opens once you finish Richard's Challenge IV at Challenge Ground IV.",
        "challenge-6 -   Challenge Ground VI is not open to you yet. It opens once you finish Richard's Challenge V at Challenge Ground V.",
        "template-02 richard template-02 1634.85 185.475 3.142 richard You travel to Richard the Strong at the Tourney Grounds.",
        "template-03 john template-03 1240.875 1103.828 1.571 You travel to the River Landing.",
        "template-02 nobody template-02 1634.85 156.75 3.142 You travel to the Tourney Grounds.",
        "template-01 king template-01 1077.525 -877.15 3.142 king You travel to King Leo at the King's Approach.",
      ]
    `);
  });
});

describe('golden: the save', () => {
  // changed: `hideouts`, and after it `road`, `chronicle` and `prisoners`, last of the table, and `landmarks`; and `stoodAt`, where the player stood (base: jailPaint, then the stable's two)
  it("its fields, in their order", () => {
    expect(Object.keys(JSON.parse(JSON.stringify(game().toSave()))).join(' ')).toMatchInlineSnapshot(`"version character difficulty inventory xp unlocks completedQuests questProgress buildings timeOfDay dayCount sideQuest trackedQuest deeds bestiary challengeTiers plots gateOpen buildingHp reputation destination visitedWorlds discoveredPois loreSeen defeatedCedric cedricCaptures cedricCapturedAtDay alliance allegiance completedSideQuests landTier keep sites workshop builtSets falconTamed companionRecruited companion betrayedCedric betrayedLeo guild guildRanks skillTree mosaic attrSpent dyes durability marketState perks stats claimedWorlds settlements caravans cultivatedPlots waterworks customBlueprints lastTaxAt villagers armory pieces treasureOpened dragonSeen dragonSieges dragonRouted blackDragonSieges blackDragonRouted cedricSieges cedricRouted plunder campaign jailPaint hideouts road places chronicle prisoners ravens war landmarks sizes stabled mounts stoodAt savedAt"`);
  });
});
