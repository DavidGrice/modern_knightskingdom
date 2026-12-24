import { NextResponse } from 'next/server';
import { createUser } from '@/lib/server/db';
import { jsonRecord, withStore } from '@/lib/server/respond';
import { setSessionCookie } from '@/lib/server/session';

export const POST = withStore(async (req: Request) => {
  const { username, password } = await jsonRecord(req);
  if (typeof username !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ error: 'Missing credentials.' }, { status: 400 });
  }
  const result = await createUser(username, password);
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });
  await setSessionCookie(result.id);
  return NextResponse.json({ user: { id: result.id, username: result.username } });
});
