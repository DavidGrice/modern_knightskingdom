import { NextResponse } from 'next/server';
import { noteFailed, noteSignedIn, tooManyFailed } from '@/lib/server/attempts';
import { verifyUser } from '@/lib/server/db';
import { jsonRecord, withStore } from '@/lib/server/respond';
import { setSessionCookie } from '@/lib/server/session';

export const POST = withStore(async (req: Request) => {
  const { username, password } = await jsonRecord(req);
  if (typeof username !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ error: 'Missing credentials.' }, { status: 400 });
  }
  const tries = `${req.headers.get('x-forwarded-for') ?? ''}|${username.toLowerCase().slice(0, 40)}`;
  if (tooManyFailed(tries)) {
    return NextResponse.json({ error: 'Too many wrong passwords. Try again in a few minutes.' }, { status: 429 });
  }
  const user = await verifyUser(username, password);
  if (!user) {
    noteFailed(tries);
    return NextResponse.json({ error: 'Wrong name or password.' }, { status: 401 });
  }
  noteSignedIn(tries);
  await setSessionCookie(user.id);
  return NextResponse.json({ user: { id: user.id, username: user.username } });
});
