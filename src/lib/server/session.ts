// HMAC-signed session tokens stored in an httpOnly cookie.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { readIfThere, replaceFile } from './files';

const COOKIE = 'kk_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** the shortest key that signs anything: an empty file, left by a write cut short, would sign every forged cookie */
const MIN_SECRET = 32;

let cachedSecret: string | null = null;
/** The key every session is signed with, made the first time one is needed. A key file that cannot be opened just now
 *  throws (files.ts) rather than being replaced: a new key would sign every player out. */
function secret(): string {
  if (cachedSecret) return cachedSecret;
  const file = path.join(process.cwd(), 'data', 'session-secret');
  const kept = readIfThere(file);
  if (kept !== null && kept.trim().length >= MIN_SECRET) return (cachedSecret = kept);
  const made = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  replaceFile(file, made, { mode: 0o600 });
  return (cachedSecret = made);
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', secret()).update(payload).digest('hex');
}

function makeToken(userId: string): string {
  const payload = `${userId}.${Date.now() + MAX_AGE * 1000}`;
  return `${payload}.${sign(payload)}`;
}

function parseToken(token: string | undefined): string | null {
  if (!token) return null;
  const idx = token.lastIndexOf('.');
  if (idx < 0) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const [userId, expiry] = payload.split('.');
  if (!userId || Number(expiry) < Date.now()) return null;
  return userId;
}

export async function setSessionCookie(userId: string) {
  (await cookies()).set(COOKIE, makeToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE,
    path: '/',
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(COOKIE);
}

export async function getSessionUserId(): Promise<string | null> {
  return parseToken((await cookies()).get(COOKIE)?.value);
}
