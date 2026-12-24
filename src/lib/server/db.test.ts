import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveGame } from '@/game/types';
import { SAVE_VERSION } from '@/lib/saveSchema';
import { StoreUnavailable } from './files';

// db.ts keeps its files under process.cwd()/data, decided when it loads: it is loaded here, after the working
// directory is pointed at a scratch one, so these tests never touch the project's own data/
let dir: string;
let db: typeof import('./db');
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-saves-'));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  db = await import('./db');
});
afterAll(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

const save = (day: number) => ({
  version: SAVE_VERSION, character: { name: 'Test' }, inventory: {}, unlocks: [], completedQuests: [], questProgress: {}, buildings: [], dayCount: day,
}) as unknown as SaveGame;
const file = (id: string) => path.join(dir, 'data', 'saves', `${id}.json`);
const dayOn = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8')).dayCount;
const dayLoaded = (id: string) => {
  const r = db.loadSave(id);
  return r.status === 'ok' ? r.save.dayCount : r.status;
};

describe("the server's saves", () => {
  it('reads none, then the save written, whole, with nothing left over', () => {
    expect(db.loadSave('a')).toEqual({ status: 'none' });
    db.writeSave('a', save(1));
    expect(db.loadSave('a')).toEqual({ status: 'ok', save: save(1), restored: false });
    expect(fs.existsSync(`${file('a')}.tmp`)).toBe(false);
    expect(fs.existsSync(`${file('a')}.bak`)).toBe(false); // there was nothing before it to keep
  });

  it('keeps the save it replaces as the .bak, and falls back on it when the latest cannot be read', () => {
    db.writeSave('b', save(1));
    db.writeSave('b', save(2));
    expect(dayOn(`${file('b')}.bak`)).toBe(1);
    fs.writeFileSync(file('b'), '{"version":1,"charac'); // torn
    expect(db.loadSave('b')).toEqual({ status: 'ok', save: save(1), restored: true });
  });

  it('never keeps an unreadable save over a good .bak', () => {
    db.writeSave('c', save(1));
    db.writeSave('c', save(2));
    fs.writeFileSync(file('c'), 'not a save');
    db.writeSave('c', save(3));
    expect(dayOn(`${file('c')}.bak`)).toBe(1);
    expect(dayLoaded('c')).toBe(3);
  });

  it('says why a save cannot be read, when the .bak cannot be either', () => {
    db.writeSave('d', save(1));
    fs.writeFileSync(file('d'), '[]');
    expect(db.loadSave('d')).toEqual({ status: 'corrupt', problem: 'it is not a save at all' });
  });

  it('does not fall back past a save from a newer game, and keeps it as the .bak when one is written over it', () => {
    db.writeSave('f', save(1));
    db.writeSave('f', save(2));
    fs.writeFileSync(file('f'), JSON.stringify({ ...save(3), version: 99 }));
    expect(db.loadSave('f')).toEqual({ status: 'corrupt', problem: 'it was made by a newer version of the game (save version 99)', newer: true });
    db.writeSave('f', save(4)); // a new game, started after the menu asked
    expect(JSON.parse(fs.readFileSync(`${file('f')}.bak`, 'utf8')).version).toBe(99);
    expect(dayLoaded('f')).toBe(4);
  });

  it('does not take a save it could not open just now for a damaged one', () => {
    db.writeSave('g', save(1));
    db.writeSave('g', save(2));
    vi.spyOn(fs, 'readFileSync').mockImplementationOnce(() => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); });
    expect(db.loadSave('g')).toEqual({ status: 'unavailable', problem: 'the save could not be opened just now (EBUSY)' });
    expect(dayLoaded('g')).toBe(2);
  });

  it('writes on through a write that takes only part, and stops at one that takes nothing', () => {
    const real = fs.writeSync;
    vi.spyOn(fs, 'writeSync').mockImplementationOnce(((fd: number, buf: Buffer, at: number) => real(fd, buf, at, 10)) as typeof fs.writeSync);
    db.writeSave('h', save(1));
    expect(db.loadSave('h')).toEqual({ status: 'ok', save: save(1), restored: false });
    vi.spyOn(fs, 'writeSync').mockImplementationOnce(() => 0);
    expect(() => db.writeSave('h', save(2))).toThrow('could not be written whole');
    expect(dayLoaded('h')).toBe(1);
  });

  it('leaves the old save whole when a write dies part-way', () => {
    db.writeSave('e', save(1));
    // dies writing the new save out…
    vi.spyOn(fs, 'writeSync').mockImplementationOnce(() => { throw new Error('killed'); });
    expect(() => db.writeSave('e', save(2))).toThrow('killed');
    expect(dayLoaded('e')).toBe(1);
    // …or after, before the new one takes the old one's place
    vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('killed'); });
    expect(() => db.writeSave('e', save(3))).toThrow('killed');
    expect(dayLoaded('e')).toBe(1);
    db.writeSave('e', save(4));
    expect(dayLoaded('e')).toBe(4);
  });
});

describe('the accounts', () => {
  const users = () => path.join(dir, 'data', 'users.json');
  const names = () => (JSON.parse(fs.readFileSync(users(), 'utf8')) as { username: string }[]).map((u) => u.username);
  beforeEach(() => { fs.rmSync(users(), { force: true }); fs.rmSync(`${users()}.bak`, { force: true }); });

  it('signs in with the password it was made with, and with no other; a name is taken in any case', async () => {
    const made = await db.createUser('Alric', 'oaken');
    expect(made).toMatchObject({ username: 'Alric' });
    expect(await db.verifyUser('alric', 'oaken')).toEqual(made);
    expect(await db.verifyUser('Alric', 'Oaken')).toBeNull();
    expect(await db.verifyUser('Beda', 'oaken')).toBeNull();
    expect(await db.createUser('ALRIC', 'other')).toEqual({ error: 'That name is already taken.' });
    expect(await db.createUser('Beda', 'x'.repeat(201))).toEqual({ error: 'Password must be at most 200 characters.' });
  });

  it('two asking for one name at once: one gets it', async () => {
    const both = await Promise.all([db.createUser('Alric', 'first'), db.createUser('alric', 'second')]);
    expect(both.filter((r) => 'id' in r)).toHaveLength(1);
    expect(names()).toHaveLength(1);
  });

  it('a list that cannot be opened just now is not taken for none: nobody new is written over the rest', async () => {
    await db.createUser('Alric', 'oaken');
    const real = fs.readFileSync;
    const spy = vi.spyOn(fs, 'readFileSync').mockImplementation(((file: string, ...a: []) => {
      if (String(file).endsWith('users.json')) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      return real(file, ...a);
    }) as typeof fs.readFileSync);
    await expect(db.createUser('Beda', 'milled')).rejects.toThrow('users.json could not be opened just now (EBUSY)');
    await expect(db.verifyUser('Alric', 'oaken')).rejects.toThrow(StoreUnavailable);
    spy.mockRestore();
    expect(names()).toEqual(['Alric']);
  });

  it('a damaged list falls back on the one before it, and with none whole refuses to start another', async () => {
    await db.createUser('Alric', 'oaken');
    await db.createUser('Beda', 'milled');
    fs.writeFileSync(users(), '[{"id":"1","user'); // torn
    expect(await db.verifyUser('Alric', 'oaken')).toMatchObject({ username: 'Alric' });
    await db.createUser('Gunnar', 'smithy');
    expect(names()).toEqual(['Alric', 'Gunnar']); // Beda came after the list that was kept
    fs.writeFileSync(users(), '');
    fs.writeFileSync(`${users()}.bak`, '{}');
    await expect(db.createUser('Osric', 'tanner')).rejects.toThrow('users.json is damaged');
    expect(fs.readFileSync(users(), 'utf8')).toBe('');
  });
});
