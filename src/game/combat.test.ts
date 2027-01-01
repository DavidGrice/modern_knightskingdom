import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import {
  KIND_LABEL, canChallengeStorm, combatState, damagePlayer, fireBolt, maxHpOf, playerAttack,
  stepBolt, tryDodge, useBoltStore, useEnemyStore, type EnemyData, type EnemyKind,
} from './combat';
import { lootFor } from './combat/loot';
import { ARMOUR, standard } from './crafting/designs';
import type { Metal } from './crafting/materials';
import { SATCHEL } from './crafting/pieces';
import { TALENT_FX } from './data/effects';
import { xpForLevel } from './data/ranks';
import { NO_GIFTS, type Gifts } from './mosaic/gifts';
import { arenaState } from './arena';
import { cartLivePos, cartState, resetCarts } from './carts';
import { crewState, leaveEngine } from './crew';
import { worldEnv } from './env';
import { unregisterHitbox } from './hitbox';
import { standFoe } from '@/testing/figure';
import { playerState } from './playerState';
import { horses, mountHorse, registerHorse, resetRiding, ridingState } from './riding';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding } from './types';
import { gameClock } from './clock';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const enemies = () => useEnemyStore.getState().enemies;

let clock = 0;
let notes: string[] = [];

/** spawn one enemy and hand it back */
function spawn(kind: EnemyKind, x: number, z: number, opts: { arena?: boolean; finalStand?: boolean; room?: number } = {}): EnemyData {
  useEnemyStore.getState().spawn(kind, x, z, false, opts.room, false, opts.finalStand ?? false, 1, opts.arena ?? false);
  return enemies()[enemies().length - 1];
}
/** swing until the given enemy falls: stamina topped up, the clock moved past each swing, and the enemy put back
 *  where it stood (every landed blow knocks it out of reach) */
function fell(e: EnemyData): void {
  const { x, z } = e.mob;
  for (let i = 0; i < 40 && e.mob.state !== 'dying'; i++) {
    combatState.stamina = combatState.maxStamina;
    e.mob.x = x; e.mob.z = z;
    playerAttack();
    clock += 400;
  }
}

beforeEach(() => {
  clock = 100_000;
  vi.spyOn(gameClock, 'now').mockImplementation(() => clock);
  // 0.999: every loot chance below 1 fails, so a kill's haul is exactly what the test put in the purse
  vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (text: string) => { notes.push(text); } } as never);
  Object.assign(combatState, { blocking: false, blockPressedAt: 0, iframeUntil: 0, dodgeReadyAt: 0, comboCount: 0, comboWindowUntil: 0, weapon: 'melee', meleeWeapon: 'sword', teleportTo: null });
  Object.assign(playerState, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }); // yaw 0 faces -Z
  arenaState.kills = 0;
  for (const b of [...useBoltStore.getState().bolts]) useBoltStore.getState().remove(b.id);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('vitals', () => {
  it('start full, and their ceilings follow levels, perks, talents and attributes', () => {
    // (10, and the one that the knight's shield adds, which everybody has)
    expect([combatState.hp, combatState.maxHp, combatState.stamina, combatState.maxStamina]).toEqual([11, 11, 100, 100]);
    useGameStore.setState({ perks: ['iron_grip'], skillTree: ['combat2'], attrSpent: { courage: 2 } } as never);
    expect(combatState.maxStamina).toBe(100 + 15 + 10 + 10);
    // a trade-off perk can lower the ceiling, and stamina above it is trimmed
    combatState.stamina = combatState.maxStamina;
    useGameStore.setState({ perks: ['berserker'], skillTree: [], attrSpent: {} } as never);
    expect(combatState.maxStamina).toBe(80);
    expect(combatState.stamina).toBe(80);
  });

  it('a new session clears the fight and refills them', () => {
    spawn('bandit', 3, 3);
    combatState.hp = 2; combatState.stamina = 5;
    game().newGame(HERO);
    expect(enemies()).toHaveLength(0);
    expect([combatState.hp, combatState.stamina]).toEqual([combatState.maxHp, combatState.maxStamina]);
  });
});

describe('what shield, patterns and floor give (mosaic/gifts.ts)', () => {
  const given = (gifts: Partial<Gifts>) => useGameStore.setState({ gifts: { ...NO_GIFTS, ...gifts } });

  it('vigour and stamina: room for more, not more itself, so that changing shields never heals', () => {
    combatState.hp = 4;
    given({});
    expect([combatState.hp, combatState.maxHp]).toEqual([4, 10]);
    given({ vigourPlus: 3, staminaPlus: 15 });
    expect([combatState.hp, combatState.maxHp, combatState.maxStamina]).toEqual([4, 13, 115]);
    combatState.hp = 12;
    given({});
    expect([combatState.hp, combatState.maxHp]).toEqual([10, 10]);
    // but what was in it as it went is there again as it comes back, less what he has lost meanwhile
    given({ vigourPlus: 3 });
    expect([combatState.hp, combatState.maxHp]).toEqual([12, 13]);
    given({});
    combatState.hp = 7;
    given({ vigourPlus: 1 });
    given({ vigourPlus: 3 });
    given({ vigourPlus: 0 });
    given({ vigourPlus: 3 });
    expect([combatState.hp, combatState.maxHp]).toEqual([9, 13]);
    given({});
    // what a level gives comes full, as ever
    combatState.hp = 4;
    useGameStore.setState({ xp: { ...game().xp, fishing: xpForLevel(3) } });
    expect([combatState.hp, combatState.maxHp - game().gifts.vigourPlus]).toEqual([5, 11]);
  });

  it('what hits the player does less: arrows, spells, everything; and a blow that he blocks costs him less stamina', () => {
    const took = (gifts: Partial<Gifts>, opts?: Parameters<typeof damagePlayer>[1]) => {
      given(gifts);
      combatState.hp = 10;
      damagePlayer(4, opts);
      return 10 - combatState.hp;
    };
    expect([took({}), took({ hurtTimes: 0.5 }), took({ arrowTimes: 0.5 }), took({ arrowTimes: 0.5 }, { arrow: true }), took({ arrowTimes: 0.5, hurtTimes: 0.5 }, { arrow: true })])
      .toEqual([4, 2, 4, 2, 1]);
    useGameStore.setState({ inventory: { ...game().inventory, shield: 1 } });
    combatState.blocking = true;
    const cost = (gifts: Partial<Gifts>) => {
      combatState.stamina = 100;
      took(gifts);
      return 100 - combatState.stamina;
    };
    expect([cost({}), cost({ blockStaminaTimes: 0.75 })]).toEqual([14, 10.5]);
  });

  it('his own blows do more: every one, and the first at a foe who is still whole', () => {
    useGameStore.setState({ inventory: { ...game().inventory, sword: 0 } }); // (bare fists: 1)
    const blows = (gifts: Partial<Gifts>) => {
      given(gifts);
      const e = spawn('cedric', 0, -1.4), left = [e.maxHp];
      for (let n = 0; n < 2; n++) {
        combatState.stamina = 100;
        playerAttack();
        clock += 3000;
        left.push(e.hp);
        Object.assign(e.mob, { x: 0, z: -1.4 });
      }
      useEnemyStore.getState().clear();
      return [left[0] - left[1], left[1] - left[2]];
    };
    expect([blows({}), blows({ meleePlus: 1 }), blows({ firstBlowTimes: 1.5 })]).toEqual([[1, 1], [2, 2], [1.5, 1]]);
  });
});

describe('the enemy store', () => {
  it('spawns at the kind\'s own health and drops a world\'s enemies when the player leaves it', () => {
    const e = spawn('bandit', 1, 1);
    expect(e.hp).toBe(maxHpOf('bandit'));
    useGameStore.setState({ destination: 'dungeon' } as never);
    spawn('skeleton', 2, 2, { room: 0 });
    expect(enemies().map((x) => x.world ?? null)).toEqual([null, 'dungeon']);
    useGameStore.setState({ destination: null } as never);
    expect(enemies().map((x) => x.kind)).toEqual(['bandit']);
  });
});

describe('damagePlayer', () => {
  it('takes the blow off, less armour', () => {
    damagePlayer(2);
    expect(combatState.hp).toBe(9);
    useGameStore.setState({ inventory: { ...game().inventory, helmet: 1 } } as never);
    damagePlayer(2);
    expect(combatState.hp).toBeCloseTo(9 - 2 * 0.9, 6);
  });

  it('takes off more for the metal of what he has on, of whatever that metal is against', () => {
    const wear = (metal: Metal) => useGameStore.setState({
      inventory: { ...game().inventory, shield: 1, helmet: 1, chestplate: 1 },
      pieces: ARMOUR.map((kind, i) => ({ ...standard(kind, 'base'), metal, id: `m${i + 1}`, condition: 100, at: SATCHEL })),
    });
    /** what is left of a blow of 2, against what a suit of plain iron leaves of it */
    const share = (metal: Metal, opts?: Parameters<typeof damagePlayer>[1]) => {
      const lost = (of: Metal) => {
        wear(of);
        combatState.hp = 10;
        damagePlayer(2, opts);
        return 10 - combatState.hp;
      };
      return +(lost(metal) / lost('iron')).toFixed(4);
    };
    expect([share('steel', { melee: true }), share('black', { arrow: true }), share('gold', { spell: true })]).toEqual([0.88, 0.76, 0.72]);
    expect([share('steel', { arrow: true }), share('black', { spell: true }), share('gold', { melee: true }), share('star')]).toEqual([1, 1, 1, 1]);
    const [dead, living] = [spawn('skeleton', 0, -1), spawn('bandit', 0, -1)];
    expect([share('silver', { melee: true, attacker: dead }), share('silver', { melee: true, attacker: living })]).toEqual([0.76, 1]);
    // blued steel saves the breath of whoever rolls or blocks
    wear('blued');
    combatState.stamina = combatState.maxStamina;
    expect(tryDodge(1, 0)).toBe(true);
    expect(combatState.maxStamina - combatState.stamina).toBeCloseTo(25 * 0.76, 6);
  });

  it('a held block takes a quarter; a parry takes nothing, staggers the attacker and leaves i-frames', () => {
    useGameStore.setState({ inventory: { ...game().inventory, shield: 1 } } as never);
    combatState.blocking = true;
    combatState.blockPressedAt = clock - 5000;
    damagePlayer(4, { melee: true });
    expect(combatState.hp).toBe(10);

    const attacker = spawn('bandit', 0, -1);
    combatState.blockPressedAt = clock - 50;
    damagePlayer(4, { melee: true, attacker });
    expect(combatState.hp).toBe(10);
    expect(notes).toContain('Parry!');
    expect(attacker.mob.attackCd).toBeGreaterThanOrEqual(2.2);
    expect(attacker.mob.z).toBeLessThan(-1); // knocked back, away from the player

    combatState.blocking = false;
    damagePlayer(5);
    expect(combatState.hp).toBe(10); // still inside the parry's i-frames
    clock += 1000;
    damagePlayer(5);
    expect(combatState.hp).toBe(5);
  });

  it('a dodge costs stamina, grants i-frames and has a cooldown', () => {
    expect(tryDodge(1, 0)).toBe(true);
    expect(combatState.stamina).toBe(75);
    expect(tryDodge(1, 0)).toBe(false);
    damagePlayer(5);
    expect(combatState.hp).toBe(11);
    clock += 700;
    expect(tryDodge(0, 1)).toBe(true);
  });

  it('a knockout at home is a forced recovery: full vitals, the raid called off, dawn', () => {
    spawn('bandit', 4, 4);
    damagePlayer(999);
    expect([combatState.hp, combatState.stamina]).toEqual([combatState.maxHp, combatState.maxStamina]);
    expect(combatState.teleportTo).toEqual([0, 26]);
    expect(enemies()).toHaveLength(0);
    expect(worldEnv.time).toBe(0.27);
  });

  it('a knockout away from home also brings the player home', () => {
    useGameStore.setState({ destination: 'template-01' } as never);
    damagePlayer(999);
    expect(game().destination).toBeNull();
  });

  it('a knockout leaves the enemies of the other worlds where they are: those who fought the player go, and whoever was at home', () => {
    const at = (world: string | null) => { useGameStore.setState({ destination: world }); return spawn('bandit', 5, 5); };
    at(null);
    const elsewhere = at('kings_approach');
    at('iron_hills');
    damagePlayer(999);
    expect([game().destination, enemies()]).toEqual([null, [elsewhere]]);
    combatState.iframeUntil = 0;
    at(null);
    damagePlayer(999);
    expect(enemies()).toEqual([elsewhere]);
  });

  it('a knockout shuts whatever panel was open — at home, away, and in the arena — and a blow that does not fell the player leaves it', () => {
    for (const panel of ['inventory', 'crafting', 'stationMenu', 'quests'] as const) {
      game().setPanel(panel);
      damagePlayer(1); // 10 hit points: he stands
      expect(game().panel).toBe(panel);
      damagePlayer(999);
      expect(game().panel).toBe('none');
    }
    useGameStore.setState({ destination: 'template-01', panel: 'inventory' } as never);
    damagePlayer(999);
    expect([game().panel, game().destination]).toEqual(['none', null]);
    // the arena puts him down outside and returns before the rest of the knock-out: the panel is shut there too
    useGameStore.setState({ destination: 'arena', panel: 'crafting' } as never);
    arenaState.active = true;
    combatState.teleportTo = null;
    damagePlayer(999);
    expect([game().panel, game().destination]).toEqual(['none', null]);
    expect(combatState.teleportTo).toBeNull(); // not the meadow: leaveArena's own way out
  });

  it('a knockout stands the player down where he falls — at home, away, and in the arena — as the knighting does', () => {
    try {
      // in the saddle at home: got off where he fell, his horse left there, its home with it
      const steed = registerHorse('koSteed', 'a.glb', -50, 8);
      mountHorse('koSteed');
      Object.assign(playerState, { x: -51.8, z: 9.8, yaw: 0 });
      damagePlayer(999);
      expect(ridingState.active).toBe(false);
      expect([steed.x, steed.z, steed.homeX, steed.homeZ, steed.mounted]).toEqual([expect.closeTo(-50.6, 9), 9.8, expect.closeTo(-50.6, 9), 9.8, false]); // (at their right hand)
      // crewing an engine: stepped down from it, so that its position no longer holds him there
      crewState.engineId = 'b1';
      damagePlayer(999);
      expect(crewState.engineId).toBeNull();
      // pushing a ram and towing a cart: each let go, its place settled where it stood
      const ram: PlacedBuilding = { id: 'koRam', type: 'warcart', x: 0, z: 10, y: 0, rot: 0, built: 1, world: null };
      const cart: PlacedBuilding = { id: 'koCart', type: 'bladecart', x: 4, z: 10, y: 0, rot: 0, built: 1, world: null };
      useGameStore.setState({ buildings: [...game().buildings, ram, cart] });
      cartState.pushingId = 'koRam';
      cartLivePos.koRam = { x: 0, y: 0, z: 14, turn: 0 };
      damagePlayer(999);
      cartState.hitchedId = 'koCart';
      cartLivePos.koCart = { x: 6, y: 0, z: 15, turn: 0 };
      damagePlayer(999);
      expect([cartState.pushingId, cartState.hitchedId]).toEqual([null, null]);
      expect(game().buildings.find((b) => b.id === 'koRam')).toMatchObject({ x: 0, z: 14 });
      expect(game().buildings.find((b) => b.id === 'koCart')).toMatchObject({ x: 6, z: 15 });
      // away, on a horse of that scene: got off there, the horse left in its own scene, and he is brought home
      const away = registerHorse('koAway', 'b.glb', 1322.5, 994.25, 'template-02');
      useGameStore.setState({ destination: 'template-02' } as never);
      mountHorse('koAway');
      Object.assign(playerState, { x: 1301, z: 968, yaw: 0 });
      damagePlayer(999);
      expect([away.x, away.z, away.world, away.mounted, game().destination]).toEqual([1302.2, 968, 'template-02', false, null]);
      // in the arena, put down outside the ring: stood down too, before that early way out
      useGameStore.setState({ destination: 'arena' } as never);
      arenaState.active = true;
      crewState.engineId = 'b1';
      damagePlayer(999);
      expect([crewState.engineId, game().destination]).toEqual([null, null]);
    } finally {
      resetRiding();
      for (const id of Object.keys(horses)) delete horses[id];
      leaveEngine();
      resetCarts();
    }
  });
});

describe('melee', () => {
  it('refuses a swing without the stamina for it', () => {
    combatState.stamina = 0;
    expect(playerAttack()).toBe(false);
  });

  it('a sword takes the nearest foe in front, and nobody behind', () => {
    useGameStore.setState({ inventory: { ...game().inventory, sword: 1 } } as never);
    const near = spawn('gilbert', 0, -1.4);
    const far = spawn('gilbert', 0.3, -2.1);
    const behind = spawn('gilbert', 0, 1.4);
    playerAttack();
    expect(near.hp).toBeLessThan(maxHpOf('gilbert'));
    expect(far.hp).toBe(maxHpOf('gilbert'));
    expect(behind.hp).toBe(maxHpOf('gilbert'));
  });

  // OPEN-030 · the Master-at-Arms talent, measured: one more point on every melee blow, armed or not
  it('combat4 adds TALENT_FX.combat4.meleePlus (+1) to a blow, with a sword and with bare fists', () => {
    const blow = (talents: string[], inventory: Record<string, number>) => {
      useGameStore.setState({ skillTree: talents, inventory: { ...game().inventory, sword: 0, ...inventory } } as never);
      const e = spawn('cedric', 0, -1.4);
      combatState.comboCount = 0;
      combatState.stamina = combatState.maxStamina;
      playerAttack();
      clock += 3000;
      return e.maxHp - e.hp;
    };
    const sword = blow([], { sword: 1 }), swordMastered = blow(['combat4'], { sword: 1 });
    const fists = blow([], {}), fistsMastered = blow(['combat4'], {});
    expect(TALENT_FX.combat4.meleePlus).toBe(1);
    expect([sword, swordMastered - sword, fists, fistsMastered - fists]).toEqual([3, 1, 1, 1]);
  });

  it('a halberd sweeps everyone in the arc', () => {
    useGameStore.setState({ inventory: { ...game().inventory, halberd: 1 } } as never);
    combatState.meleeWeapon = 'halberd';
    const a = spawn('gilbert', -0.6, -2);
    const b = spawn('gilbert', 0.6, -2);
    playerAttack();
    expect(a.hp).toBeLessThan(maxHpOf('gilbert'));
    expect(b.hp).toBeLessThan(maxHpOf('gilbert'));
  });

  it('the third landed swing of a chain is a finisher', () => {
    useGameStore.setState({ inventory: { ...game().inventory, sword: 1 } } as never);
    const e = spawn('cedric', 0, -1.4);
    const dealt: number[] = [];
    for (let i = 0; i < 3; i++) {
      const before = e.hp;
      combatState.stamina = combatState.maxStamina;
      playerAttack();
      dealt.push(before - e.hp);
      e.mob.x = 0; e.mob.z = -1.4; // undo the knockback so every swing lands
      clock += 300;
    }
    expect(dealt[1]).toBeCloseTo(dealt[0], 6);
    expect(dealt[2]).toBeCloseTo(dealt[0] * 1.6, 6);
    expect(notes).toContain('A finishing blow!');
  });

  it('a kill pays XP, hands over what the enemy carried, and says so', () => {
    useGameStore.setState({ inventory: { ...game().inventory, sword: 1 } } as never);
    const e = spawn('bandit', 0, -1.4);
    e.inventory = { gold: 7 };
    const xp = game().xp.combat ?? 0;
    const gold = game().inventory.gold ?? 0;
    fell(e);
    expect(e.mob.state).toBe('dying');
    expect(game().xp.combat).toBeGreaterThan(xp);
    expect(game().inventory.gold).toBe(gold + 7);
    expect(notes.some((n) => n.startsWith(`A ${KIND_LABEL.bandit} is defeated! You get 7 gold`))).toBe(true);
  });

  it('an arena kill is counted, and only an arena kill', () => {
    useGameStore.setState({ inventory: { ...game().inventory, sword: 1 } } as never);
    fell(spawn('skeleton', 0, -1.4));
    expect(arenaState.kills).toBe(0);
    fell(spawn('skeleton', 0, -1.4, { arena: true }));
    expect(arenaState.kills).toBe(1);
  });

  it('the first blow ends a duel with Storm without a kill', () => {
    expect(canChallengeStorm()).toBe(true);
    const storm = spawn('storm', 0, -1.4);
    const rep = game().reputation.storm ?? 0;
    playerAttack();
    expect(enemies().find((e) => e.id === storm.id)).toBeUndefined();
    expect(game().reputation.storm).toBe(rep + 10);
    expect(canChallengeStorm()).toBe(false);
    clock += 5000;
    expect(canChallengeStorm()).toBe(true);
  });
});

describe('bolts', () => {
  it('need a crossbow and a bolt, and spend one', () => {
    expect(fireBolt()).toBe(false);
    useGameStore.setState({ inventory: { ...game().inventory, crossbow: 1 } } as never);
    expect(fireBolt()).toBe(false);
    expect(notes).toContain('You have no bolts left. Make more at the workbench.');
    useGameStore.setState({ inventory: { ...game().inventory, bolt: 2 } } as never);
    expect(fireBolt()).toBe(true);
    expect(game().inventory.bolt).toBe(1);
    expect(useBoltStore.getState().bolts).toHaveLength(1);
  });

  it('a head shot kills, pays the ranged XP and loots the body', () => {
    useGameStore.setState({ inventory: { ...game().inventory, crossbow: 1, bolt: 3 } } as never);
    const e = spawn('skeleton', 0, -6);
    e.inventory = { gold: 3 };
    standFoe(e, [{ part: 'head', at: [0, 1.45, 0], half: [0.4, 0.4, 0.4] }]);
    const xp = game().xp.combat ?? 0;
    fireBolt();
    for (let i = 0; i < 60 && e.mob.state !== 'dying'; i++) for (const b of useBoltStore.getState().bolts) stepBolt(b, 1 / 60);
    unregisterHitbox(String(e.id));
    expect(e.mob.state).toBe('dying');
    expect(game().xp.combat).toBeGreaterThan(xp);
    expect(notes.some((n) => n.startsWith(`A ${KIND_LABEL.skeleton} is shot down! You get 3 gold`))).toBe(true);
  });
});

describe('loot', () => {
  it('a fallen enemy hands over its own purse; a bare kind rolls a fresh one', () => {
    const e = spawn('bandit', 0, 0);
    e.inventory = { gold: 5, bread: 1 };
    expect(lootFor(e)).toEqual({ gold: 5, bread: 1 });
    expect(lootFor('bandit')).toEqual({}); // Math.random is pinned at 0.999: every chance fails
  });
});
