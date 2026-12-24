import { beforeEach, describe, expect, it } from 'vitest';

import { agentManager } from '../core/AgentManager';
import { mirrorCourtPositions, resetCourtAgentSync, syncCourtAgents } from './courtSync';
import { mirrorVillagerPositions, resetVillagerAgentSync, syncVillagerAgents } from './rosterSync';
import { resetWildlifeAgentSync, syncWildlifeAgents, WILDLIFE_POPULATION } from './wildlifeSync';
import { NPC_BY_ID } from '@/game/data/npcs';
import { HOME_X, HOME_Z, villagerHomeSpot } from '@/game/data/villagers';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { defenderState } from '@/game/defenders';
import { npcMobs } from '@/game/npcMobs';
import { villagerMobs } from '@/game/villagerMobs';
import type { Villager } from '@/game/types';

const ids = () => agentManager.agents.map((a) => `${a.id}:${a.archetype}`);
const at = (id: string) => { const p = agentManager.get(id)!.position; return [p.x, p.z]; };
/** what gameStore's newGame/loadFromSave do to this layer (store/sessionReset.ts) */
const newSession = () => {
  agentManager.clear();
  resetVillagerAgentSync();
  resetCourtAgentSync();
  resetWildlifeAgentSync();
};

const CLAIMS = { 'template-08': { x: 3085, z: 1024, groundY: 2 } };
const syncRoster = (villagers: Villager[]) => syncVillagerAgents(villagers, CLAIMS);
const homeOf = (id: string, world?: string) => { const p = villagerHomeSpot(id, world, CLAIMS); return [p.x, p.z]; };

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'lumberjack' };
const ALRIC: Villager = { id: 'farmer_alric', name: 'Alric', job: 'idle' };

beforeEach(() => {
  newSession();
  for (const registry of [villagerMobs, npcMobs, defenderState] as Record<string, unknown>[]) {
    for (const id of Object.keys(registry)) delete registry[id];
  }
});

describe('the roster sync', () => {
  it('spawns a villager where its figure stands and in its own world, a defender at his post and at home, and whoever has not been drawn yet at their own home', () => {
    villagerMobs.v1 = { x: 10, z: 11 };
    defenderState.v2 = { x: 7, z: 9 } as never;
    syncRoster([
      WAT,
      { id: 'v2', name: 'Osric', job: 'defender', world: 'template-08' },
      { id: 'v3', name: 'Fen', job: 'farmer', world: 'template-08' },
      { id: 'v4', name: 'Osk', job: 'miner' },
    ]);
    expect(agentManager.agents.map((a) => [a.id, a.archetype, a.region, a.position.x, a.position.z])).toEqual([
      ['v1', 'villager', null, 10, 11],
      ['v2', 'defenderObserver', null, 7, 9],
      ['v3', 'villager', 'template-08', ...homeOf('v3', 'template-08')],
      ['v4', 'villager', null, ...homeOf('v4')],
    ]);
    // (a settler of a loaded game used to start at the homestead, three kilometres from the settlement)
    const [x, z] = at('v3');
    expect(Math.hypot(x - CLAIMS['template-08'].x, z - CLAIMS['template-08'].z)).toBeLessThan(11);
  });

  it('a villager whose job crosses the defender line is respawned under the new archetype', () => {
    syncRoster([WAT]);
    const asLumberjack = agentManager.get('v1');
    syncRoster([{ ...WAT, job: 'defender' }]);
    expect(agentManager.get('v1')?.archetype).toBe('defenderObserver');
    syncRoster([{ ...WAT, job: 'miner' }]);
    expect(agentManager.get('v1')?.archetype).toBe('villager');
    expect(agentManager.get('v1')).not.toBe(asLumberjack);
    // a job change that stays on one side of the line keeps the Agent
    const asMiner = agentManager.get('v1');
    syncRoster([{ ...WAT, job: 'farmer' }]);
    expect(agentManager.get('v1')).toBe(asMiner);
  });

  it('settles a roster that lists an id twice on its last entry, one villager at a time', () => {
    // the store cannot produce this (ids are unique); it pins the order the roster is walked in — each villager's
    // stale Agent let go and its new one spawned before the next villager is looked at
    const twice: Villager[] = [{ ...WAT, job: 'farmer' }, { ...WAT, job: 'defender' }];
    syncRoster(twice);
    expect(ids()).toEqual(['v1:defenderObserver']);
    syncRoster([...twice]);
    expect(ids()).toEqual(['v1:defenderObserver']);
  });

  it('a villager follows its rendered figure, a defender his post, and an unrendered one hands its position back', () => {
    syncRoster([WAT, { id: 'v2', name: 'Osric', job: 'defender' }]);
    const wat = agentManager.get('v1')!;

    // nothing rendered yet: both stay where they were spawned
    mirrorVillagerPositions();
    expect([at('v1'), at('v2')]).toEqual([homeOf('v1'), [HOME_X, HOME_Z]]);
    villagerMobs.v1 = { x: 10, z: 11 };
    defenderState.v2 = { x: 7, z: 9 } as never;
    mirrorVillagerPositions();
    expect([at('v1'), at('v2')]).toEqual([[10, 11], [7, 9]]);

    // off-screen (tier D) the Agent owns its position and the figure's stays frozen...
    wat.steering = 'teleport';
    wat.position.set(30, 0, 31);
    mirrorVillagerPositions();
    expect([at('v1'), villagerMobs.v1]).toEqual([[30, 31], { x: 10, z: 11 }]);
    // ...is written from the Agent the one frame it comes back...
    wat.steering = 'full';
    mirrorVillagerPositions();
    expect(villagerMobs.v1).toEqual({ x: 30, z: 31 });
    // ...and leads again from the next
    villagerMobs.v1.x = 33;
    mirrorVillagerPositions();
    expect(at('v1')).toEqual([33, 31]);
  });

  it('reads the roster again only when it is replaced, and starts over with a new session', () => {
    const villagers = [WAT];
    syncRoster(villagers);
    const first = agentManager.get('v1');
    villagers.push({ id: 'v2', name: 'Hob', job: 'farmer' }); // the store never does this: a roster change is a new array
    syncRoster(villagers);
    expect(ids()).toEqual(['v1:villager']);
    const replaced = [...villagers];
    syncRoster(replaced);
    expect([ids(), agentManager.get('v1')]).toEqual([['v1:villager', 'v2:villager'], first]);

    newSession();
    syncRoster(replaced); // the very array it saw last
    expect(ids()).toEqual(['v1:villager', 'v2:villager']);
    expect(agentManager.get('v1')).not.toBe(first);
  });

  it('a plot brought in from out of reach takes its people along: they begin anew at their homes on it', () => {
    const roster: Villager[] = [WAT, { id: 'v3', name: 'Fen', job: 'farmer', world: 'template-08' }];
    syncRoster(roster);
    villagerMobs.v3 = { x: 3090, z: 1030 };
    const [wat, fen] = [agentManager.get('v1'), agentManager.get('v3')!];
    fen.steering = 'teleport';
    mirrorVillagerPositions();

    const { x, z } = CLAIMS['template-08'], near = { 'template-08': { x: x - 140, z: z + 28, groundY: 5 } };
    const home = villagerHomeSpot('v3', 'template-08', near);
    syncVillagerAgents(roster, near);
    expect([agentManager.get('v1') === wat, agentManager.get('v3') === fen]).toEqual([true, false]);
    // (and the figure's record is not written over with where the old Agent was, as if it came back from off-screen)
    mirrorVillagerPositions();
    expect([at('v3'), villagerMobs.v3]).toEqual([[home.x, home.z], home]);

    // another world claimed, or the same claim written anew, moves nobody
    const settled = agentManager.get('v3');
    syncVillagerAgents(roster, { 'template-08': { ...near['template-08'] }, 'template-07': { x: 1, z: 2, groundY: 3 } });
    expect(agentManager.get('v3')).toBe(settled);
  });

  it('a fresh Agent never inherits the off-screen state of the one before it', () => {
    // Off-screen, then replaced three ways: across the defender line, off the roster and back, and by a new
    // session. Each time the figure registers only after the new Agent exists, and must lead it — not be
    // overwritten by the Agent's spawn position as if it were coming back from off-screen.
    const goOffScreen = () => {
      villagerMobs.v1 = { x: 10, z: 11 };
      mirrorVillagerPositions();
      agentManager.get('v1')!.steering = 'teleport';
      mirrorVillagerPositions();
      delete villagerMobs.v1;
    };
    const figureThenAgent = () => {
      mirrorVillagerPositions(); // no figure yet
      villagerMobs.v1 = { x: 5, z: 6 };
      mirrorVillagerPositions();
      return [villagerMobs.v1, at('v1')];
    };
    syncRoster([WAT]);
    goOffScreen();
    syncRoster([{ ...WAT, job: 'defender' }]);
    syncRoster([{ ...WAT, job: 'miner' }]);
    expect(figureThenAgent()).toEqual([{ x: 5, z: 6 }, [5, 6]]);

    goOffScreen();
    syncRoster([]);
    syncRoster([WAT]);
    expect(figureThenAgent()).toEqual([{ x: 5, z: 6 }, [5, 6]]);

    goOffScreen();
    newSession();
    syncRoster([WAT]);
    expect(figureThenAgent()).toEqual([{ x: 5, z: 6 }, [5, 6]]);
  });
});

describe('the court sync', () => {
  it('gives a court Agent to each revealed NPC of the place the player is in, on any change of its three inputs', () => {
    const nothingDone: string[] = [];
    const nobody: Villager[] = [];
    syncCourtAgents(nothingDone, null, nobody);
    expect(ids()).toEqual(['farmer_alric:court', 'miller_beda:court']);
    // only the destination changes: the King's court, where nobody is revealed yet
    syncCourtAgents(nothingDone, 'template-01', nobody);
    expect(ids()).toEqual([]);
    // only the quests change
    const quests = ['knights_arms', 'squires_errand', 'cozy_beginnings'];
    syncCourtAgents(quests, 'template-01', nobody);
    expect(ids()).toEqual(['king:court', 'queen:court', 'john:court']);
    syncCourtAgents(quests, null, nobody);
    expect(ids()).toEqual(['farmer_alric:court', 'miller_beda:court']);
    // only the roster changes: Alric has joined it, and is the roster sync's from here
    syncCourtAgents(quests, null, [ALRIC]);
    expect(ids()).toEqual(['miller_beda:court']);
  });

  // G-12a · changed on purpose: an NPC's Agent was spawned at his npcMobs record, where his figure last stood — which,
  // for a member of the court a challenge has moved, is in another world (base: Alric's record at (-41, 39) won)
  it('spawns an NPC where he stands now, whatever his figure\'s record says, and follows the figure after', () => {
    npcMobs.farmer_alric = { x: -41, z: 39 };
    syncCourtAgents([], null, []);
    const [alric, beda] = [NPC_BY_ID.farmer_alric, NPC_BY_ID.miller_beda];
    expect([at('farmer_alric'), at('miller_beda')]).toEqual([[alric.x, alric.z], [beda.x, beda.z]]);
    npcMobs.miller_beda = { x: 1, z: 2 };
    mirrorCourtPositions();
    expect(at('miller_beda')).toEqual([1, 2]);
  });

  // filed under the homestead, each was a world away from the player who stood before him: he thought once in two seconds
  // and saw nothing
  it('files each under the world he stands in', () => {
    const quests = ['knights_arms', 'squires_errand', 'cozy_beginnings'];
    const regions = () => agentManager.agents.map((a) => [a.id, a.region]);
    syncCourtAgents(quests, null, []);
    expect(regions()).toEqual([['farmer_alric', null], ['miller_beda', null]]);
    syncCourtAgents(quests, 'template-01', []);
    expect(regions()).toEqual([['king', 'template-01'], ['queen', 'template-01'], ['john', 'template-01']]);
    syncCourtAgents(quests, 'challenge-1', [], {});
    expect(regions().map(([, region]) => region)).toEqual(Array(4).fill('challenge-1'));
  });

  it('while Challenge I runs, the King, the Queen, John and Richard have their Agents at its ground — fresh ones', () => {
    const quests = ['knights_arms', 'squires_errand', 'cozy_beginnings'];
    syncCourtAgents(quests, 'template-01', [], {});
    const atCastle = agentManager.get('king');
    npcMobs.king = { x: atCastle!.position.x, z: atCastle!.position.z };
    syncCourtAgents(quests, 'challenge-1', [], {});
    expect(ids()).toEqual(['king:court', 'queen:court', 'richard:court', 'john:court']);
    expect(agentManager.get('king')).not.toBe(atCastle);
    const o = WORLD_DESTINATION_BY_ID['challenge-1'].origin;
    expect(at('king')).toEqual([o.x - 18.6, o.z - 22]);
    // done: the ground is empty again, and the castle has its court back
    const done = { 'challenge-1': 999 };
    syncCourtAgents(quests, 'challenge-1', [], done);
    expect(ids()).toEqual([]);
    syncCourtAgents(quests, 'template-01', [], done);
    expect(ids()).toEqual(['king:court', 'queen:court', 'john:court']);
    expect(at('king')).toEqual([NPC_BY_ID.king.x, NPC_BY_ID.king.z]);
  });

  it('starts over with a new session, from the very same inputs', () => {
    const quests: string[] = [];
    const villagers: Villager[] = [];
    syncCourtAgents(quests, null, villagers);
    const first = agentManager.get('farmer_alric');
    syncCourtAgents(quests, null, villagers);
    expect(agentManager.get('farmer_alric')).toBe(first);

    newSession();
    syncCourtAgents(quests, null, villagers);
    expect(ids()).toEqual(['farmer_alric:court', 'miller_beda:court']);
    expect(agentManager.get('farmer_alric')).not.toBe(first);
  });
});

describe('the roster and the court together', () => {
  it('Alric joining the roster keeps the villager Agent he is given', () => {
    let villagers: Villager[] = [WAT];
    const frame = () => { syncRoster(villagers); syncCourtAgents([], null, villagers); };
    frame();
    expect(agentManager.get('farmer_alric')?.archetype).toBe('court');

    villagers = [WAT, ALRIC];
    frame();
    expect(agentManager.get('farmer_alric')?.archetype).toBe('villager');

    // still there after the roster changes again (before, he had no Agent from here on, for good)
    villagers = [{ ...WAT }, { ...ALRIC, job: 'farmer' }];
    frame();
    expect(agentManager.get('farmer_alric')?.archetype).toBe('villager');

    // and back to the court if he leaves
    villagers = [WAT];
    frame();
    expect(agentManager.get('farmer_alric')?.archetype).toBe('court');
  });
});

describe('the wildlife sync', () => {
  it('spawns its flock once, and again for a new session', () => {
    syncWildlifeAgents();
    const first = agentManager.get(WILDLIFE_POPULATION[0].id);
    syncWildlifeAgents();
    expect(ids()).toEqual(WILDLIFE_POPULATION.map((w) => `${w.id}:ambient`));
    expect(agentManager.get(WILDLIFE_POPULATION[0].id)).toBe(first);

    newSession();
    syncWildlifeAgents();
    expect(ids()).toEqual(WILDLIFE_POPULATION.map((w) => `${w.id}:ambient`));
  });
});
