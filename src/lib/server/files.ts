// The server's few files under ./data — the accounts, each player's save, the key the sessions are signed with — read
// and written so that neither a crash nor a moment's refusal by the system can lose one.
import fs from 'node:fs';
import path from 'node:path';

/** One of the server's files is there, but cannot be used just now: held by another program, refused, or damaged. The
 *  request is answered 503 (respond.ts's `withStore`), and nothing is ever written over what could not be read. */
export class StoreUnavailable extends Error {}

/** The file's text, or null when there is no such file. Whatever else keeps it from us throws (`what` names it in the
 *  words): that says nothing of what is in it, so no caller may go on as if it were empty. */
export function readIfThere(file: string, what = path.basename(file)): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    throw new StoreUnavailable(`${what} could not be opened just now (${code})`);
  }
}

/** Puts `text` in the file's place in one step: written to a temporary file beside it, flushed to disk, then renamed
 *  over it — a crash at any point leaves either the old file or the new, whole. `keepOld` says, once the new one is
 *  down, whether the old one is fit to keep as `<file>.bak`; `mode` is the new file's permissions. */
export function replaceFile(file: string, text: string, { keepOld, mode }: { keepOld?: () => boolean; mode?: number } = {}) {
  const tmp = `${file}.tmp`;
  const data = Buffer.from(text);
  const fd = fs.openSync(tmp, 'w', mode);
  try {
    // a write may take only part of what it is handed (on some systems that is all a filling disk says): write on
    // until all of it is down, and stop rather than spin on a write that takes nothing
    for (let at = 0; at < data.length;) {
      const n = fs.writeSync(fd, data, at, data.length - at);
      if (n <= 0) throw new Error(`${path.basename(file)} could not be written whole`);
      at += n;
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (keepOld?.()) fs.copyFileSync(file, `${file}.bak`);
  fs.renameSync(tmp, file);
}
