import { beforeEach, describe, expect, it } from 'vitest';
import { activeRanged, bowDrawn, combatState } from './combat';
import { gameClock } from './clock';
import { crewState, leaveEngine } from './crew';
import { standard } from './crafting/designs';
import { NPC_BY_ID } from './data/npcs';
import type { WeaponSlot } from './data/weapons';
import { playerHolds } from './inHand';
import { playerState } from './playerState';
import { ridingState } from './riding';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, ItemId } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const give = (...items: ItemId[]) => useGameStore.setState({ inventory: Object.fromEntries(items.map((item) => [item, 1])) });
/** one as the forge always makes it */
const made = (kind: WeaponSlot) => expect.objectContaining(standard(kind, 'base'));
const before = (targetKind: string | null) => useGameStore.setState({ targetKind } as never);

beforeEach(() => {
  useGameStore.getState().newGame(HERO);
  before(null);
  Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword', rangedWeapon: 'crossbow', drawStart: 0 });
  Object.assign(ridingState, { active: false });
  Object.assign(combatState, { galloping: false });
  return () => {
    Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword', rangedWeapon: 'crossbow', drawStart: 0, galloping: false });
    ridingState.active = false;
  };
});

describe('what the player has in hand', () => {
  it('nothing that is not theirs: bare fists, and the weapon readied once they own one, the best of its kind', () => {
    give();
    expect(playerHolds()).toEqual({ has: 'fists', tier: 'base', design: null, loaded: false, shield: false });
    give('sword');
    expect(playerHolds()).toMatchObject({ has: 'sword', tier: 'base' });
    give('sword', 'sword_forged', 'shield');
    expect(playerHolds()).toMatchObject({ has: 'sword', tier: 'forged', shield: true });
    combatState.meleeWeapon = 'halberd'; // (readied, and none owned: the sword)
    expect(playerHolds()).toMatchObject({ has: 'sword', tier: 'forged' });
    give('sword', 'halberd_crested');
    expect(playerHolds()).toMatchObject({ has: 'halberd', tier: 'crested' });
  });

  it('a crossbow or a bow readied, with what they shoot if there is any; and no shield beside a bow', () => {
    combatState.weapon = 'ranged';
    give('sword', 'crossbow', 'shield');
    expect(playerHolds()).toEqual({ has: 'crossbow', tier: 'base', design: made('crossbow'), loaded: false, shield: true });
    give('sword', 'crossbow', 'shield', 'bolt');
    expect(playerHolds().loaded).toBe(true);
    combatState.rangedWeapon = 'longbow';
    expect(playerHolds().has).toBe('sword'); // (none owned)
    give('longbow', 'shield', 'bolt');
    expect(playerHolds()).toEqual({ has: 'longbow', tier: 'base', design: made('longbow'), loaded: false, shield: false });
    give('longbow', 'arrow');
    expect(playerHolds().loaded).toBe(true);
  });

  it('the very one of its kind that they fight with, as it was made: the finest, and of the finest one of their own', () => {
    give('sword');
    useGameStore.setState({ inventory: { sword: 2, spear: 1 } });
    const own = { ...standard('sword', 'base'), metal: 'gold', grip: 'oak', jewels: [{ stone: 'ruby', cut: 'clear' }] } as const;
    const [first, ...rest] = useGameStore.getState().pieces;
    useGameStore.setState({ pieces: [first, ...rest.map((p) => (p.kind === 'sword' ? { ...p, ...own } : p))] });
    expect(playerHolds()).toMatchObject({ has: 'sword', design: own });
    combatState.meleeWeapon = 'spear';
    expect(playerHolds().design).toMatchObject(standard('spear', 'base'));
    give('sword', 'pickaxe');
    before('rock');
    expect(playerHolds()).toMatchObject({ has: 'pickaxe', design: null }); // (a tool is no weapon)
  });

  it('nothing at a siege engine: both hands are on that', () => {
    give('sword', 'shield', 'crossbow', 'bolt');
    crewState.engineId = 'b901';
    expect(playerHolds()).toEqual({ has: 'fists', tier: 'base', design: null, loaded: false, shield: false });
    leaveEngine();
    expect(playerHolds()).toMatchObject({ has: 'sword', shield: true });
  });

  it('the tool for the work before them, if they have it, instead of a sword: not instead of a crossbow at the ready', () => {
    give('sword', 'pickaxe', 'axe', 'crossbow');
    const seen = ['rock', 'tree', 'fishing', 'construct', 'herb', 'npc'].map((kind) => { before(kind); return playerHolds().has; });
    expect(seen).toEqual(['pickaxe', 'axe', 'sword', 'sword', 'sword', 'sword']); // (neither rod nor hammer of theirs)
    give('fishing_rod', 'hammer');
    before('fishing');
    expect(playerHolds().has).toBe('rod');
    before('construct');
    expect(playerHolds().has).toBe('hammer');
    give('pickaxe', 'crossbow');
    combatState.weapon = 'ranged';
    before('rock');
    expect(playerHolds().has).toBe('crossbow');
  });

  it('the lance, on a pass at Richard; whatever else they have readied', () => {
    const { x, z, world, revealAfterQuest } = NPC_BY_ID.richard;
    give('sword', 'crossbow');
    combatState.weapon = 'ranged';
    useGameStore.setState({ destination: world!, completedQuests: [revealAfterQuest!] });
    Object.assign(playerState, { x, z: z + 8 });
    expect(playerHolds().has).toBe('crossbow');
    ridingState.active = true;
    combatState.galloping = true;
    expect(playerHolds()).toMatchObject({ has: 'lance', tier: 'base' });
    playerState.z = z + 40;
    expect(playerHolds().has).toBe('crossbow');
  });
});

describe('the bow and the crossbow', () => {
  it('are readied only when the player owns them', () => {
    give('longbow');
    expect(activeRanged()).toBeNull(); // (a sword is readied)
    combatState.weapon = 'ranged';
    expect(activeRanged()).toBeNull(); // (the crossbow, of which there is none)
    combatState.rangedWeapon = 'longbow';
    expect(activeRanged()).toBe('longbow');
  });
  it('a bow is drawn further the longer the string is held, and no further than all the way', () => {
    expect(bowDrawn()).toBe(0);
    combatState.drawStart = gameClock.now() - 550;
    expect(bowDrawn()).toBeCloseTo(0.5, 6);
    combatState.drawStart = gameClock.now() - 5000;
    expect(bowDrawn()).toBe(1);
  });
});
