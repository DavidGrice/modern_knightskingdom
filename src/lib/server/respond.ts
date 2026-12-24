// What every API route needs of a request and of the server's files, in one place: a body read no further than it may
// be long, JSON that is never anything but a record, and a 503 in place of a crash when a file cannot be used just now.
import { NextResponse } from 'next/server';
import { StoreUnavailable } from './files';

/** The request's body as text, or null once it runs past `max` bytes. Counted as it arrives: the length a request
 *  gives for itself may be missing (a chunked one has none) or wrong. */
export async function textUpTo(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return new TextDecoder().decode(Buffer.concat(chunks));
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}

/** The longest a small JSON body (a name and a password) may run */
const MAX_JSON_BYTES = 16 * 1024;

/** The body's JSON object — an empty one for anything else (no JSON, `null`, a list, one far too long), so a route
 *  picks its fields out without a check of its own */
export async function jsonRecord(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = JSON.parse((await textUpTo(req, MAX_JSON_BYTES)) ?? '');
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The route, answering 503 where one of the server's files cannot be used just now (files.ts): the player is asked to
 *  try again rather than told he has no account or no save */
export function withStore<A extends unknown[]>(route: (...args: A) => Promise<NextResponse>) {
  return async (...args: A): Promise<NextResponse> => {
    try {
      return await route(...args);
    } catch (e) {
      if (!(e instanceof StoreUnavailable)) throw e;
      console.error(`[server] ${e.message}`);
      return NextResponse.json({ error: "The castle's records cannot be read just now. Try again in a moment." }, { status: 503 });
    }
  };
}
