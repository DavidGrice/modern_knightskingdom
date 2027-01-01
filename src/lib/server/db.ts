// Tiny JSON-file persistence layer (users + per-user save games).
// Lives in ./data at the project root; created on demand.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { SaveGame } from '@/game/types';
import { parseSave } from '@/lib/saveSchema';
import { readIfThere, replaceFile, StoreUnavailable } from './files';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SAVES_DIR = path.join(DATA_DIR, 'saves');

interface UserRecord {
  id: string;
  username: string;
  salt: string;
  hash: string;
  createdAt: string;
}

function ensureDirs() {
  fs.mkdirSync(SAVES_DIR, { recursive: true });
}

/** the list in a file's text, or null when it is not one */
function parseUsers(text: string | null): UserRecord[] | null {
  try {
    const list: unknown = JSON.parse(text ?? '');
    const whole = Array.isArray(list) && list.every((u) => ['id', 'username', 'salt', 'hash'].every((k) => typeof u?.[k] === 'string'));
    return whole ? list : null;
  } catch {
    return null;
  }
}

/** Every account. None only where there is no list yet: one that cannot be opened just now, or is damaged with no
 *  whole `.bak` beside it, throws (files.ts) — taken for an empty list, it would be written back at the next
 *  registration with that one account in it, and every other lost. */
function loadUsers(): UserRecord[] {
  ensureDirs();
  const text = readIfThere(USERS_FILE);
  if (text === null) return [];
  const users = parseUsers(text) ?? parseUsers(readIfThere(`${USERS_FILE}.bak`));
  if (!users) throw new StoreUnavailable('users.json is damaged, and there is no whole users.json.bak to go back to');
  return users;
}

function saveUsers(users: UserRecord[]) {
  ensureDirs();
  replaceFile(USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600, keepOld: () => parseUsers(readIfThere(USERS_FILE)) !== null });
}

const scrypt = promisify(crypto.scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
/** worked out off the main thread: every other player's request goes on meanwhile */
async function hashPassword(password: string, salt: string): Promise<string> {
  return (await scrypt(password, salt, 32)).toString('hex');
}

function findUser(username: string): UserRecord | undefined {
  return loadUsers().find((u) => u.username.toLowerCase() === username.toLowerCase());
}

export function getUserById(id: string): UserRecord | undefined {
  return loadUsers().find((u) => u.id === id);
}

/** far past any password anyone types */
const MAX_PASSWORD = 200;

export async function createUser(username: string, password: string): Promise<UserRecord | { error: string }> {
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return { error: 'Username must be 3-20 letters, numbers or underscores.' };
  }
  if (password.length < 4) return { error: 'Password must be at least 4 characters.' };
  if (password.length > MAX_PASSWORD) return { error: `Password must be at most ${MAX_PASSWORD} characters.` };
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await hashPassword(password, salt);
  // the list is read, added to and written back with nothing in between: of two asking for one name at once, one gets it
  const users = loadUsers();
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return { error: 'That name is already taken.' };
  }
  const user: UserRecord = { id: crypto.randomUUID(), username, salt, hash, createdAt: new Date().toISOString() };
  saveUsers([...users, user]);
  return user;
}

/** The account, if the password is its own. A name nobody has takes as long to refuse as a wrong password does. */
export async function verifyUser(username: string, password: string): Promise<UserRecord | null> {
  const user = findUser(username);
  const hash = await hashPassword(password, user?.salt ?? 'nobody');
  if (!user || user.hash.length !== hash.length) return null;
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(user.hash)) ? user : null;
}

// ---- save games ----
// CLN-09 · a save is written so that no crash part-way can leave it torn, and the one it replaces is kept beside it
// (`<id>.json.bak`) for a load to fall back on when the latest is damaged.

/** What is on disk for a player: a save to load (`restored` when it is the `.bak`, `damaged` when some of it could not be
 *  used and is left out), none, one that cannot be read
 *  (`newer` when it is whole but from a newer game), or one that could not be opened just now. */
export type StoredSave =
  | { status: 'ok'; save: SaveGame; restored: boolean; damaged?: true }
  | { status: 'none' }
  | { status: 'corrupt'; problem: string; newer?: true }
  | { status: 'unavailable'; problem: string };

const saveFile = (userId: string) => path.join(SAVES_DIR, `${userId}.json`);

function readSaveFile(file: string): StoredSave {
  let text: string | null;
  try {
    text = readIfThere(file, 'the save');
  } catch (e) {
    return { status: 'unavailable', problem: (e as StoreUnavailable).message };
  }
  if (text === null) return { status: 'none' };
  const r = parseSave(text);
  return r.ok ? { status: 'ok', save: r.save, restored: false, ...(r.damaged && { damaged: true }) } : { status: 'corrupt', problem: r.problem, newer: r.newer };
}

/** The player's save — or, when the latest is damaged, the one before it, marked `restored`. Never the one before a
 *  latest that is only out of reach just now, or only from a newer game: loading the older one there would see it
 *  written back over the latest at the first autosave. */
export function loadSave(userId: string): StoredSave {
  ensureDirs();
  const file = saveFile(userId);
  const latest = readSaveFile(file);
  if (latest.status !== 'corrupt' || latest.newer) return latest;
  const before = readSaveFile(`${file}.bak`);
  return before.status === 'ok' ? { ...before, restored: true } : latest;
}

/** The new save takes the old one's place in one step (files.ts's replaceFile). The old one becomes the `.bak` first if
 *  it is whole (one this game can load, or one a newer game wrote); a damaged one is never kept over a good `.bak`. */
export function writeSave(userId: string, save: SaveGame) {
  ensureDirs();
  const file = saveFile(userId);
  replaceFile(file, JSON.stringify(save), {
    keepOld: () => {
      const old = readSaveFile(file);
      return old.status === 'ok' || (old.status === 'corrupt' && !!old.newer);
    },
  });
}
