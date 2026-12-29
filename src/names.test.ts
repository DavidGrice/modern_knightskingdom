// Holds every name in src to what a build asks of it wherever it is made. An import names no extension, and each tool takes
// the first it tries that is there: Next's webpack `.tsx` before `.ts`, TypeScript and vite `.ts` before `.tsx`. So in one
// folder no two names may be the same but for their capitals, nor two files of code the same but for their extension.
// door/ had turntable.ts beside Turntable.tsx, one name to an import on a disk to which a capital is the same letter
// (Windows, a Mac): there webpack took the component for `./turntable`, TypeScript and vite what it turns for
// `./Turntable`, and neither has what the other was asked for. On the Linux that CI builds on each found its own.
import { readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** what an import may leave off: all that Next's webpack (`resolve.extensions`), vite or TypeScript put there themselves */
const LEFT_OFF = /\.(d\.ts|js|mjs|jsx|ts|mts|tsx|json|wasm)$/i;
/** those of them that are code: of two such files with one name, the tools do not all take the same */
const CODE = /(?<!\.d)\.(js|mjs|jsx|ts|mts|tsx)$/i;
/** an entry as an import names it */
const named = (entry: string) => basename(entry).replace(LEFT_OFF, '');

/** Those of `entries` (files and folders, by their paths) that an import could take for one another, on some disk or by
 *  some tool. */
function mistaken(entries: string[]): string[][] {
  const alike = new Map<string, string[]>(); // (by their folder, and their name as a disk without capitals reads it)
  for (const entry of entries) {
    const as = join(dirname(entry), named(entry).toLowerCase());
    alike.set(as, [...(alike.get(as) ?? []), entry]);
  }
  return [...alike.values()].filter((those) => new Set(those.map(named)).size > 1 // (apart by their capitals alone)
    || new Set(those.map((entry) => basename(entry).toLowerCase())).size < those.length // (or by those of the extension)
    || those.filter((entry) => CODE.test(entry)).length > 1); // (or by which kind of code they are)
}

describe('the names in src', () => {
  it('are each one thing to an import, folder by folder: it names no extension, and takes whichever a tool finds first', () => {
    const entries = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' });
    expect(entries.length).toBeGreaterThan(500);
    expect(mistaken(entries)).toEqual([]);
  });

  it('may be the same where every tool finds the same one on every disk: a folder beside its file, code beside what is none', () => {
    const alone = [
      'door/Turntable.test.ts', 'door/door.css', 'door/Door.tsx', 'game/combat.ts', 'game/combat', 'game/combat/blows.ts', 'hud/Combat.tsx',
      'basis/coder.js', 'basis/coder.wasm', 'data/sets.ts', 'data/sets.json', 'lib/old.js', 'lib/old.d.ts',
    ];
    expect(mistaken(alone)).toEqual([]);
    expect(mistaken([
      ...alone, 'door/Turntable.tsx', 'door/turntable.ts', 'kit/index.ts', 'kit/Index', 'kit/Index/index.ts', 'styles/Lane.css', 'styles/lane.css',
      'types/shapes.d.ts', 'types/Shapes.ts', 'data/quests.JSON', 'data/quests.json', 'hud/Dial.ts', 'hud/Dial.tsx',
    ])).toEqual([
      ['door/Turntable.tsx', 'door/turntable.ts'], ['kit/index.ts', 'kit/Index'], ['styles/Lane.css', 'styles/lane.css'],
      ['types/shapes.d.ts', 'types/Shapes.ts'], ['data/quests.JSON', 'data/quests.json'], ['hud/Dial.ts', 'hud/Dial.tsx'],
    ]);
  });

  it.each(['d.ts', 'js', 'mjs', 'jsx', 'ts', 'mts', 'tsx', 'json', 'wasm'])('are one name with a folder in other capitals, whatever an import leaves off: .%s', (ending) => {
    expect(mistaken([`a/One.${ending}`, 'a/one'])).toEqual([[`a/One.${ending}`, 'a/one']]);
  });
});
