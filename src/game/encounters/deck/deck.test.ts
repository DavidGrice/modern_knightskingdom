// Every meeting there is: it can begin where the game puts it, whatever one answers leads somewhere, and nobody says more
// than one can answer with three keys.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { freshHideouts } from '@/game/hideouts';
import { playerState } from '@/game/playerState';
import { game } from '@/testing/session';
import { goesOn, goTo, meet, onTheWay, talk } from '@/testing/road';
import { stringsIn } from '@/testing/strings';
import { stepFolk, stepThing, useRoad } from '../folk';
import type { Scene } from '../scene';
import { DECK } from '.';

const WALK = (dt: number) => { useRoad.getState().folk.forEach((f) => stepFolk(f, dt)); useRoad.getState().things.forEach(stepThing); };
const RICH = { gold: 200, bread: 2, plank: 4, wood: 8 } as const;
/** what the meetings that come after others need to have happened */
const BEFORE = { road: { met: {}, notes: { fed: 1, magpie: 1, magpieFell: 1, magpieSaved: 1 }, calm: 3 } };
const inOrder = [...DECK].sort((a, b) => a.id.localeCompare(b.id));

/** who has something to say, or says it by themselves within a few seconds */
function firstWords(scene: Scene): void {
  for (let i = 0; i < 16 && !talk(); i++) {
    const [open] = [...scene.folk, ...scene.things].filter((o) => o.offers);
    if (open && i > 1) open.offers!.take();
    else goesOn(scene, 1, WALK);
  }
}

describe('every meeting', () => {
  it.each(inOrder.map((m) => [m.id, m] as const))('%s: each answer leads on, or ends it, whatever one has', (id) => {
    const words = new Set<string>();
    for (const [goods, seed] of [[RICH, 1], [RICH, 2], [{}, 3]] as const) {
      const paths: number[][] = [[]], seen = new Set<string>();
      let tried = 0;
      while (paths.length && tried++ < 60) {
        const path = paths.shift()!, at = onTheWay(goods, structuredClone(BEFORE), 3);
        const scene = meet(id, at, seed);
        expect(scene.folk.size, id).toBeGreaterThan(0);
        if (id === 'cutpurse') { expect(scene.live.pages).toEqual({}); scene.drop(); break; }
        firstWords(scene);
        for (const n of path) talk()!.choices[n].act();
        const now = talk();
        if (now) {
          expect(game().panel).toBe('meeting');
          expect(now.choices.length, now.words).toBeGreaterThan(0);
          expect(now.choices.length, now.words).toBeLessThanOrEqual(3);
          expect(new Set(now.choices.map((c) => c.words)).size, now.words).toBe(now.choices.length);
          expect(now.words, now.words).not.toMatch(/undefined|NaN|null|\[object/);
          words.add(now.words);
          const state = now.choices.map((c) => c.words).join() + now.words;
          if (!seen.has(state)) { seen.add(state); now.choices.forEach((_, i) => paths.push([...path, i])); }
          now.leave();
        }
        expect([talk(), game().panel], `${id} ${path}`).toEqual([null, 'none']);
        goesOn(scene, 2, WALK);
        scene.drop();
        expect([useRoad.getState().folk, useRoad.getState().things, useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying')]).toEqual([[], [], []]);
      }
    }
    if (id !== 'cutpurse') expect(words.size, id).toBeGreaterThan(1);
  });

  it('waits to be met: it is all there some seconds later, though nobody has seen it yet', () => {
    for (const { id } of inOrder) {
      const at = onTheWay(RICH, structuredClone(BEFORE), 45), scene = meet(id, at), many = scene.folk.size;
      goTo(playerState, { x: 2 * playerState.x - at.x, z: 2 * playerState.z - at.z });
      expect([goesOn(scene, 8, WALK), scene.folk.size], id).toEqual([true, many]);
      scene.drop();
    }
  });

  it('is over once the player has walked on and nobody of it is in sight', () => {
    for (const { id } of inOrder) {
      const at = onTheWay(RICH, structuredClone(BEFORE), 30), scene = meet(id, at);
      goTo({ x: 0, z: 0 }, { x: 0, z: -1 });
      scene.end();
      expect(goesOn(scene, 90, WALK), id).toBe(false);
    }
  });

  it('with a highwayman: some say whose they are, while a band has any men', () => {
    const says = (strength: number) => Array.from({ length: 12 }, (_, seed) => {
      const at = onTheWay(RICH, { ...structuredClone(BEFORE), hideouts: freshHideouts(5).map((h) => ({ ...h, strength })) }, 3), scene = meet('highwayman', at, seed);
      firstWords(scene);
      const { words } = talk()!;
      scene.drop();
      return words.startsWith('Captain Ulf Longtooth sends greetings');
    });
    expect(says(2)).toEqual(expect.arrayContaining([true, false]));
    expect(says(0)).not.toContain(true);
  });

  it('has a name of its own', () => {
    expect(new Set(DECK.map((m) => m.id)).size).toBe(DECK.length);
  });

  it('speaks in plain sentences: no long dash, no drawn face', () => {
    const files = readdirSync(join(import.meta.dirname, '..'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
    const slips = files.flatMap((f) => stringsIn(join(import.meta.dirname, '..', f)).filter(({ text }) => /[—–]|(?![©®™])\p{Extended_Pictographic}/u.test(text)).map(({ text, line }) => `${f}:${line} ${text}`));
    expect(slips).toEqual([]);
  });
});
