import { NextResponse } from 'next/server';
import fs from 'node:fs';
import { WORLD_TABLES, worldEditorEnabled, worldTableFile, type WorldTable } from '@/lib/server/worldEditorGate';
import { getSessionUserId } from '@/lib/server/session';
import { getUserById } from '@/lib/server/db';

// Reads straight off disk rather than importing the .generated.json modules
// — a save from this same editor must show up on the next load with no dev
// server restart, and re-`import`ing a module Node has already cached isn't
// guaranteed to pick up a file that changed underneath it.
export async function GET() {
  if (!worldEditorEnabled()) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  const userId = await getSessionUserId();
  const user = userId ? getUserById(userId) : undefined;
  const tables: Record<string, unknown> = {};
  for (const table of Object.keys(WORLD_TABLES) as WorldTable[]) {
    tables[table] = JSON.parse(fs.readFileSync(worldTableFile(table), 'utf8'));
  }
  // `editor` is display-only (see worldEditorGate.ts) — never used to decide
  // whether this request is allowed to happen.
  return NextResponse.json({ tables, editor: user ? user.username : null });
}
