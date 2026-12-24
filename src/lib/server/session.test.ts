import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the browser's cookies, as next/headers hands them to a route
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => { jar.set(name, value); },
    delete: (name: string) => { jar.delete(name); },
  }),
}));

let dir: string;
const key = () => path.join(dir, 'data', 'session-secret');
/** the module as a server just started has it: no key in hand yet */
const server = async () => { vi.resetModules(); return import('./session'); };
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-session-'));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  jar.clear();
});
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

describe('a session', () => {
  it('is known again, by the same server and by the next one started', async () => {
    const s = await server();
    expect(await s.getSessionUserId()).toBeNull();
    await s.setSessionCookie('u1');
    expect(await s.getSessionUserId()).toBe('u1');
    expect(await (await server()).getSessionUserId()).toBe('u1');
    await s.clearSessionCookie();
    expect(await s.getSessionUserId()).toBeNull();
  });

  it('is nobody\'s once touched, or past its time', async () => {
    const s = await server();
    await s.setSessionCookie('u1');
    const token = jar.get('kk_session')!;
    for (const forged of [token.replace('u1', 'u2'), token.slice(0, -1), 'u1', '']) {
      jar.set('kk_session', forged);
      expect(await s.getSessionUserId()).toBeNull();
    }
    jar.set('kk_session', token);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 86_400_000);
    expect(await s.getSessionUserId()).toBeNull();
  });
});

describe('the key it is signed with', () => {
  it('an empty key file signs nothing: a key is made in its place', async () => {
    fs.mkdirSync(path.join(dir, 'data'));
    fs.writeFileSync(key(), '');
    const s = await server();
    await s.setSessionCookie('u1');
    expect(fs.readFileSync(key(), 'utf8')).toMatch(/^[0-9a-f]{64}$/);
    // one signed with no key at all is not taken
    const { createHmac } = await import('node:crypto');
    const payload = `u2.${Date.now() + 60_000}`;
    jar.set('kk_session', `${payload}.${createHmac('sha256', '').update(payload).digest('hex')}`);
    expect(await s.getSessionUserId()).toBeNull();
  });

  it('is never replaced because it could not be read just now', async () => {
    await (await server()).setSessionCookie('u1');
    const kept = fs.readFileSync(key(), 'utf8');
    const next = await server();
    vi.spyOn(fs, 'readFileSync').mockImplementationOnce(() => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); });
    await expect(next.getSessionUserId()).rejects.toThrow('session-secret could not be opened just now (EBUSY)');
    expect(fs.readFileSync(key(), 'utf8')).toBe(kept);
    expect(await next.getSessionUserId()).toBe('u1');
  });
});
