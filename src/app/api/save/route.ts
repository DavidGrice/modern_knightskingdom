import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/server/session';
import { loadSave, writeSave } from '@/lib/server/db';
import { MAX_SAVE_LENGTH, parseSave } from '@/lib/saveSchema';
import { textUpTo, withStore } from '@/lib/server/respond';
import { sameOrigin } from '@/lib/server/sameOrigin';

// `{ save }` with the save, or null when there is none; `problem` instead when there is one that cannot be read
// (lib/save.ts's fetchSave tells the three apart), `restored` when the one sent is the save before the latest,
// and `damaged` when some of it could not be used and is not in it.
// A save that could not be opened just now is a 503: the menu offers to try again.
export const GET = withStore(async () => {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const stored = loadSave(userId);
  if (stored.status === 'unavailable') return NextResponse.json({ error: stored.problem }, { status: 503 });
  if (stored.status === 'corrupt') return NextResponse.json({ save: null, problem: stored.problem });
  if (stored.status === 'none') return NextResponse.json({ save: null });
  const { save, restored, damaged } = stored;
  return NextResponse.json({ save, ...(restored && { restored }), ...(damaged && { damaged }) });
});

export const PUT = withStore(async (req: Request) => {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const text = await textUpTo(req, MAX_SAVE_LENGTH).catch(() => '');
  if (text === null) return NextResponse.json({ error: 'Save too large.' }, { status: 413 });
  const checked = parseSave(text);
  if (!checked.ok) return NextResponse.json({ error: `Bad save payload: ${checked.problem}.` }, { status: 400 });
  try {
    writeSave(userId, checked.save);
  } catch {
    return NextResponse.json({ error: 'The save could not be written.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
});

/** F-08b · the save sent as the tab closes (lib/save.ts's flushSave): a beacon can only POST. Taken only from the game's
 *  own origin (lib/server/sameOrigin.ts says why), then the same checks and the same write as PUT's. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'A save is taken only from the game itself.' }, { status: 403 });
  return PUT(req);
}
