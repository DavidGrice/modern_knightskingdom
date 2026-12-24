import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { useEnemyStore, type EnemyKind } from '@/game/combat';
import { headY } from '@/game/hitbox';
import { mountScene, type Mounted } from '@/testing/scene';
import HealthBillboard from './HealthBillboard';

let mounted: Mounted;
beforeEach(() => { useEnemyStore.getState().clear(); });
afterEach(async () => { await mounted.unmount(); });

describe("a foe's health bar", () => {
  /** how high over where he stands it is, and whether it is shown */
  async function bar(kind: EnemyKind, standY: number) {
    useEnemyStore.getState().spawn(kind, 3, -4);
    const data = useEnemyStore.getState().enemies.at(-1)!;
    Object.assign(data.mob, { standY });
    data.hp -= 1;
    mounted = await mountScene(createElement(HealthBillboard, { data }));
    await mounted.frames(1);
    const { position: { x, y, z }, visible } = mounted.scene.children[0];
    expect([x, z, visible]).toEqual([3, -4, true]);
    return { over: y - standY, head: headY(data) - standY };
  }

  it('floats over his head, up a hill too', async () => {
    expect((await bar('cedric', 6)).over).toBeCloseTo(2.15, 9);
  });

  it('and over the head of one on a horse, not across his face', async () => {
    const { over, head } = await bar('mountedRaider', 0);
    expect(over - head).toBeCloseTo(0.35, 9);
    expect(over).toBeGreaterThan(3);
  });
});
