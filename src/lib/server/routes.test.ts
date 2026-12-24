import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MAX_SAVE_LENGTH, SAVE_VERSION } from '@/lib/saveSchema';
import { MAX_FAILED } from './attempts';

// The API routes, called as the server calls them, on a scratch data/ of their own (db.test.ts's way)
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => { jar.set(name, value); },
    delete: (name: string) => { jar.delete(name); },
  }),
}));
let dir: string;
let api: {
  login: typeof import('@/app/api/auth/login/route');
  register: typeof import('@/app/api/auth/register/route');
  me: typeof import('@/app/api/auth/me/route');
  save: typeof import('@/app/api/save/route');
  tables: typeof import('@/app/api/worldeditor/save/route');
};
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-routes-'));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  api = {
    login: await import('@/app/api/auth/login/route'), register: await import('@/app/api/auth/register/route'),
    me: await import('@/app/api/auth/me/route'), save: await import('@/app/api/save/route'),
    tables: await import('@/app/api/worldeditor/save/route'),
  };
});
afterAll(() => { vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

const send = (body: BodyInit, headers: Record<string, string> = {}, method = 'POST') =>
  new Request('http://localhost:3000/api', { method, body, headers: { host: 'localhost:3000', ...headers }, duplex: 'half' } as RequestInit);
const status = async (res: Promise<Response>) => (await res).status;
const save = { version: SAVE_VERSION, character: { name: 'Test' }, inventory: {}, unlocks: [], completedQuests: [], questProgress: {}, buildings: [] };

describe('the account routes', () => {
  it('answer a body that is no record of a name and a password with 400, whatever it is', async () => {
    for (const body of ['null', '[]', '7', '', '{"username":1,"password":"x"}', `{"username":"a","password":"${'x'.repeat(20_000)}"}`]) {
      expect(await status(api.login.POST(send(body)))).toBe(400);
      expect(await status(api.register.POST(send(body)))).toBe(400);
    }
  });

  it('register, sign in, and stop taking guesses', async () => {
    expect(await status(api.register.POST(send('{"username":"Alric","password":"oaken"}')))).toBe(200);
    expect(await (await api.me.GET()).json()).toMatchObject({ user: { username: 'Alric' }, hasSave: false });
    expect(await status(api.login.POST(send('{"username":"alric","password":"oaken"}')))).toBe(200);
    for (let i = 0; i < MAX_FAILED; i++) expect(await status(api.login.POST(send('{"username":"alric","password":"guess"}')))).toBe(401);
    expect(await status(api.login.POST(send('{"username":"alric","password":"oaken"}')))).toBe(429);
  });

  it('say so when the accounts cannot be read just now', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    vi.spyOn(fs, 'readFileSync').mockImplementationOnce(() => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); });
    const res = await api.login.POST(send('{"username":"beda","password":"oaken"}'));
    expect([res.status, await res.json()]).toEqual([503, { error: "The castle's records cannot be read just now. Try again in a moment." }]);
  });
});

describe('the save route', () => {
  it('takes a save from the game and hands it back; refuses one from another site, and one that runs on past the limit', async () => {
    const text = JSON.stringify(save);
    expect(await status(api.save.PUT(send(text, {}, 'PUT')))).toBe(200);
    expect(await (await api.save.GET()).json()).toEqual({ save });
    expect(await status(api.save.POST(send(text, { origin: 'http://localhost:3000' })))).toBe(200);
    expect(await status(api.save.POST(send(text, { origin: 'http://evil.example' })))).toBe(403);
    // sent in pieces, with no length given for it: stopped once it is past
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({ pull(c) { sent += 65_536; c.enqueue(new Uint8Array(65_536).fill(32)); } });
    expect(await status(api.save.PUT(send(endless, {}, 'PUT')))).toBe(413);
    expect(sent).toBeLessThan(MAX_SAVE_LENGTH * 2);
    expect(await (await api.save.GET()).json()).toEqual({ save });
  });
});

describe('the world editor\'s route', () => {
  it('writes for the editor\'s own page alone, and only the tables it has', async () => {
    const rows = JSON.stringify({ table: 'grounds', data: [] });
    expect(await status(api.tables.POST(send(rows, { origin: 'http://evil.example' })))).toBe(403);
    expect(await status(api.tables.POST(send(JSON.stringify({ table: 'constructor', data: [] }), { origin: 'http://localhost:3000' })))).toBe(400);
    fs.mkdirSync(path.join(dir, 'src/game/data'), { recursive: true });
    expect(await status(api.tables.POST(send(rows, { origin: 'http://localhost:3000' })))).toBe(200);
    expect(fs.readFileSync(path.join(dir, 'src/game/data/grounds.generated.json'), 'utf8')).toBe('[]\n');
  });
});
